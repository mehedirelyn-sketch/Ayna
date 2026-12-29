import { auth } from '../lib/firebase';
import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Megaphone,
  Newspaper,
  Pin,
  Plus,
  RefreshCw,
  Rss,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BRAND_LOGO_URL,
  BRAND_NAME,
  CATEGORIES,
  CATEGORY_LABELS,
  detectVideoPlatform,
  EDITORIAL_IMAGES,
  formatRelativeBangla,
  isBannerCurrentlyActive,
  makeSafeId,
  sanitizeExternalUrl,
  toBengaliNumber,
} from '../lib/constants';
import {
  deleteBannerById,
  deleteSourceById,
  deleteStoryById,
  fetchAllSubmissionsForAdmin,
  saveBanner,
  saveSource,
  saveStoryToFirestore,
  seedDefaultSources,
  updateStoryFlags,
} from '../lib/firestoreService';
import { SubmissionsQueue } from './SubmissionsQueue';
import type {
  BannerSlot,
  FactCheckStatus,
  NewsCategory,
  NewsSourceConfig,
  NewsStory,
  NewsSubmission,
  SponsorBanner,
} from '../types/news';

interface AdminPanelProps {
  user: { uid: string; email: string | null; emailVerified: boolean; displayName: string | null } | null;
  isAdmin: boolean;
  stories: NewsStory[];
  storedCount: number;
  sources: NewsSourceConfig[];
  banners: SponsorBanner[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'error') => void;
}

