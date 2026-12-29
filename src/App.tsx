import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  ADMIN_EMAIL,
  BRAND_LOGO_URL,
  BRAND_NAME,
  CATEGORIES,
  EDITORIAL_IMAGES,
  formatTodayBangla,
  isBannerCurrentlyActive,
  toBengaliNumber,
} from './lib/constants';
import {
  fetchBanners,
  fetchSources,
  fetchStoredStories,
  fetchUserPreferences,
  fetchUserVotes,
  saveUserPreferences,
  submitPollVoteAtomic,
  submitReactionAtomic,
  trackBannerMetric,
} from './lib/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoryCard } from './components/StoryCard';
import { StoryModal } from './components/StoryModal';
import { TimelineView } from './components/TimelineView';
import { DigestView } from './components/DigestView';
import { SponsorSlot } from './components/SponsorSlot';
import { AdminPanel } from './components/AdminPanel';
import { SubmitNewsView } from './components/SubmitNewsView';
import type {
  ActiveView,
  FactCheckInfo,
  NewsCategory,
  NewsSourceConfig,
  NewsStory,
  PollOptionKey,
  ReactionKey,
  SponsorBanner,
} from './types/news';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function formatCountdownBangla(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${toBengaliNumber(mins)}:${toBengaliNumber(secs).padStart(2, '০')}`;
}

function formatClockBangla(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<{
    uid: string;
    email: string | null;
    emailVerified: boolean;
    displayName: string | null;
  } | null>(null);

  const [view, setView] = useState<ActiveView>('home');
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [darkMode, setDarkMode] = useState<boolean>(() => loadLocal('ayna_dark', false));

  const [storedStories, setStoredStories] = useState<NewsStory[]>([]);
  const [liveStories, setLiveStories] = useState<NewsStory[]>([]);
  const [sources, setSources] = useState<NewsSourceConfig[]>([]);
  const [banners, setBanners] = useState<SponsorBanner[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>('');
  const [nextRefreshAt, setNextRefreshAt] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState<number>(180);
  const [uniqueSourceCount, setUniqueSourceCount] = useState<number>(0);
  const [feedCount, setFeedCount] = useState<number>(0);
  const [showUpdateInfo, setShowUpdateInfo] = useState(false);
  const [sortBy, setSortBy] = useState<'latest' | 'popular'>('latest');
  const [visibleCount, setVisibleCount] = useState<number>(18);
  const [feedError, setFeedError] = useState<string>('');

  const [followedCategories, setFollowedCategories] = useState<NewsCategory[]>(() =>
    loadLocal<NewsCategory[]>('ayna_followed', ['national', 'economy', 'tech']),
  );
  const [savedIds, setSavedIds] = useState<string[]>(() => loadLocal<string[]>('ayna_saved', []));
  const [userVotes, setUserVotes] = useState<Record<string, string>>(() =>
    loadLocal<Record<string, string>>('ayna_votes', {}),
  );

  const [activeStory, setActiveStory] = useState<NewsStory | null>(null);
  const [openShareTab, setOpenShareTab] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'error' } | null>(null);
  const prevLiveIdsRef = useRef<Set<string>>(new Set());

  const notify = useCallback((msg: string, tone: 'ok' | 'error' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3400);
  }, []);

  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('ayna_dark', JSON.stringify(darkMode));
  }, [darkMode]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          emailVerified: fbUser.emailVerified,
          displayName: fbUser.displayName,
        });
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadStoredData = useCallback(async () => {
    try {
      const [dbStories, dbSources, dbBanners] = await Promise.all([
        fetchStoredStories(),
        fetchSources(),
        fetchBanners(),
      ]);
      setStoredStories(dbStories);
      setSources(dbSources);
      setBanners(dbBanners);
    } catch {
      // Quietly keep live feed active
    }
  }, []);

  const loadLivePreview = useCallback(
    async (forceRefresh = false, silent = false) => {
      if (forceRefresh && !silent) setRefreshingLive(true);
      if (!silent) setFeedError('');
      try {
        const res = await fetch(`/api/live-preview${forceRefresh ? '?refresh=1' : ''}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'লাইভ সংবাদ আনা যায়নি');
        const mapped: NewsStory[] = (Array.isArray(data.stories) ? data.stories : []).map(
          (s: Record<string, unknown>) => ({
            id: String(s.id),
            title: String(s.title),
            summaryLines: Array.isArray(s.summaryLines) ? (s.summaryLines as string[]) : [],
            fullReport: typeof s.fullReport === 'string' ? s.fullReport : undefined,
            whyItMatters: String(s.whyItMatters || ''),
            category: s.category as NewsCategory,
            sources: Array.isArray(s.sources) ? (s.sources as NewsStory['sources']) : [],
            sourceCount: Number(s.sourceCount || 1),
            verificationStatus:
              (s.verificationStatus as NewsStory['verificationStatus']) || 'single_source',
            factCheck:
              s.factCheck && typeof s.factCheck === 'object'
                ? (s.factCheck as FactCheckInfo)
                : undefined,
            videoLinks: Array.isArray(s.videoLinks)
              ? (s.videoLinks as NewsStory['videoLinks'])
              : [],
            isBreaking: Boolean(s.isBreaking),
            isPinned: false,
            isManual: false,
            isDigest: Boolean(s.isDigest),
            imageUrl: String(s.imageUrl || EDITORIAL_IMAGES.heroDhaka),
            timelineGroup: String(s.timelineGroup || ''),
            timelineLabel: String(s.timelineLabel || ''),
            pollQuestion: String(s.pollQuestion || 'এই খবরের সাথে আপনি কি একমত?'),
            pollOptions: Array.isArray(s.pollOptions)
              ? (s.pollOptions as string[])
              : ['একমত', 'দ্বিমত', 'নিশ্চিত নই'],
            pollCounts: { opt0: 0, opt1: 0, opt2: 0 },
            reactions: { like: 0, love: 0, shock: 0, sad: 0, angry: 0 },
            authorId: 'system_live',
            publishedAt: String(s.publishedAt || new Date().toISOString()),
            isLiveOnly: true,
          }),
        );

        const prevIds = prevLiveIdsRef.current;
        const addedCount =
          prevIds.size > 0 ? mapped.filter((m) => !prevIds.has(m.id)).length : 0;
        prevLiveIdsRef.current = new Set(mapped.map((m) => m.id));

        setLiveStories((prev) => {
          const prevMap = new Map(prev.map((p) => [p.id, p]));
          // Preserve local reactions, poll counts, and user-triggered live fact-checks on existing items
          return mapped.map((m) => {
            const existing = prevMap.get(m.id);
            if (!existing) return m;
            return {
              ...m,
              pollCounts: existing.pollCounts,
              reactions: existing.reactions,
              factCheck:
                existing.factCheck?.citations && existing.factCheck.citations.length > 0
                  ? existing.factCheck
                  : m.factCheck,
            };
          });
        });

        setLastUpdatedAt(String(data.fetchedAt || new Date().toISOString()));
        if (typeof data.nextRefreshAt === 'string' && data.nextRefreshAt) {
          setNextRefreshAt(data.nextRefreshAt);
        } else {
          setNextRefreshAt(new Date(Date.now() + 3 * 60 * 1000).toISOString());
        }
        if (typeof data.feedCount === 'number' && data.feedCount > 0) {
          setFeedCount(data.feedCount);
        }
        if (Array.isArray(data.uniqueSources)) {
          setUniqueSourceCount(data.uniqueSources.length);
        } else if (typeof data.sourceCount === 'number') {
          setUniqueSourceCount(data.sourceCount);
        }

        if (silent && addedCount > 0) {
          notify(`${toBengaliNumber(addedCount)}টি নতুন খবর স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে।`);
        } else if (forceRefresh && !silent) {
          if (prevIds.size > 0 && addedCount > 0) {
            notify(`আপডেট সম্পন্ন: ${toBengaliNumber(addedCount)}টি নতুন খবর যুক্ত হয়েছে।`);
          } else {
            notify(`সব খবর হালনাগাদ আছে (${toBengaliNumber(mapped.length)}টি খবর)।`);
          }
        }
      } catch (err) {
        if (!silent) {
          setFeedError(err instanceof Error ? err.message : 'সংবাদ লোড করা যায়নি');
        }
      } finally {
        setLoadingFeed(false);
        if (forceRefresh && !silent) setRefreshingLive(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    loadStoredData();
    loadLivePreview(false, false);
    // Check server every 60 seconds silently so fresh updates appear promptly
    const pollInterval = setInterval(() => {
      loadLivePreview(false, true);
    }, 60 * 1000);
    // Refresh immediately when user returns to this browser tab
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        loadLivePreview(false, true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadStoredData, loadLivePreview]);

  // Live 1-second countdown timer synced to the server's nextRefreshAt timestamp.
  // কাউন্টডাউন শূন্য হলেই নতুন খবর আনে; সার্ভার তখনও পুরনো তথ্য দিলে ১০ সেকেন্ড পর আবার চেষ্টা করে
  const lastAutoFetchRef = useRef(0);
  useEffect(() => {
    const tick = () => {
      if (!nextRefreshAt) return;
      const diff = Math.ceil((Date.parse(nextRefreshAt) - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, diff));
      if (diff <= 0 && Date.now() - lastAutoFetchRef.current >= 10_000) {
        lastAutoFetchRef.current = Date.now();
        loadLivePreview(false, true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [nextRefreshAt, loadLivePreview]);

  // Reset pagination when filters or sort change
  useEffect(() => {
    setVisibleCount(18);
  }, [view, selectedCategory, searchQuery, sortBy]);

  useEffect(() => {
    if (!authReady || !user) return;
    Promise.all([fetchUserPreferences(user.uid), fetchUserVotes(user.uid)])
      .then(([prefs, votes]) => {
        if (prefs) {
          setFollowedCategories(prefs.followedCategories as NewsCategory[]);
          setSavedIds(prefs.savedStoryIds);
          setDarkMode(prefs.darkMode);
        }
        if (votes) {
          setUserVotes((prev) => ({ ...prev, ...votes }));
        }
      })
      .catch(() => {});
  }, [authReady, user]);

  const allStories = useMemo(() => {
    const seenTitles = new Set<string>();
    const merged: NewsStory[] = [];
    for (const s of storedStories) {
      seenTitles.add(s.title.trim().toLowerCase());
      merged.push(s);
    }
    for (const s of liveStories) {
      const key = s.title.trim().toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        merged.push(s);
      }
    }
    return merged.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return Date.parse(b.publishedAt || '0') - Date.parse(a.publishedAt || '0');
    });
  }, [storedStories, liveStories]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of CATEGORIES) counts[cat.id] = 0;
    for (const s of allStories) {
      counts[s.category] = (counts[s.category] ?? 0) + 1;
    }
    return counts;
  }, [allStories]);

  const derivedSourceCount = useMemo(() => {
    if (uniqueSourceCount > 0) return uniqueSourceCount;
    const set = new Set<string>();
    for (const s of allStories) {
      for (const src of s.sources) set.add(src.name);
    }
    return set.size;
  }, [allStories, uniqueSourceCount]);

  const formattedLastUpdated = useMemo(() => formatClockBangla(lastUpdatedAt), [lastUpdatedAt]);
  const formattedNextUpdate = useMemo(() => formatClockBangla(nextRefreshAt), [nextRefreshAt]);

  const filteredStories = useMemo(() => {
    let list = allStories;
    if (view === 'for-you') {
      list = list.filter((s) => followedCategories.includes(s.category));
    } else if (view === 'saved') {
      list = list.filter((s) => savedIds.includes(s.id));
    } else if (selectedCategory !== 'all') {
      list = list.filter((s) => s.category === selectedCategory);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.summaryLines.some((l) => l.toLowerCase().includes(q)) ||
          s.sources.some((src) => src.name.toLowerCase().includes(q)),
      );
    }
    if (sortBy === 'popular') {
      return [...list].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        if (b.sourceCount !== a.sourceCount) return b.sourceCount - a.sourceCount;
        return Date.parse(b.publishedAt || '0') - Date.parse(a.publishedAt || '0');
      });
    }
    return list;
  }, [allStories, view, followedCategories, savedIds, selectedCategory, searchQuery, sortBy]);

  // 1st Page Split: Breaking News FIRST, then All Other News in order!
  const breakingList = useMemo(() => {
    const explicit = filteredStories.filter((s) => s.isBreaking);
    if (explicit.length > 0) return explicit;
    return filteredStories.slice(0, 3);
  }, [filteredStories]);

  const otherNewsList = useMemo(() => {
    const breakingIds = new Set(breakingList.map((s) => s.id));
    return filteredStories.filter((s) => !breakingIds.has(s.id));
  }, [filteredStories, breakingList]);

  const visibleOtherNews = useMemo(
    () => otherNewsList.slice(0, visibleCount),
    [otherNewsList, visibleCount],
  );

  const tickerStories = useMemo(() => {
    const explicit = allStories.filter((s) => s.isBreaking);
    return explicit.length > 0 ? explicit.slice(0, 6) : allStories.slice(0, 4);
  }, [allStories]);

  const activeBanners = useMemo(() => banners.filter(isBannerCurrentlyActive), [banners]);
  const headerBanner = activeBanners.find((b) => b.slot === 'header');
  const inFeedBanner = activeBanners.find((b) => b.slot === 'in-feed');
  const sidebarBanner = activeBanners.find((b) => b.slot === 'sidebar');

  const handleBannerView = useCallback((id: string) => {
    trackBannerMetric(id, 'views');
  }, []);

  const handleBannerClick = useCallback((id: string) => {
    trackBannerMetric(id, 'clicks');
  }, []);

  const persistPrefs = useCallback(
    async (nextFollowed: NewsCategory[], nextSaved: string[], nextDark: boolean) => {
      localStorage.setItem('ayna_followed', JSON.stringify(nextFollowed));
      localStorage.setItem('ayna_saved', JSON.stringify(nextSaved));
      if (user?.emailVerified) {
        try {
          await saveUserPreferences(user.uid, {
            followedCategories: nextFollowed,
            savedStoryIds: nextSaved,
            darkMode: nextDark,
          });
        } catch {
          // Non-blocking
        }
      }
    },
    [user],
  );

  const handleToggleFollow = (cat: NewsCategory) => {
    const exists = followedCategories.includes(cat);
    const next = exists
      ? followedCategories.filter((c) => c !== cat)
      : [...followedCategories, cat];
    setFollowedCategories(next);
    persistPrefs(next, savedIds, darkMode);
  };

  const handleToggleSave = (storyId: string) => {
    const exists = savedIds.includes(storyId);
    const next = exists ? savedIds.filter((id) => id !== storyId) : [storyId, ...savedIds].slice(0, 50);
    setSavedIds(next);
    persistPrefs(followedCategories, next, darkMode);
    notify(exists ? 'সংরক্ষিত তালিকা থেকে সরানো হয়েছে।' : 'খবরটি সংরক্ষিত হয়েছে।');
  };

  const updateStoryLocal = (storyId: string, updater: (s: NewsStory) => NewsStory) => {
    setStoredStories((prev) => prev.map((s) => (s.id === storyId ? updater(s) : s)));
    setLiveStories((prev) => prev.map((s) => (s.id === storyId ? updater(s) : s)));
    setActiveStory((prev) => (prev && prev.id === storyId ? updater(prev) : prev));
  };

  const handleReact = async (story: NewsStory, key: ReactionKey) => {
    const voteKey = `${story.id}_reaction`;
    if (userVotes[voteKey]) return;

    const nextVotes = { ...userVotes, [voteKey]: key };
    setUserVotes(nextVotes);
    localStorage.setItem('ayna_votes', JSON.stringify(nextVotes));
    updateStoryLocal(story.id, (s) => ({
      ...s,
      reactions: { ...s.reactions, [key]: (s.reactions?.[key] ?? 0) + 1 },
    }));
    notify('আপনার রিঅ্যাকশন যুক্ত হয়েছে।');

    if (!story.isLiveOnly && user?.emailVerified) {
      try {
        await submitReactionAtomic(story.id, key);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'রিঅ্যাকশন সেভ হয়নি', 'error');
      }
    }
  };

  const handleVotePoll = async (story: NewsStory, optionKey: PollOptionKey) => {
    const voteKey = `${story.id}_poll`;
    if (userVotes[voteKey]) return;

    const nextVotes = { ...userVotes, [voteKey]: optionKey };
    setUserVotes(nextVotes);
    localStorage.setItem('ayna_votes', JSON.stringify(nextVotes));
    updateStoryLocal(story.id, (s) => ({
      ...s,
      pollCounts: { ...s.pollCounts, [optionKey]: (s.pollCounts?.[optionKey] ?? 0) + 1 },
    }));
    notify('আপনার ভোট গ্রহণ করা হয়েছে।');

    if (!story.isLiveOnly && user?.emailVerified) {
      try {
        await submitPollVoteAtomic(story.id, optionKey);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'ভোট সেভ হয়নি', 'error');
      }
    }
  };

  const handleFactCheckUpdated = (storyId: string, fc: FactCheckInfo) => {
    updateStoryLocal(storyId, (s) => ({ ...s, factCheck: fc }));
    notify('লাইভ ফ্যাক্ট-চেক সম্পন্ন হয়েছে।');
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('সফলভাবে সাইন ইন হয়েছে।');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const message =
        code === 'auth/unauthorized-domain'
          ? `Firebase-এ এই domain অনুমোদিত নয়। Authorized domains-এ ${window.location.hostname} যোগ করুন।`
          : code === 'auth/popup-blocked'
            ? 'ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
            : `সাইন ইন হয়নি (${code || 'অজানা সমস্যা'})`;
      notify(message, 'error');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    notify('সাইন আউট সম্পন্ন হয়েছে।');
  };

  const leadBreaking = breakingList[0];
  const moreBreaking = breakingList.slice(1);

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'home', label: 'হোম' },
    { id: 'for-you', label: 'আমার ফিড' },
    { id: 'timeline', label: 'টাইমলাইন' },
    { id: 'digest', label: 'ডাইজেস্ট' },
    { id: 'saved', label: 'সংরক্ষিত' },
    { id: 'submit', label: 'খবর পাঠান' },
  ];

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917] dark:bg-[#111110] dark:text-[#F2EFE9] transition-colors">
        {/* Top Bar Contract: Single Row, 3 Zones */}
        <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 dark:bg-[#111110]/95 backdrop-blur-sm border-b border-[#E7E2D8] dark:border-[#2E2C28]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => {
                setView('home');
                setSelectedCategory('all');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label={BRAND_NAME}
              className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer dark:bg-[#FBF9F5] dark:px-2.5 dark:py-1 dark:rounded-[2px] transition-opacity hover:opacity-90"
            >
              <img
                src={BRAND_LOGO_URL}
                alt={BRAND_NAME}
                className="h-11 sm:h-[50px] w-auto object-contain block"
              />
            </button>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-stone-400">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    view === item.id
                      ? 'text-[#9A3412] dark:text-orange-400 font-semibold border-b border-[#9A3412] dark:border-orange-400'
                      : 'hover:text-[#1C1917] dark:hover:text-[#F2EFE9]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setView('admin')}
                  className="px-4 py-2 text-xs font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] hover:bg-[#9A3412] dark:hover:bg-orange-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  অ্যাডমিন প্যানেল
                </button>
              ) : user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setView('submit')}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    খবর পাঠান
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="hidden sm:inline-flex px-3 py-2 text-xs font-medium border border-[#D6CEBE] dark:border-[#2E2C28] text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    সাইন আউট
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-4 py-2 text-xs font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] hover:bg-[#9A3412] dark:hover:bg-orange-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  সাইন ইন
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Secondary Nav */}
        <div className="md:hidden border-b border-[#E7E2D8] dark:border-[#2E2C28] bg-[#FBF9F5] dark:bg-[#111110] overflow-x-auto no-scrollbar">
          <div className="px-4 py-2 flex items-center gap-5 text-xs font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  view === item.id
                    ? 'text-[#9A3412] dark:text-orange-400 font-semibold border-b border-[#9A3412]'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Header Sponsor Slot */}
        {headerBanner && (
          <SponsorSlot
            banner={headerBanner}
            variant="header"
            onView={handleBannerView}
            onClick={handleBannerClick}
          />
        )}

        {/* Breaking Ticker Ribbon */}
        <div className="border-b border-[#E7E2D8] dark:border-[#2E2C28] bg-[#F5F1E8] dark:bg-[#161513]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-4">
            <span className="text-xs font-semibold text-[#9A3412] dark:text-orange-400 whitespace-nowrap shrink-0">
              ব্রেকিং
            </span>
            <div className="overflow-hidden flex-1 min-w-0">
              <div className="ticker-track gap-8 text-xs text-stone-700 dark:text-stone-300">
                {[...tickerStories, ...tickerStories].map((st, i) => (
                  <button
                    key={`${st.id}_${i}`}
                    type="button"
                    onClick={() => {
                      setOpenShareTab(false);
                      setActiveStory(st);
                    }}
                    className="whitespace-nowrap hover:text-[#9A3412] dark:hover:text-orange-400 cursor-pointer"
                  >
                    {st.title}
                    <span className="mx-3 text-stone-400">·</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !darkMode;
                  setDarkMode(next);
                  persistPrefs(followedCategories, savedIds, next);
                }}
                title={darkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
                aria-label={darkMode ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-400 hover:text-[#9A3412] dark:hover:text-orange-400 cursor-pointer whitespace-nowrap"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{darkMode ? 'লাইট' : 'ডার্ক'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 space-y-8">
          {(view === 'home' || view === 'for-you' || view === 'saved') && (
            <div className="space-y-4">
              {/* Clear Aligned Live Update Status Bar */}
              <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917]">
                <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-stone-700 dark:text-stone-300">
                    <span className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                      {formatTodayBangla()}
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">|</span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#9A3412] dark:text-orange-400 shrink-0" />
                      সর্বশেষ আপডেট:{' '}
                      <strong className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                        {formattedLastUpdated || 'লোড হচ্ছে...'}
                      </strong>
                    </span>
                    {nextRefreshAt && (
                      <>
                        <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">|</span>
                        <span className="tabular-nums">
                          পরবর্তী অটো-আপডেট:{' '}
                          <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {secondsLeft > 0
                              ? `${formatCountdownBangla(secondsLeft)} মিনিট পর`
                              : 'আপডেট হচ্ছে...'}
                          </strong>
                          {formattedNextUpdate ? ` (${formattedNextUpdate})` : ''}
                        </span>
                      </>
                    )}
                    {allStories.length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">|</span>
                        <span className="tabular-nums">
                          <strong className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                            {toBengaliNumber(allStories.length)}টি
                          </strong>{' '}
                          খবর · {toBengaliNumber(derivedSourceCount)}টি সোর্স
                          {feedCount > 0 ? ` · ${toBengaliNumber(feedCount)}টি ফিড` : ''}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowUpdateInfo((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E7E2D8] dark:border-[#2E2C28] text-stone-700 dark:text-stone-300 hover:border-[#9A3412] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Info className="w-3.5 h-3.5" />
                      কীভাবে আপডেট হয়?
                      {showUpdateInfo ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={refreshingLive}
                      onClick={() => loadLivePreview(true, false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingLive ? 'animate-spin' : ''}`} />
                      {refreshingLive ? 'আপডেট হচ্ছে...' : 'এখনই আপডেট করুন'}
                    </button>
                  </div>
                </div>

                {showUpdateInfo && (
                  <div className="border-t border-[#E7E2D8] dark:border-[#2E2C28] bg-[#FBF9F5] dark:bg-[#151412] px-4 py-3.5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-stone-600 dark:text-stone-300">
                    <div className="space-y-1">
                      <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                        ১. প্রতি ৩ মিনিটে অটো-সংগ্রহ
                      </p>
                      <p className="leading-relaxed">
                        সার্ভার প্রতি ৩ মিনিট পরপর প্রথম আলো, বিডিনিউজ২৪, যুগান্তর, কালের কণ্ঠ, সমকাল, ইত্তেফাক, যমুনা টিভি, চ্যানেল ২৪, বিবিসি বাংলা, ডয়চে ভেলে সহ {toBengaliNumber(feedCount || 32)}টি লাইভ ফিড চেক করে।
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                        ২. এক কার্ডে একাধিক সোর্স
                      </p>
                      <p className="leading-relaxed">
                        একই খবর একাধিক পত্রিকায় এলে আলাদা কার্ড না করে একসাথে মিলিয়ে রাখা হয়, স্বয়ংক্রিয়ভাবে সঠিক ক্যাটাগরিতে বসানো হয় ও ফ্যাক্ট-চেক স্ট্যাটাস দেওয়া হয়।
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                        ৩. তাৎক্ষণিক লাইভ আপডেট
                      </p>
                      <p className="leading-relaxed">
                        আপনার ব্রাউজার প্রতি ১ মিনিটে নতুন খবর চেক করে এবং নতুন খবর এলে সাথে সাথে জানায়। চাইলে উপরের &ldquo;এখনই আপডেট করুন&rdquo; বাটনে ক্লিক করে তৎক্ষণাৎ চেক করতে পারেন।
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Search + Category Filter Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E7E2D8] dark:border-[#2E2C28] pb-3">
                {view === 'home' ? (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border tabular-nums ${
                        selectedCategory === 'all'
                          ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917] dark:bg-[#F2EFE9] dark:text-[#111110] dark:border-[#F2EFE9]'
                          : 'bg-transparent text-stone-700 dark:text-stone-300 border-[#E7E2D8] dark:border-[#2E2C28] hover:border-[#9A3412]'
                      }`}
                    >
                      সব খবর ({toBengaliNumber(allStories.length)})
                    </button>
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border tabular-nums ${
                          selectedCategory === cat.id
                            ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917] dark:bg-[#F2EFE9] dark:text-[#111110] dark:border-[#F2EFE9]'
                            : 'bg-transparent text-stone-700 dark:text-stone-300 border-[#E7E2D8] dark:border-[#2E2C28] hover:border-[#9A3412]'
                        }`}
                      >
                        {cat.shortLabel} ({toBengaliNumber(categoryCounts[cat.id] ?? 0)})
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                    {view === 'for-you' ? 'আপনার পছন্দের ফিড' : 'সংরক্ষিত খবর'} ({toBengaliNumber(filteredStories.length)}টি)
                  </div>
                )}

                <div className="relative w-full sm:w-64 shrink-0">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="খবর, সোর্স বা বিষয় খুঁজুন..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-[#1A1917] border border-[#E7E2D8] dark:border-[#2E2C28] focus:outline-none focus:border-[#9A3412] dark:focus:border-orange-400"
                  />
                </div>
              </div>

              {view === 'for-you' && (
                <div className="p-4 sm:p-5 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-editorial text-xl font-bold">আপনার পছন্দের টপিক বাছাই করুন</h2>
                    <span className="text-xs text-stone-500 tabular-nums">
                      {toBengaliNumber(followedCategories.length)}টি ফলো করা
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => {
                      const active = followedCategories.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleToggleFollow(cat.id)}
                          className={`px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#9A3412] text-white border-[#9A3412]'
                              : 'border-[#D6CEBE] dark:border-[#2E2C28] text-stone-700 dark:text-stone-300 hover:border-[#9A3412]'
                          }`}
                        >
                          {active ? `✓ ${cat.label}` : `+ ${cat.label}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {view === 'admin' ? (
            <AdminPanel
              user={user}
              isAdmin={isAdmin}
              stories={allStories}
              storedCount={storedStories.length}
              sources={sources}
              banners={banners}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onRefreshAll={loadStoredData}
              onNotify={notify}
            />
          ) : view === 'submit' ? (
            <SubmitNewsView
              user={user}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onNotify={notify}
            />
          ) : view === 'timeline' ? (
            <TimelineView
              stories={allStories}
              onOpenStory={(st) => {
                setOpenShareTab(false);
                setActiveStory(st);
              }}
            />
          ) : view === 'digest' ? (
            <DigestView
              stories={allStories}
              onOpenStory={(st) => {
                setOpenShareTab(false);
                setActiveStory(st);
              }}
            />
          ) : loadingFeed && allStories.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <RefreshCw className="w-6 h-6 mx-auto animate-spin text-[#9A3412] dark:text-orange-400" />
              <p className="font-editorial text-xl text-[#1C1917] dark:text-[#F2EFE9]">
                সর্বশেষ ব্রেকিং সংবাদ, ছবি ও ভিডিও সংগ্রহ করা হচ্ছে...
              </p>
              <p className="text-xs text-stone-500">
                একাধিক পত্রিকা ও টিভি চ্যানেল থেকে সারাংশ, সোর্স ও ফ্যাক্ট-চেক যাচাই চলছে।
              </p>
            </div>
          ) : feedError && allStories.length === 0 ? (
            <div className="max-w-md mx-auto py-16 text-center space-y-4">
              <p className="text-sm text-red-700 dark:text-red-400">{feedError}</p>
              <button
                type="button"
                onClick={() => loadLivePreview(true)}
                className="px-5 py-2 text-sm font-semibold bg-[#9A3412] text-white cursor-pointer"
              >
                আবার চেষ্টা করুন
              </button>
            </div>
          ) : filteredStories.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-stone-500 dark:text-stone-400">
              <p className="font-editorial text-2xl text-[#1C1917] dark:text-[#F2EFE9]">
                {view === 'saved' ? 'কোনো সংরক্ষিত খবর নেই' : 'এই ফিল্টারে কোনো খবর পাওয়া যায়নি'}
              </p>
              <p className="text-sm">
                {view === 'saved'
                  ? 'যেকোনো খবরের বুকমার্ক আইকনে ক্লিক করে পরে পড়ার জন্য সংরক্ষণ করুন।'
                  : 'অন্য ক্যাটাগরি নির্বাচন করুন বা সার্চ শব্দ বদলে দেখুন।'}
              </p>
            </div>
          ) : (
            <div className="space-y-12">
              {/* Section 1: BREAKING NEWS FIRST */}
              <section className="space-y-6">
                <div className="flex items-baseline justify-between border-b-2 border-[#9A3412] dark:border-orange-400 pb-2">
                  <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
                    ব্রেকিং নিউজ
                  </h1>
                  <span className="text-xs font-medium text-[#9A3412] dark:text-orange-400 tabular-nums">
                    {toBengaliNumber(breakingList.length)}টি জরুরি খবর
                  </span>
                </div>

                {leadBreaking && (
                  <StoryCard
                    story={leadBreaking}
                    variant="lead"
                    isSaved={savedIds.includes(leadBreaking.id)}
                    userReaction={userVotes[`${leadBreaking.id}_reaction`]}
                    userPollChoice={userVotes[`${leadBreaking.id}_poll`]}
                    onOpen={(st) => {
                      setOpenShareTab(false);
                      setActiveStory(st);
                    }}
                    onToggleSave={handleToggleSave}
                    onQuickShare={(st) => {
                      setOpenShareTab(true);
                      setActiveStory(st);
                    }}
                    onReact={handleReact}
                    onVotePoll={handleVotePoll}
                  />
                )}

                {moreBreaking.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {moreBreaking.map((st) => (
                      <StoryCard
                        key={st.id}
                        story={st}
                        variant="featured"
                        isSaved={savedIds.includes(st.id)}
                        userReaction={userVotes[`${st.id}_reaction`]}
                        userPollChoice={userVotes[`${st.id}_poll`]}
                        onOpen={(s) => {
                          setOpenShareTab(false);
                          setActiveStory(s);
                        }}
                        onToggleSave={handleToggleSave}
                        onQuickShare={(s) => {
                          setOpenShareTab(true);
                          setActiveStory(s);
                        }}
                        onReact={handleReact}
                        onVotePoll={handleVotePoll}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* In-feed sponsor slot separating Breaking & All News */}
              {inFeedBanner && (
                <SponsorSlot
                  banner={inFeedBanner}
                  variant="in-feed"
                  onView={handleBannerView}
                  onClick={handleBannerClick}
                />
              )}

              {/* Section 2: ALL OTHER NEWS IN SERIAL ORDER */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <section className="lg:col-span-8 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6CEBE] dark:border-[#2E2C28] pb-2.5">
                    <div className="flex items-baseline gap-3">
                      <h2 className="font-editorial text-2xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
                        সব খবর
                      </h2>
                      <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                        দেখছেন {toBengaliNumber(visibleOtherNews.length)} / {toBengaliNumber(otherNewsList.length)}টি
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setSortBy('latest')}
                        className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                          sortBy === 'latest'
                            ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917] dark:bg-[#F2EFE9] dark:text-[#111110] font-semibold'
                            : 'border-[#E7E2D8] dark:border-[#2E2C28] text-stone-600 dark:text-stone-300 hover:border-[#9A3412]'
                        }`}
                      >
                        সর্বশেষ
                      </button>
                      <button
                        type="button"
                        onClick={() => setSortBy('popular')}
                        className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                          sortBy === 'popular'
                            ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917] dark:bg-[#F2EFE9] dark:text-[#111110] font-semibold'
                            : 'border-[#E7E2D8] dark:border-[#2E2C28] text-stone-600 dark:text-stone-300 hover:border-[#9A3412]'
                        }`}
                      >
                        বেশি সোর্সে আলোচিত
                      </button>
                    </div>
                  </div>

                  {otherNewsList.length === 0 ? (
                    <p className="text-sm text-stone-500 py-8">
                      ব্রেকিং নিউজের বাইরে এই মুহূর্তে অতিরিক্ত খবর নেই।
                    </p>
                  ) : (
                    <div className="space-y-5">
                      {visibleOtherNews.map((st) => (
                        <StoryCard
                          key={st.id}
                          story={st}
                          variant="compact"
                          isSaved={savedIds.includes(st.id)}
                          userReaction={userVotes[`${st.id}_reaction`]}
                          userPollChoice={userVotes[`${st.id}_poll`]}
                          onOpen={(s) => {
                            setOpenShareTab(false);
                            setActiveStory(s);
                          }}
                          onToggleSave={handleToggleSave}
                          onQuickShare={(s) => {
                            setOpenShareTab(true);
                            setActiveStory(s);
                          }}
                          onReact={handleReact}
                          onVotePoll={handleVotePoll}
                        />
                      ))}

                      {otherNewsList.length > visibleCount && (
                        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => setVisibleCount((prev) => prev + 20)}
                            className="w-full sm:w-auto px-6 py-2.5 text-sm font-semibold border border-[#1C1917] dark:border-[#F2EFE9] text-[#1C1917] dark:text-[#F2EFE9] hover:bg-[#1C1917] hover:text-[#FBF9F5] dark:hover:bg-[#F2EFE9] dark:hover:text-[#111110] transition-colors cursor-pointer tabular-nums"
                          >
                            আরও খবর দেখুন ({toBengaliNumber(otherNewsList.length - visibleCount)}টি বাকি)
                          </button>
                          <button
                            type="button"
                            onClick={() => setVisibleCount(otherNewsList.length)}
                            className="text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline cursor-pointer"
                          >
                            সব একসাথে দেখুন
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Editorial Sidebar */}
                <aside className="lg:col-span-4 space-y-7">
                  {sidebarBanner && (
                    <SponsorSlot
                      banner={sidebarBanner}
                      variant="sidebar"
                      onView={handleBannerView}
                      onClick={handleBannerClick}
                    />
                  )}

                  <section className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-5 space-y-4">
                    <h3 className="font-editorial text-xl font-bold border-b border-[#E7E2D8] dark:border-[#2E2C28] pb-2.5">
                      সর্বাধিক সোর্সে প্রকাশিত
                    </h3>
                    <div className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28]">
                      {[...allStories]
                        .sort((a, b) => b.sourceCount - a.sourceCount)
                        .slice(0, 4)
                        .map((st, idx) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setOpenShareTab(false);
                              setActiveStory(st);
                            }}
                            className="w-full py-3 text-left flex gap-3 hover:text-[#9A3412] dark:hover:text-orange-400 transition-colors cursor-pointer"
                          >
                            <span className="font-mono text-xs font-semibold text-stone-400 pt-1 tabular-nums">
                              0{idx + 1}
                            </span>
                            <div className="space-y-1 min-w-0">
                              <p className="text-sm font-semibold leading-snug line-clamp-2">
                                {st.title}
                              </p>
                              <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                                {toBengaliNumber(st.sourceCount)}টি সোর্স ·{' '}
                                {st.verificationStatus === 'verified_multi' ? 'নিশ্চিত' : 'যাচাই চলছে'}
                              </p>
                            </div>
                          </button>
                        ))}
                    </div>
                  </section>

                  <section className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-[#F5F1E9] dark:bg-[#171614] p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      {BRAND_NAME} ফ্যাক্ট-চেক ও কপিরাইট নীতি
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                      প্রতিটি খবর একাধিক পত্রিকা ও টিভি চ্যানেল থেকে যাচাই করে মৌলিক সারাংশ, ফ্যাক্ট-চেক অবস্থা, YouTube/Facebook ভিডিও লিংক এবং মূল সোর্সের সরাসরি লিংকসহ প্রকাশ করা হয়।
                    </p>
                  </section>

                  {!user && (
                    <section className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-5 space-y-3">
                      <h3 className="font-editorial text-lg font-bold">এলাকার খবর পাঠান ও ভোট সিঙ্ক করুন</h3>
                      <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                        গুগল দিয়ে অ্যাকাউন্ট খুললে আপনি নিজের এলাকার খবর জমা দিতে পারবেন এবং রিঅ্যাকশন, পোল ভোট ও সংরক্ষিত খবর সিঙ্ক থাকবে। অ্যাডমিন অনুমোদনের পরই খবরটি প্রকাশিত হবে।
                      </p>
                      <button
                        type="button"
                        onClick={handleSignIn}
                        className="w-full py-2 text-xs font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] cursor-pointer"
                      >
                        গুগল দিয়ে সাইন ইন
                      </button>
                    </section>
                  )}
                </aside>
              </div>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-[#E7E2D8] dark:border-[#2E2C28] mt-14 py-8 bg-[#F5F1E9] dark:bg-[#141311]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-600 dark:text-stone-400">
            <div className="inline-flex items-center shrink-0 dark:bg-[#FBF9F5] dark:px-3 dark:py-1 dark:rounded-[2px]">
              <img
                src={BRAND_LOGO_URL}
                alt={BRAND_NAME}
                className="h-12 sm:h-14 w-auto object-contain block"
              />
            </div>
            <p className="text-center">
              কপিরাইট-নিরাপদ বাংলা সংবাদ অ্যাগ্রিগেটর · প্রতিটি মূল প্রতিবেদন ও ভিডিওর স্বত্ব সংশ্লিষ্ট সংবাদমাধ্যমের।
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setView('digest')}
                className="font-semibold text-[#9A3412] dark:text-orange-400 hover:underline cursor-pointer"
              >
                সকালের ডাইজেস্ট
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => setView('admin')}
                  className="text-stone-500 dark:text-stone-400 hover:text-[#1C1917] dark:hover:text-[#F2EFE9] hover:underline cursor-pointer"
                >
                  অ্যাডমিন লগইন
                </button>
              )}
            </div>
          </div>
        </footer>

        {/* Full Article Reader, Source Compare, Videos, Fact-Check & Share Card Modal */}
        {activeStory && (
          <StoryModal
            story={activeStory}
            isSaved={savedIds.includes(activeStory.id)}
            userReaction={userVotes[`${activeStory.id}_reaction`]}
            userPollChoice={userVotes[`${activeStory.id}_poll`]}
            initialShareTab={openShareTab}
            onClose={() => setActiveStory(null)}
            onToggleSave={handleToggleSave}
            onReact={handleReact}
            onVotePoll={handleVotePoll}
            onFactCheckUpdated={handleFactCheckUpdated}
          />
        )}

        {/* Toast */}
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 text-xs font-semibold flex items-center gap-3 border shadow-sm ${
              toast.tone === 'error'
                ? 'bg-red-950 text-red-50 border-red-800'
                : 'bg-[#1C1917] text-[#FBF9F5] border-stone-700 dark:bg-[#F2EFE9] dark:text-[#111110]'
            }`}
          >
            <span>{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="বন্ধ"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
