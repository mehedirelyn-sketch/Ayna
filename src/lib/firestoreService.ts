import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_RSS_SOURCES,
  detectVideoPlatform,
  EDITORIAL_IMAGES,
  getSafeImageForCategory,
  makeSafeId,
  sanitizeExternalUrl,
} from './constants';
import type {
  BannerSlot,
  NewsCategory,
  NewsSourceConfig,
  NewsStory,
  NewsSubmission,
  PollOptionKey,
  ReactionKey,
  SponsorBanner,
  UserPreferences,
} from '../types/news';

export async function fetchStoredStories(): Promise<NewsStory[]> {
  const path = 'stories';
  try {
    const q = query(
      collection(db, path),
      where('verificationStatus', 'in', ['verified_multi', 'developing', 'single_source']),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as NewsStory)
      .sort((a, b) => Date.parse(b.publishedAt || '0') - Date.parse(a.publishedAt || '0'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveStoryToFirestore(story: Omit<NewsStory, 'createdAt' | 'updatedAt' | 'authorId'>): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('সাইন ইন প্রয়োজন।');
  const safeId = story.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || makeSafeId('st');
  const path = `stories/${safeId}`;
  const summaryLines = story.summaryLines
    .map((l) => l.trim().slice(0, 260))
    .filter(Boolean)
    .slice(0, 3);
  const sources = story.sources.slice(0, 10).map((s) => ({
    name: s.name.trim().slice(0, 80),
    headline: s.headline.trim().slice(0, 220),
    url: s.url.trim().slice(0, 480),
    publishedAt: (s.publishedAt || new Date().toISOString()).slice(0, 64),
  }));
  const pollOptions = story.pollOptions.map((o) => o.trim().slice(0, 100)).slice(0, 3);
  while (pollOptions.length < 3) {
    pollOptions.push(pollOptions.length === 0 ? 'একমত' : pollOptions.length === 1 ? 'দ্বিমত' : 'মন্তব্য নেই');
  }

  const payload: Record<string, unknown> = {
    id: safeId,
    title: story.title.trim().slice(0, 240),
    summaryLines: summaryLines.length > 0 ? summaryLines : [story.title.trim().slice(0, 240)],
    whyItMatters: (story.whyItMatters || 'বিস্তারিত জানতে মূল সোর্সগুলো দেখুন।').trim().slice(0, 400),
    category: story.category,
    sources,
    sourceCount: Math.max(1, Math.min(20, sources.length)),
    verificationStatus:
      sources.length >= 3 ? 'verified_multi' : sources.length === 2 ? 'developing' : 'single_source',
    isBreaking: Boolean(story.isBreaking),
    isPinned: Boolean(story.isPinned),
    isManual: Boolean(story.isManual),
    isDigest: Boolean(story.isDigest),
    imageUrl: (story.imageUrl || EDITORIAL_IMAGES.heroDhaka).slice(0, 500),
    pollQuestion: (story.pollQuestion || 'আপনার মত কী?').trim().slice(0, 220),
    pollOptions,
    pollCounts: {
      opt0: Math.max(0, Math.floor(story.pollCounts?.opt0 ?? 0)),
      opt1: Math.max(0, Math.floor(story.pollCounts?.opt1 ?? 0)),
      opt2: Math.max(0, Math.floor(story.pollCounts?.opt2 ?? 0)),
    },
    reactions: {
      like: Math.max(0, Math.floor(story.reactions?.like ?? 0)),
      love: Math.max(0, Math.floor(story.reactions?.love ?? 0)),
      shock: Math.max(0, Math.floor(story.reactions?.shock ?? 0)),
      sad: Math.max(0, Math.floor(story.reactions?.sad ?? 0)),
      angry: Math.max(0, Math.floor(story.reactions?.angry ?? 0)),
    },
    authorId: uid,
    publishedAt: (story.publishedAt || new Date().toISOString()).slice(0, 64),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (story.fullReport && story.fullReport.trim()) {
    payload.fullReport = story.fullReport.trim().slice(0, 4400);
  }
  if (story.factCheck) {
    payload.factCheck = {
      status: story.factCheck.status,
      note: story.factCheck.note.trim().slice(0, 580),
      checkedAt: (story.factCheck.checkedAt || new Date().toISOString()).slice(0, 64),
    };
  }
  if (Array.isArray(story.videoLinks) && story.videoLinks.length > 0) {
    payload.videoLinks = story.videoLinks.slice(0, 6).map((v) => ({
      platform: v.platform,
      title: v.title.trim().slice(0, 140),
      url: v.url.trim().slice(0, 480),
    }));
  }
  if (story.timelineGroup && story.timelineGroup.trim()) {
    payload.timelineGroup = story.timelineGroup.trim().slice(0, 160);
  }
  if (story.timelineLabel && story.timelineLabel.trim()) {
    payload.timelineLabel = story.timelineLabel.trim().slice(0, 120);
  }

  try {
    await setDoc(doc(db, 'stories', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStoryFlags(
  storyId: string,
  updates: Partial<
    Pick<NewsStory, 'isPinned' | 'isBreaking' | 'isDigest' | 'title' | 'whyItMatters' | 'category' | 'factCheck' | 'videoLinks' | 'fullReport'>
  >,
): Promise<void> {
  const path = `stories/${storyId}`;
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStoryById(storyId: string): Promise<void> {
  const path = `stories/${storyId}`;
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitReactionAtomic(storyId: string, choice: ReactionKey): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('রিঅ্যাকশন সংরক্ষণ করতে গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।');
  const voteId = `${storyId}_${uid}_reaction`;
  const voteRef = doc(db, 'storyVotes', voteId);
  const storyRef = doc(db, 'stories', storyId);
  const path = `stories/${storyId}`;

  try {
    const existingVote = await getDoc(voteRef);
    if (existingVote.exists()) return;
    const batch = writeBatch(db);
    batch.set(voteRef, {
      storyId,
      userId: uid,
      kind: 'reaction',
      choice,
      createdAt: serverTimestamp(),
    });
    batch.update(storyRef, {
      [`reactions.${choice}`]: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitPollVoteAtomic(storyId: string, choice: PollOptionKey): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('ভোটিং সংরক্ষণ করতে গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।');
  const voteId = `${storyId}_${uid}_poll`;
  const voteRef = doc(db, 'storyVotes', voteId);
  const storyRef = doc(db, 'stories', storyId);
  const path = `stories/${storyId}`;

  try {
    const existingVote = await getDoc(voteRef);
    if (existingVote.exists()) return;
    const batch = writeBatch(db);
    batch.set(voteRef, {
      storyId,
      userId: uid,
      kind: 'poll',
      choice,
      createdAt: serverTimestamp(),
    });
    batch.update(storyRef, {
      [`pollCounts.${choice}`]: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserVotes(uid: string): Promise<Record<string, string>> {
  const path = 'storyVotes';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(150));
    const snap = await getDocs(q);
    const map: Record<string, string> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as { storyId: string; kind: string; choice: string };
      map[`${data.storyId}_${data.kind}`] = data.choice;
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchSources(): Promise<NewsSourceConfig[]> {
  const path = 'sources';
  try {
    const q = query(collection(db, path), where('enabled', 'in', [true, false]), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NewsSourceConfig);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function seedDefaultSources(): Promise<NewsSourceConfig[]> {
  const batch = writeBatch(db);
  const created: NewsSourceConfig[] = [];
  for (const src of DEFAULT_RSS_SOURCES) {
    const ref = doc(db, 'sources', src.id);
    batch.set(ref, {
      ...src,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    created.push(src);
  }
  try {
    await batch.commit();
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sources');
  }
}

export async function saveSource(src: Omit<NewsSourceConfig, 'createdAt' | 'updatedAt'>): Promise<void> {
  const safeId = src.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || makeSafeId('src');
  const path = `sources/${safeId}`;
  try {
    const ref = doc(db, 'sources', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: src.name.trim().slice(0, 80),
        domain: src.domain.trim().slice(0, 120),
        rssUrl: src.rssUrl.trim().slice(0, 400),
        category: src.category,
        enabled: src.enabled,
        lastSyncedAt: (src.lastSyncedAt || '').slice(0, 64),
        articleCount: Math.max(0, Math.floor(src.articleCount || 0)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...src,
        id: safeId,
        name: src.name.trim().slice(0, 80),
        domain: src.domain.trim().slice(0, 120),
        rssUrl: src.rssUrl.trim().slice(0, 400),
        lastSyncedAt: (src.lastSyncedAt || '').slice(0, 64),
        articleCount: Math.max(0, Math.floor(src.articleCount || 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSourceById(sourceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'sources', sourceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `sources/${sourceId}`);
  }
}

export async function fetchBanners(): Promise<SponsorBanner[]> {
  const path = 'banners';
  try {
    const q = query(collection(db, path), where('active', 'in', [true, false]), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SponsorBanner);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveBanner(
  banner: Omit<SponsorBanner, 'createdAt' | 'updatedAt' | 'views' | 'clicks'> & {
    views?: number;
    clicks?: number;
  },
): Promise<void> {
  const safeId = banner.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || makeSafeId('bn');
  const path = `banners/${safeId}`;
  try {
    const ref = doc(db, 'banners', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        title: banner.title.trim().slice(0, 140),
        sponsorName: banner.sponsorName.trim().slice(0, 80),
        description: banner.description.trim().slice(0, 220),
        imageUrl: banner.imageUrl.trim().slice(0, 500),
        targetUrl: banner.targetUrl.trim().slice(0, 400),
        ctaLabel: banner.ctaLabel.trim().slice(0, 40) || 'বিস্তারিত দেখুন',
        slot: banner.slot as BannerSlot,
        startDate: banner.startDate,
        endDate: banner.endDate,
        active: Boolean(banner.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        title: banner.title.trim().slice(0, 140),
        sponsorName: banner.sponsorName.trim().slice(0, 80),
        description: banner.description.trim().slice(0, 220),
        imageUrl: banner.imageUrl.trim().slice(0, 500),
        targetUrl: banner.targetUrl.trim().slice(0, 400),
        ctaLabel: banner.ctaLabel.trim().slice(0, 40) || 'বিস্তারিত দেখুন',
        slot: banner.slot as BannerSlot,
        startDate: banner.startDate,
        endDate: banner.endDate,
        active: Boolean(banner.active),
        views: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBannerById(bannerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'banners', bannerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `banners/${bannerId}`);
  }
}

export async function trackBannerMetric(bannerId: string, metric: 'views' | 'clicks'): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  try {
    await updateDoc(doc(db, 'banners', bannerId), {
      [metric]: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry failure should never break navigation
  }
}

export async function fetchUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `userPrefs/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userPrefs', uid));
    return snap.exists() ? (snap.data() as UserPreferences) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: { followedCategories: NewsCategory[]; savedStoryIds: string[]; darkMode: boolean },
): Promise<void> {
  const path = `userPrefs/${uid}`;
  try {
    await setDoc(doc(db, 'userPrefs', uid), {
      uid,
      followedCategories: prefs.followedCategories.slice(0, 10),
      savedStoryIds: prefs.savedStoryIds.slice(0, 50),
      darkMode: Boolean(prefs.darkMode),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// Local Citizen News Submissions & Moderation
// ==========================================

function normalizeOptionalHttpUrl(raw: string, maxLen = 480): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const safe = sanitizeExternalUrl(trimmed);
  return safe === '#' || !safe.startsWith('http') ? '' : safe.slice(0, maxLen);
}

function normalizeImageUrlOrEmpty(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) return trimmed.slice(0, 500);
  const safe = sanitizeExternalUrl(trimmed);
  return safe === '#' || !safe.startsWith('http') ? '' : safe.slice(0, 500);
}

export async function submitLocalNews(input: {
  title: string;
  summary: string;
  details: string;
  category: NewsCategory;
  division: string;
  district: string;
  locationText: string;
  imageUrl: string;
  videoUrl: string;
  sourceUrl: string;
  reporterName: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('খবর পাঠাতে গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।');
  const id = makeSafeId('sub');
  const path = `newsSubmissions/${id}`;

  const payload = {
    id,
    title: input.title.trim().slice(0, 240),
    summary: input.summary.trim().slice(0, 400),
    details: input.details.trim().slice(0, 4000),
    category: input.category,
    division: input.division.trim().slice(0, 60),
    district: input.district.trim().slice(0, 80),
    locationText: input.locationText.trim().slice(0, 140),
    imageUrl: normalizeImageUrlOrEmpty(input.imageUrl),
    videoUrl: normalizeOptionalHttpUrl(input.videoUrl),
    sourceUrl: normalizeOptionalHttpUrl(input.sourceUrl),
    reporterName: (input.reporterName.trim() || auth.currentUser?.displayName || 'স্থানীয় প্রতিনিধি').slice(0, 80),
    reporterUid: uid,
    status: 'pending' as const,
    reviewNote: '',
    publishedStoryId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'newsSubmissions', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMySubmissions(uid: string): Promise<NewsSubmission[]> {
  const path = 'newsSubmissions';
  try {
    const q = query(collection(db, path), where('reporterUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as NewsSubmission)
      .sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllSubmissionsForAdmin(): Promise<NewsSubmission[]> {
  const path = 'newsSubmissions';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['pending', 'approved', 'rejected']),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as NewsSubmission)
      .sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function approveSubmissionAtomic(
  sub: NewsSubmission,
  options: { isBreaking: boolean; isPinned: boolean; reviewNote?: string },
): Promise<string> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('অ্যাডমিন সাইন ইন প্রয়োজন।');

  const storyId = makeSafeId('local');
  const locationParts = [sub.locationText, sub.district, sub.division].filter((x) => Boolean(x && x.trim()));
  const locationLabel = locationParts.join(', ');
  const nowIso = new Date().toISOString();

  const summaryLines: string[] = [];
  if (sub.summary.trim()) {
    summaryLines.push(sub.summary.trim().slice(0, 260));
  }
  const paragraphs = sub.details
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const p of paragraphs) {
    if (summaryLines.length >= 3) break;
    const clipped = p.slice(0, 240);
    if (!summaryLines.includes(clipped)) summaryLines.push(clipped);
  }
  if (summaryLines.length === 0) summaryLines.push(sub.title.slice(0, 240));

  const storyPayload: Record<string, unknown> = {
    id: storyId,
    title: sub.title.trim().slice(0, 240),
    summaryLines,
    fullReport: `${sub.details.trim()}\n\n— স্থানীয় প্রতিনিধি: ${sub.reporterName} (${locationLabel})`.slice(0, 4400),
    whyItMatters: `${locationLabel} এলাকার স্থানীয় সংবাদ — আয়না অ্যাডমিন কর্তৃক যাচাই ও অনুমোদিত।`.slice(0, 400),
    category: sub.category,
    sources: [
      {
        name: `${sub.reporterName} · ${sub.district}`.slice(0, 80),
        headline: sub.title.trim().slice(0, 220),
        url: sub.sourceUrl.startsWith('http') ? sub.sourceUrl.slice(0, 480) : 'https://www.google.com/search?q=' + encodeURIComponent(`${sub.title} ${sub.district}`),
        publishedAt: nowIso,
      },
    ],
    sourceCount: 1,
    verificationStatus: 'developing',
    factCheck: {
      status: 'mostly_true',
      note: (options.reviewNote?.trim() || `${locationLabel} থেকে পাঠানো স্থানীয় প্রতিবেদনটি অ্যাডমিন প্যানেল কর্তৃক পর্যালোচনা ও অনুমোদিত।`).slice(0, 580),
      checkedAt: nowIso,
    },
    isBreaking: Boolean(options.isBreaking),
    isPinned: Boolean(options.isPinned),
    isManual: true,
    isDigest: Boolean(options.isBreaking),
    imageUrl: (sub.imageUrl || getSafeImageForCategory(sub.category)).slice(0, 500),
    timelineGroup: `${sub.division} বিভাগীয় সংবাদ`.slice(0, 160),
    timelineLabel: sub.district.slice(0, 120),
    pollQuestion: `${sub.district}-এর এই বিষয়ে দ্রুত ব্যবস্থা নেওয়া উচিত কি?`.slice(0, 220),
    pollOptions: ['হ্যাঁ, জরুরি ভিত্তিতে', 'তদন্ত হওয়া দরকার', 'আরও তথ্য প্রয়োজন'],
    pollCounts: { opt0: 0, opt1: 0, opt2: 0 },
    reactions: { like: 0, love: 0, shock: 0, sad: 0, angry: 0 },
    authorId: adminUid,
    publishedAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (sub.videoUrl.startsWith('http')) {
    storyPayload.videoLinks = [
      {
        platform: detectVideoPlatform(sub.videoUrl),
        title: `${sub.district} ভিডিও প্রতিবেদন`.slice(0, 140),
        url: sub.videoUrl.slice(0, 480),
      },
    ];
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'stories', storyId), storyPayload);
    batch.update(doc(db, 'newsSubmissions', sub.id), {
      status: 'approved',
      reviewNote: (options.reviewNote?.trim() || 'অনুমোদিত ও প্রকাশিত হয়েছে।').slice(0, 400),
      publishedStoryId: storyId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return storyId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `newsSubmissions/${sub.id}`);
  }
}

export async function rejectSubmission(submissionId: string, reviewNote: string): Promise<void> {
  const path = `newsSubmissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'newsSubmissions', submissionId), {
      status: 'rejected',
      reviewNote: (reviewNote.trim() || 'প্রয়োজনীয় তথ্য বা যাচাইয়ের ঘাটতির কারণে প্রকাশ করা যায়নি।').slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSubmissionById(submissionId: string): Promise<void> {
  const path = `newsSubmissions/${submissionId}`;
  try {
    await deleteDoc(doc(db, 'newsSubmissions', submissionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