async function adminHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` };
}

export function AdminPanel({
  user,
  isAdmin,
  stories,
  storedCount,
  sources,
  banners,
  onSignIn,
  onSignOut,
  onRefreshAll,
  onNotify,
}: AdminPanelProps) {
  const [tab, setTab] = useState<'stories' | 'submissions' | 'banners' | 'sources'>('stories');
  const [submissions, setSubmissions] = useState<NewsSubmission[]>([]);
  const [collecting, setCollecting] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSubmissions = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const list = await fetchAllSubmissionsForAdmin();
      setSubmissions(list);
    } catch {
      // Quietly keep panel usable
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadSubmissions();
    }
  }, [isAdmin, loadSubmissions]);

  // Manual story form
  const [stTitle, setStTitle] = useState('');
  const [stSummary, setStSummary] = useState('');
  const [stFullReport, setStFullReport] = useState('');
  const [stWhy, setStWhy] = useState('');
  const [stCategory, setStCategory] = useState<NewsCategory>('national');
  const [stImage, setStImage] = useState<string>(EDITORIAL_IMAGES.heroDhaka);
  const [stSourceName, setStSourceName] = useState('আয়না ডেস্ক');
  const [stSourceUrl, setStSourceUrl] = useState('https://www.prothomalo.com/');
  const [stVideoUrl, setStVideoUrl] = useState('');
  const [stFactStatus, setStFactStatus] = useState<FactCheckStatus>('verified');
  const [stFactNote, setStFactNote] = useState('');
  const [stBreaking, setStBreaking] = useState(true);
  const [stPinned, setStPinned] = useState(true);
  const [stDigest, setStDigest] = useState(true);
  const [stTimelineGroup, setStTimelineGroup] = useState('');
  const [stPollQ, setStPollQ] = useState('এই সিদ্ধান্তের সঙ্গে আপনি কি একমত?');
  const [stPollOpts, setStPollOpts] = useState('একমত, দ্বিমত, নিশ্চিত নই');

  // Banner form
  const todayStr = new Date().toISOString().slice(0, 10);
  const nextMonthStr = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [bnTitle, setBnTitle] = useState('');
  const [bnSponsor, setBnSponsor] = useState('');
  const [bnDesc, setBnDesc] = useState('');
  const [bnTarget, setBnTarget] = useState('https://');
  const [bnImage, setBnImage] = useState<string>(EDITORIAL_IMAGES.sponsorShowcase);
  const [bnCta, setBnCta] = useState('বিস্তারিত দেখুন');
  const [bnSlot, setBnSlot] = useState<BannerSlot>('in-feed');
  const [bnStart, setBnStart] = useState(todayStr);
  const [bnEnd, setBnEnd] = useState(nextMonthStr);

  // Source form
  const [srcName, setSrcName] = useState('');
  const [srcDomain, setSrcDomain] = useState('');
  const [srcRss, setSrcRss] = useState('');
  const [srcCat, setSrcCat] = useState<NewsCategory>('national');
  const [testingRss, setTestingRss] = useState(false);
  const [rssTestMsg, setRssTestMsg] = useState('');

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-8 space-y-4">
          <div className="flex justify-center">
            <div className="inline-flex items-center dark:bg-[#FBF9F5] dark:px-3 dark:py-1 dark:rounded-[2px]">
              <img
                src={BRAND_LOGO_URL}
                alt={BRAND_NAME}
                className="h-14 w-auto object-contain block"
              />
            </div>
          </div>
          <h2 className="font-editorial text-3xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
            অ্যাডমিন ও স্পনসর প্যানেল
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            ম্যানুয়াল খবর যোগ, শীর্ষে পিন করা, RSS সোর্স ব্যবস্থাপনা এবং স্পনসর ব্যানারের ক্লিক ও ভিউ রিপোর্ট দেখতে অ্যাডমিন গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center justify-center px-6 py-2.5 text-sm font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] transition-colors cursor-pointer"
          >
            গুগল দিয়ে সাইন ইন করুন
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-4">
        <div className="border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-8 space-y-4">
          <h2 className="font-editorial text-2xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
            এই অংশটি কেবল পোর্টাল অ্যাডমিনের জন্য
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            আপনি সাধারণ অ্যাকাউন্ট (<span className="font-mono text-xs">{user.email}</span>) হিসেবে সাইন ইন আছেন। খবর প্রকাশ, ব্যানার ও সোর্স ব্যবস্থাপনার পূর্ণ অ্যাক্সেস কেবল অনুমোদিত অ্যাডমিনের জন্য সংরক্ষিত। আপনি &ldquo;খবর পাঠান&rdquo; পেজ থেকে আপনার এলাকার খবর জমা দিতে পারবেন।
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="px-5 py-2 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            সাইন আউট করুন
          </button>
        </div>
      </div>
    );
  }

  const pendingSubCount = submissions.filter((s) => s.status === 'pending').length;
  const totalViews = banners.reduce((acc, b) => acc + (b.views || 0), 0);
  const totalClicks = banners.reduce((acc, b) => acc + (b.clicks || 0), 0);
  const avgCtr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(1) : '0.0';

  const handleAiSummarize = async () => {
    if (stTitle.trim().length < 4) {
      onNotify('আগে শিরোনাম লিখুন।', 'error');
      return;
    }
    setSummarizing(true);
    try {
      const res = await fetch('/api/summarize-story', {
        method: 'POST',
        headers: await adminHeaders(),
        body: JSON.stringify({ headline: stTitle, notes: stSummary }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'সারাংশ তৈরি করা যায়নি');
      if (Array.isArray(data.summaryLines)) setStSummary(data.summaryLines.join('\n'));
      if (typeof data.fullReport === 'string') setStFullReport(data.fullReport);
      if (typeof data.whyItMatters === 'string') setStWhy(data.whyItMatters);
      if (typeof data.pollQuestion === 'string') setStPollQ(data.pollQuestion);
      if (Array.isArray(data.pollOptions)) setStPollOpts(data.pollOptions.slice(0, 3).join(', '));
      onNotify('সারাংশ, বিস্তারিত প্রতিবেদন ও পোল তৈরি হয়েছে।');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI সারাংশ ব্যর্থ', 'error');
    } finally {
      setSummarizing(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stTitle.trim().length < 4) {
      onNotify('শিরোনাম অন্তত ৪ অক্ষরের হতে হবে।', 'error');
      return;
    }
    setSaving(true);
    try {
      const summaryLines = stSummary
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3);
      const pollOptions = stPollOpts
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3);

      await saveStoryToFirestore({
        id: makeSafeId('man'),
        title: stTitle.trim(),
        summaryLines: summaryLines.length > 0 ? summaryLines : [stTitle.trim()],
        fullReport: stFullReport.trim() || summaryLines.join('\n\n') || stTitle.trim(),
        whyItMatters: stWhy.trim() || 'সম্পাদকের বিশেষ প্রতিবেদন — বিস্তারিত পড়তে মূল সোর্স দেখুন।',
        category: stCategory,
        sources: [
          {
            name: stSourceName.trim() || 'আয়না ডেস্ক',
            headline: stTitle.trim(),
            url: sanitizeExternalUrl(stSourceUrl) === '#' ? 'https://www.prothomalo.com/' : stSourceUrl.trim(),
            publishedAt: new Date().toISOString(),
          },
        ],
        sourceCount: 1,
        verificationStatus: stFactStatus === 'verified' ? 'verified_multi' : 'single_source',
        factCheck: {
          status: stFactStatus,
          note: stFactNote.trim() || 'আয়না সম্পাদকীয় টিম কর্তৃক পর্যালোচিত।',
          checkedAt: new Date().toISOString(),
        },
        videoLinks:
          stVideoUrl.trim().startsWith('http')
            ? [
                {
                  platform: detectVideoPlatform(stVideoUrl.trim()),
                  title: `${stSourceName.trim() || 'আয়না'} ভিডিও`,
                  url: stVideoUrl.trim(),
                },
              ]
            : [],
        isBreaking: stBreaking,
        isPinned: stPinned,
        isManual: true,
        isDigest: stDigest,
        imageUrl: stImage.trim() || EDITORIAL_IMAGES.heroDhaka,
        timelineGroup: stTimelineGroup.trim() || undefined,
        timelineLabel: stTimelineGroup.trim() ? 'বিশেষ আপডেট' : undefined,
        pollQuestion: stPollQ.trim() || 'এই খবরের সাথে আপনি কি একমত?',
        pollOptions: pollOptions.length >= 2 ? pollOptions : ['একমত', 'দ্বিমত', 'নিশ্চিত নই'],
        pollCounts: { opt0: 0, opt1: 0, opt2: 0 },
        reactions: { like: 0, love: 0, shock: 0, sad: 0, angry: 0 },
        publishedAt: new Date().toISOString(),
      });
      setStTitle('');
      setStSummary('');
      setStFullReport('');
      setStWhy('');
      setStVideoUrl('');
      setStFactNote('');
      setStTimelineGroup('');
      onNotify('নতুন খবর সফলভাবে প্রকাশিত হয়েছে।');
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'খবর সংরক্ষণ ব্যর্থ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCollectLive = async () => {
    setCollecting(true);
    try {
      const enabledSources = sources.filter((s) => s.enabled);
      const res = await fetch('/api/collect-news', {
        method: 'POST',
        headers: await adminHeaders(),
        body: JSON.stringify({ sources: enabledSources }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'লাইভ সংগ্রহ ব্যর্থ');
      const items = Array.isArray(data.stories) ? data.stories : [];
      const toSave = items.slice(0, 10);
      for (const item of toSave) {
        await saveStoryToFirestore({
          id: item.id || makeSafeId('auto'),
          title: item.title,
          summaryLines: item.summaryLines || [item.title],
          fullReport: item.fullReport,
          whyItMatters: item.whyItMatters || 'গুরুত্বপূর্ণ সাম্প্রতিক আপডেট।',
          category: item.category,
          sources: item.sources,
          sourceCount: item.sourceCount,
          verificationStatus: item.verificationStatus,
          factCheck: item.factCheck,
          videoLinks: Array.isArray(item.videoLinks) ? item.videoLinks : [],
          isBreaking: Boolean(item.isBreaking),
          isPinned: false,
          isManual: false,
          isDigest: Boolean(item.isDigest),
          imageUrl: item.imageUrl,
          timelineGroup: item.timelineGroup || undefined,
          timelineLabel: item.timelineLabel || undefined,
          pollQuestion: item.pollQuestion || 'আপনার মত কী?',
          pollOptions: item.pollOptions || ['একমত', 'দ্বিমত', 'পর্যবেক্ষণ করছি'],
          pollCounts: { opt0: 0, opt1: 0, opt2: 0 },
          reactions: { like: 0, love: 0, shock: 0, sad: 0, angry: 0 },
          publishedAt: item.publishedAt || new Date().toISOString(),
        });
      }
      onNotify(`${toBengaliNumber(toSave.length)}টি ক্লাস্টার্ড খবর ডেটাবেসে সংরক্ষিত হয়েছে।`);
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'সংগ্রহ ব্যর্থ হয়েছে', 'error');
    } finally {
      setCollecting(false);
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bnTitle.trim() || !bnSponsor.trim() || !bnTarget.startsWith('http')) {
      onNotify('ব্যানারের শিরোনাম, স্পনসরের নাম এবং বৈধ https:// লিংক দিন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveBanner({
        id: makeSafeId('bn'),
        title: bnTitle.trim(),
        sponsorName: bnSponsor.trim(),
        description: bnDesc.trim(),
        imageUrl: bnImage.trim() || EDITORIAL_IMAGES.sponsorShowcase,
        targetUrl: bnTarget.trim(),
        ctaLabel: bnCta.trim() || 'বিস্তারিত দেখুন',
        slot: bnSlot,
        startDate: bnStart,
        endDate: bnEnd,
        active: true,
      });
      setBnTitle('');
      setBnSponsor('');
      setBnDesc('');
      setBnTarget('https://');
      onNotify('স্পনসর ব্যানার যোগ হয়েছে।');
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ব্যানার যোগ ব্যর্থ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestRss = async () => {
    if (!srcRss.startsWith('http')) {
      setRssTestMsg('বৈধ https:// RSS লিংক লিখুন।');
      return;
    }
    setTestingRss(true);
    setRssTestMsg('');
    try {
      const res = await fetch('/api/test-rss', {
        method: 'POST',
        headers: await adminHeaders(),
        body: JSON.stringify({ rssUrl: srcRss, name: srcName, domain: srcDomain, category: srcCat }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'ফিড পড়া যায়নি');
      setRssTestMsg(`সফল: ${toBengaliNumber(data.count)}টি সাম্প্রতিক শিরোনাম পাওয়া গেছে।`);
    } catch (err) {
      setRssTestMsg(err instanceof Error ? err.message : 'যাচাই ব্যর্থ');
    } finally {
      setTestingRss(false);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcName.trim() || !srcRss.startsWith('http')) {
      onNotify('সোর্সের নাম ও বৈধ RSS লিংক দিন।', 'error');
      return;
    }
    setSaving(true);
    try {
      const domain = srcDomain.trim() || new URL(srcRss).hostname;
      await saveSource({
        id: makeSafeId('src'),
        name: srcName.trim(),
        domain,
        rssUrl: srcRss.trim(),
        category: srcCat,
        enabled: true,
        lastSyncedAt: '',
        articleCount: 0,
      });
      setSrcName('');
      setSrcDomain('');
      setSrcRss('');
      setRssTestMsg('');
      onNotify('নতুন RSS সোর্স যুক্ত হয়েছে।');
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'সোর্স যোগ ব্যর্থ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedSources = async () => {
    setSaving(true);
    try {
      await seedDefaultSources();
      onNotify('ডিফল্ট বাংলা ও আন্তর্জাতিক RSS সোর্স যুক্ত হয়েছে।');
      await onRefreshAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'সোর্স সিড ব্যর্থ', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="border-b border-[#D6CEBE] dark:border-[#2E2C28] pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-3">
            <div className="inline-flex items-center dark:bg-[#FBF9F5] dark:px-2 dark:py-0.5 dark:rounded-[2px]">
              <img
                src={BRAND_LOGO_URL}
                alt={BRAND_NAME}
                className="h-8 w-auto object-contain block"
              />
            </div>
            <p className="text-xs text-[#9A3412] dark:text-orange-400 font-medium">
              অ্যাডমিন কন্ট্রোল · {user.email}
            </p>
          </div>
          <h2 className="font-editorial text-3xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
            পোর্টাল ও স্পনসর ব্যবস্থাপনা
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={collecting}
            onClick={handleCollectLive}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${collecting ? 'animate-spin' : ''}`} />
            {collecting ? 'সংগ্রহ হচ্ছে...' : 'লাইভ খবর সংগ্রহ ও সেভ'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
          >
            সাইন আউট
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-4 space-y-1">
          <p className="text-xs text-stone-500 dark:text-stone-400">সংরক্ষিত খবর</p>
          <p className="font-mono text-2xl font-semibold tabular-nums">{toBengaliNumber(storedCount)}</p>
        </div>
        <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-4 space-y-1">
          <p className="text-xs text-stone-500 dark:text-stone-400">সক্রিয় RSS সোর্স</p>
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {toBengaliNumber(sources.filter((s) => s.enabled).length)}
          </p>
        </div>
        <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-4 space-y-1">
          <p className="text-xs text-stone-500 dark:text-stone-400">স্পনসর ভিউ / ক্লিক</p>
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {toBengaliNumber(totalViews)} / {toBengaliNumber(totalClicks)}
          </p>
        </div>
        <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-4 space-y-1">
          <p className="text-xs text-stone-500 dark:text-stone-400">গড় CTR</p>
          <p className="font-mono text-2xl font-semibold tabular-nums">{toBengaliNumber(avgCtr)}%</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-[#E7E2D8] dark:border-[#2E2C28] flex items-center gap-6 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setTab('stories')}
          className={`inline-flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
            tab === 'stories'
              ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
              : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
          }`}
        >
          <Newspaper className="w-4 h-4" />
          খবর ও পিন
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('submissions');
            loadSubmissions();
          }}
          className={`inline-flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer tabular-nums ${
            tab === 'submissions'
              ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
              : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
          }`}
        >
          <MapPin className="w-4 h-4" />
          এলাকার খবর অনুমোদন ({toBengaliNumber(pendingSubCount)})
        </button>
        <button
          type="button"
          onClick={() => setTab('banners')}
          className={`inline-flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
            tab === 'banners'
              ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
              : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          স্পনসর ব্যানার ও রিপোর্ট
        </button>
        <button
          type="button"
          onClick={() => setTab('sources')}
          className={`inline-flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
            tab === 'sources'
              ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
              : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
          }`}
        >
          <Rss className="w-4 h-4" />
          RSS সোর্স
        </button>
      </div>

      {/* Tab: Local Citizen News Moderation Queue */}
      {tab === 'submissions' && (
        <SubmissionsQueue
          submissions={submissions}
          onRefresh={async () => {
            await loadSubmissions();
            await onRefreshAll();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Tab 1: Stories */}
      {tab === 'stories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateStory}
            className="lg:col-span-5 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-bold">ম্যানুয়াল খবর যোগ করুন</h3>
              <button
                type="button"
                disabled={summarizing}
                onClick={handleAiSummarize}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {summarizing ? 'তৈরি হচ্ছে...' : 'AI সারাংশ'}
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">শিরোনাম *</label>
              <input
                value={stTitle}
                onChange={(e) => setStTitle(e.target.value)}
                placeholder="সংক্ষিপ্ত ও স্পষ্ট বাংলা শিরোনাম"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ক্যাটাগরি</label>
                <select
                  value={stCategory}
                  onChange={(e) => setStCategory(e.target.value as NewsCategory)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ছবির প্রিসেট</label>
                <select
                  value={stImage}
                  onChange={(e) => setStImage(e.target.value)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
                >
                  <option value={EDITORIAL_IMAGES.heroDhaka}>ঢাকা ও জাতীয়</option>
                  <option value={EDITORIAL_IMAGES.politicsParliament}>রাজনীতি ও সংসদ</option>
                  <option value={EDITORIAL_IMAGES.economyPort}>অর্থনীতি ও বন্দর</option>
                  <option value={EDITORIAL_IMAGES.techInnovation}>প্রযুক্তি ও স্টুডিও</option>
                  <option value={EDITORIAL_IMAGES.internationalGlobal}>আন্তর্জাতিক ও কূটনীতি</option>
                  <option value={EDITORIAL_IMAGES.sportsCricket}>খেলাধুলা ও ক্রিকেট</option>
                  <option value={EDITORIAL_IMAGES.entertainmentCinema}>বিনোদন ও সংস্কৃতি</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">
                ৩ লাইনের সারাংশ (প্রতি লাইন এন্টার দিয়ে আলাদা করুন)
              </label>
              <textarea
                value={stSummary}
                onChange={(e) => setStSummary(e.target.value)}
                rows={3}
                placeholder="১ম পয়েন্ট&#10;২য় পয়েন্ট&#10;৩য় পয়েন্ট"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">
                কভার ছবির লিংক (অনলাইন https:// বা প্রিসেট)
              </label>
              <input
                value={stImage}
                onChange={(e) => setStImage(e.target.value)}
                placeholder="https://... বা প্রিসেট ছবি"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">
                বিস্তারিত প্রতিবেদন (পোর্টালে পড়ার জন্য)
              </label>
              <textarea
                value={stFullReport}
                onChange={(e) => setStFullReport(e.target.value)}
                rows={4}
                placeholder="মৌলিক বাংলায় বিস্তারিত প্রতিবেদন লিখুন..."
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">
                YouTube / Facebook ভিডিও লিংক (ঐচ্ছিক)
              </label>
              <input
                value={stVideoUrl}
                onChange={(e) => setStVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... বা Facebook video"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ফ্যাক্ট-চেক স্ট্যাটাস</label>
                <select
                  value={stFactStatus}
                  onChange={(e) => setStFactStatus(e.target.value as FactCheckStatus)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
                >
                  <option value="verified">সত্য ও নিশ্চিত</option>
                  <option value="mostly_true">অধিকাংশ সত্য</option>
                  <option value="developing">যাচাই চলছে</option>
                  <option value="misleading">বিভ্রান্তিকর / সতর্কতা</option>
                  <option value="unverified">অনিশ্চিত</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ফ্যাক্ট-চেক নোট</label>
                <input
                  value={stFactNote}
                  onChange={(e) => setStFactNote(e.target.value)}
                  placeholder="যাচাইয়ের সংক্ষিপ্ত কারণ"
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">কেন গুরুত্বপূর্ণ</label>
              <input
                value={stWhy}
                onChange={(e) => setStWhy(e.target.value)}
                placeholder="পাঠকের জীবনে এর প্রভাব কী?"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">সোর্সের নাম</label>
                <input
                  value={stSourceName}
                  onChange={(e) => setStSourceName(e.target.value)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">মূল লিংক</label>
                <input
                  value={stSourceUrl}
                  onChange={(e) => setStSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">
                টাইমলাইন গ্রুপ (ঐচ্ছিক)
              </label>
              <input
                value={stTimelineGroup}
                onChange={(e) => setStTimelineGroup(e.target.value)}
                placeholder="যেমন: বাজেট ও মূল্যস্ফীতি ২০২৬"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">পোল প্রশ্ন</label>
              <input
                value={stPollQ}
                onChange={(e) => setStPollQ(e.target.value)}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
              <input
                value={stPollOpts}
                onChange={(e) => setStPollOpts(e.target.value)}
                placeholder="কমা দিয়ে ৩টি অপশন লিখুন"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-xs pt-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={stPinned} onChange={(e) => setStPinned(e.target.checked)} />
                শীর্ষে পিন করুন
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={stBreaking} onChange={(e) => setStBreaking(e.target.checked)} />
                ব্রেকিং নিউজ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={stDigest} onChange={(e) => setStDigest(e.target.checked)} />
                সকালের ডাইজেস্ট
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              খবর প্রকাশ করুন
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h3 className="font-editorial text-xl font-bold">
              ডেটাবেসে থাকা খবর ({toBengaliNumber(stories.filter((s) => !s.isLiveOnly).length)})
            </h3>
            <div className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28] border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917]">
              {stories.filter((s) => !s.isLiveOnly).length === 0 ? (
                <div className="p-6 text-sm text-stone-500 space-y-2">
                  <p>এখনো ডেটাবেসে কোনো স্থায়ী খবর সংরক্ষিত হয়নি।</p>
                  <p className="text-xs">
                    উপরের <strong>&ldquo;লাইভ খবর সংগ্রহ ও সেভ&rdquo;</strong> বাটনে ক্লিক করে রিয়েল নিউজ সেভ করুন অথবা বাম পাশ থেকে ম্যানুয়াল খবর যোগ করুন।
                  </p>
                </div>
              ) : (
                stories
                  .filter((s) => !s.isLiveOnly)
                  .map((s) => (
                    <div key={s.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                          <span className="font-semibold text-[#9A3412] dark:text-orange-400">
                            {CATEGORY_LABELS[s.category]}
                          </span>
                          <span>·</span>
                          <span>{toBengaliNumber(s.sourceCount)} সোর্স</span>
                          {s.isPinned && (
                            <>
                              <span>·</span>
                              <span className="font-medium text-[#1C1917] dark:text-[#F2EFE9]">পিন করা</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{formatRelativeBangla(s.publishedAt)}</span>
                        </div>
                        <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFE9] leading-snug">
                          {s.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title={s.isPinned ? 'পিন সরান' : 'শীর্ষে পিন করুন'}
                          onClick={async () => {
                            await updateStoryFlags(s.id, { isPinned: !s.isPinned });
                            onNotify(s.isPinned ? 'পিন সরানো হয়েছে।' : 'খবরটি শীর্ষে পিন হয়েছে।');
                            await onRefreshAll();
                          }}
                          className={`p-2 cursor-pointer ${
                            s.isPinned ? 'text-[#9A3412] dark:text-orange-400' : 'text-stone-400 hover:text-[#1C1917]'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="মুছুন"
                          onClick={async () => {
                            await deleteStoryById(s.id);
                            onNotify('খবরটি মুছে ফেলা হয়েছে।');
                            await onRefreshAll();
                          }}
                          className="p-2 text-stone-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Sponsor Banners & Analytics */}
      {tab === 'banners' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateBanner}
            className="lg:col-span-5 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-6 space-y-4"
          >
            <h3 className="font-editorial text-xl font-bold">নতুন স্পনসর ব্যানার</h3>
            <p className="text-xs text-stone-500">
              পাঠকের আস্থা বজায় রাখতে প্রতিটি ব্যানারে স্বয়ংক্রিয়ভাবে &ldquo;স্পনসরড&rdquo; লেবেল দেখানো হবে।
            </p>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">স্পনসরের নাম *</label>
              <input
                value={bnSponsor}
                onChange={(e) => setBnSponsor(e.target.value)}
                placeholder="যেমন: বেঙ্গল ফিনটেক"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ব্যানার শিরোনাম *</label>
              <input
                value={bnTitle}
                onChange={(e) => setBnTitle(e.target.value)}
                placeholder="সংক্ষিপ্ত প্রচারণামূলক শিরোনাম"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">সংক্ষিপ্ত বিবরণ</label>
              <textarea
                value={bnDesc}
                onChange={(e) => setBnDesc(e.target.value)}
                rows={2}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">স্লট</label>
                <select
                  value={bnSlot}
                  onChange={(e) => setBnSlot(e.target.value as BannerSlot)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
                >
                  <option value="header">হেডার (উপরে)</option>
                  <option value="in-feed">খবরের মাঝে (In-feed)</option>
                  <option value="sidebar">সাইডবার</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">বাটন লেখা</label>
                <input
                  value={bnCta}
                  onChange={(e) => setBnCta(e.target.value)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ক্লিক লিংক *</label>
              <input
                value={bnTarget}
                onChange={(e) => setBnTarget(e.target.value)}
                placeholder="https://sponsor-site.com"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ব্যানার ছবি URL</label>
              <input
                value={bnImage}
                onChange={(e) => setBnImage(e.target.value)}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">শুরুর তারিখ</label>
                <input
                  type="date"
                  value={bnStart}
                  onChange={(e) => setBnStart(e.target.value)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-600 dark:text-stone-400">শেষের তারিখ</label>
                <input
                  type="date"
                  value={bnEnd}
                  onChange={(e) => setBnEnd(e.target.value)}
                  className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 text-sm font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] disabled:opacity-60 cursor-pointer"
            >
              ব্যানার সংরক্ষণ করুন
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#9A3412] dark:text-orange-400" />
              <h3 className="font-editorial text-xl font-bold">ব্যানার শিডিউল ও অ্যানালিটিক্স রিপোর্ট</h3>
            </div>

            <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E7E2D8] dark:border-[#2E2C28] text-xs text-stone-500">
                    <th className="p-3 font-semibold">স্পনসর ও শিরোনাম</th>
                    <th className="p-3 font-semibold whitespace-nowrap">স্লট</th>
                    <th className="p-3 font-semibold whitespace-nowrap">সময়সীমা</th>
                    <th className="p-3 font-semibold text-right whitespace-nowrap">ভিউ</th>
                    <th className="p-3 font-semibold text-right whitespace-nowrap">ক্লিক</th>
                    <th className="p-3 font-semibold text-right whitespace-nowrap">CTR</th>
                    <th className="p-3 font-semibold text-right">কাজ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28]">
                  {banners.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-stone-500">
                        এখনো কোনো স্পনসর ব্যানার যুক্ত হয়নি।
                      </td>
                    </tr>
                  ) : (
                    banners.map((b) => {
                      const live = isBannerCurrentlyActive(b);
                      const ctr = b.views > 0 ? ((b.clicks / b.views) * 100).toFixed(1) : '0.0';
                      return (
                        <tr key={b.id}>
                          <td className="p-3 min-w-[180px]">
                            <div className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">{b.sponsorName}</div>
                            <div className="text-xs text-stone-500 truncate max-w-[200px]">{b.title}</div>
                            <div className={`text-[11px] font-medium mt-0.5 ${live ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-400'}`}>
                              {live ? 'চালু আছে' : b.active ? 'শিডিউল বাইরে' : 'বন্ধ'}
                            </div>
                          </td>
                          <td className="p-3 text-xs whitespace-nowrap">{b.slot}</td>
                          <td className="p-3 text-xs font-mono whitespace-nowrap">
                            {b.startDate} → {b.endDate}
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums">{toBengaliNumber(b.views)}</td>
                          <td className="p-3 text-right font-mono tabular-nums">{toBengaliNumber(b.clicks)}</td>
                          <td className="p-3 text-right font-mono tabular-nums">{toBengaliNumber(ctr)}%</td>
                          <td className="p-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={async () => {
                                await saveBanner({ ...b, active: !b.active });
                                onNotify(b.active ? 'ব্যানার বন্ধ হয়েছে।' : 'ব্যানার চালু হয়েছে।');
                                await onRefreshAll();
                              }}
                              className="text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline mr-3 cursor-pointer"
                            >
                              {b.active ? 'বন্ধ' : 'চালু'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteBannerById(b.id);
                                onNotify('ব্যানার মুছে ফেলা হয়েছে।');
                                await onRefreshAll();
                              }}
                              className="text-stone-400 hover:text-red-700 align-middle cursor-pointer"
                              aria-label="মুছুন"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: RSS Sources */}
      {tab === 'sources' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleAddSource}
            className="lg:col-span-5 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-6 space-y-4"
          >
            <h3 className="font-editorial text-xl font-bold">নতুন RSS সোর্স যুক্ত করুন</h3>
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">পত্রিকা / টিভি নাম *</label>
              <input
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                placeholder="যেমন: প্রথম আলো"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">ডোমেইন</label>
              <input
                value={srcDomain}
                onChange={(e) => setSrcDomain(e.target.value)}
                placeholder="prothomalo.com"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">RSS ফিড URL *</label>
              <input
                value={srcRss}
                onChange={(e) => setSrcRss(e.target.value)}
                placeholder="https://example.com/feed.xml"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-600 dark:text-stone-400">মূল ক্যাটাগরি</label>
              <select
                value={srcCat}
                onChange={(e) => setSrcCat(e.target.value as NewsCategory)}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            {rssTestMsg && <p className="text-xs font-medium text-[#9A3412] dark:text-orange-400">{rssTestMsg}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={testingRss}
                onClick={handleTestRss}
                className="px-4 py-2 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
              >
                {testingRss ? 'যাচাই চলছে...' : 'ফিড টেস্ট'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2 text-xs font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] cursor-pointer"
              >
                সোর্স যোগ করুন
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-editorial text-xl font-bold">
                কনফিগারকৃত সোর্স ({toBengaliNumber(sources.length)})
              </h3>
              {sources.length === 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSeedSources}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-[#9A3412] text-white cursor-pointer"
                >
                  ডিফল্ট ৮টি সোর্স যুক্ত করুন
                </button>
              )}
            </div>

            <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] divide-y divide-[#E7E2D8] dark:divide-[#2E2C28]">
              {sources.length === 0 ? (
                <div className="p-6 text-sm text-stone-500">
                  এখনো কোনো RSS সোর্স সেভ করা নেই। উপরের বাটনে ক্লিক করে প্রথম আলো, বিবিসি বাংলা, ডয়চে ভেলে, ডেইলি স্টারসহ ডিফল্ট সোর্সগুলো যুক্ত করুন।
                </div>
              ) : (
                sources.map((src) => (
                  <div key={src.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                        <span>{src.name}</span>
                        {src.enabled && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        <span>{CATEGORY_LABELS[src.category]}</span>
                        <span>·</span>
                        <a
                          href={sanitizeExternalUrl(src.rssUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:underline truncate max-w-[240px]"
                        >
                          {src.domain}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await saveSource({ ...src, enabled: !src.enabled });
                          onNotify(src.enabled ? 'সোর্স বন্ধ হয়েছে।' : 'সোর্স চালু হয়েছে।');
                          await onRefreshAll();
                        }}
                        className="text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        {src.enabled ? 'বন্ধ করুন' : 'চালু করুন'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSourceById(src.id);
                          onNotify('সোর্স মুছে ফেলা হয়েছে।');
                          await onRefreshAll();
                        }}
                        className="text-stone-400 hover:text-red-700 cursor-pointer"
                        aria-label="মুছুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
