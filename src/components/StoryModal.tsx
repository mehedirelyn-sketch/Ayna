import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BRAND_NAME,
  CATEGORY_LABELS,
  extractYouTubeEmbedUrl,
  FACT_CHECK_LABELS,
  formatRelativeBangla,
  getSafeImageForCategory,
  REACTION_META,
  sanitizeExternalUrl,
  toBengaliNumber,
  VERIFICATION_LABELS,
} from '../lib/constants';
import { downloadDataUrl, generateShareCardDataUrl } from '../lib/shareCard';
import type { FactCheckInfo, NewsStory, PollOptionKey, ReactionKey } from '../types/news';

interface StoryModalProps {
  story: NewsStory;
  isSaved: boolean;
  userReaction?: string;
  userPollChoice?: string;
  initialShareTab?: boolean;
  onClose: () => void;
  onToggleSave: (storyId: string) => void;
  onReact: (story: NewsStory, key: ReactionKey) => Promise<void>;
  onVotePoll: (story: NewsStory, optionKey: PollOptionKey) => Promise<void>;
  onFactCheckUpdated?: (storyId: string, fc: FactCheckInfo) => void;
}

export function StoryModal({
  story,
  isSaved,
  userReaction,
  userPollChoice,
  initialShareTab,
  onClose,
  onToggleSave,
  onReact,
  onVotePoll,
  onFactCheckUpdated,
}: StoryModalProps) {
  const [activeTab, setActiveTab] = useState<'article' | 'compare' | 'videos' | 'share'>(
    initialShareTab ? 'share' : 'article',
  );
  const [shareCardUrl, setShareCardUrl] = useState<string>('');
  const [generatingCard, setGeneratingCard] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [checkingFact, setCheckingFact] = useState(false);
  const [factError, setFactError] = useState('');
  const [localFactCheck, setLocalFactCheck] = useState<FactCheckInfo>(
    story.factCheck || {
      status: story.sourceCount >= 3 ? 'verified' : story.sourceCount === 2 ? 'developing' : 'unverified',
      note:
        story.sourceCount >= 3
          ? `${toBengaliNumber(story.sourceCount)}টি পৃথক সংবাদমাধ্যমে একই তথ্য নিশ্চিত হয়েছে।`
          : 'প্রাথমিক তথ্য যাচাই চলছে; নিচের "লাইভ ফ্যাক্ট-চেক" বাটনে ক্লিক করে এখনই যাচাই করতে পারেন।',
      checkedAt: story.publishedAt,
    },
  );

  const ver = VERIFICATION_LABELS[story.verificationStatus];
  const fcMeta = FACT_CHECK_LABELS[localFactCheck.status];
  const videos = story.videoLinks || [];
  const pollTotal =
    (story.pollCounts?.opt0 ?? 0) +
    (story.pollCounts?.opt1 ?? 0) +
    (story.pollCounts?.opt2 ?? 0);

  const reportParagraphs = (story.fullReport || story.summaryLines.join('\n\n'))
    .split(/\n{2,}|\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [onClose]);

  useEffect(() => {
    if (activeTab === 'share' && !shareCardUrl) {
      setGeneratingCard(true);
      generateShareCardDataUrl(story)
        .then((url) => setShareCardUrl(url))
        .catch(() => {})
        .finally(() => setGeneratingCard(false));
    }
  }, [activeTab, shareCardUrl, story]);

  const handleRunFactCheck = async () => {
    setCheckingFact(true);
    setFactError('');
    try {
      const res = await fetch('/api/fact-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: story.title,
          claim: `${story.summaryLines.join(' ')} ${story.whyItMatters}`,
          sources: story.sources.map((s) => ({ name: s.name, url: s.url })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ফ্যাক্ট-চেক করা যায়নি।');
      const next: FactCheckInfo = {
        status: data.status,
        note: data.note,
        checkedAt: data.checkedAt,
        citations: Array.isArray(data.citations) ? data.citations : [],
      };
      setLocalFactCheck(next);
      onFactCheckUpdated?.(story.id, next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setFactError(
        /429|quota|rate[-_\s]?limit|resource_exhausted/i.test(msg)
          ? 'এই মুহূর্তে ফ্যাক্ট-চেক কোটা পূর্ণ; একটু পরে আবার চেষ্টা করুন।'
          : msg || 'ফ্যাক্ট-চেক করা যায়নি। একটু পরে আবার চেষ্টা করুন।',
      );
    } finally {
      setCheckingFact(false);
    }
  };

  const handleToggleSpeech = () => {
    if (!('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const text = `${story.title}। ${reportParagraphs.join(' ')}। কেন গুরুত্বপূর্ণ: ${story.whyItMatters}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'bn-BD';
    utter.rate = 0.96;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleCopySummary = async () => {
    const text = [
      story.title,
      '',
      ...story.summaryLines.map((l, i) => `${toBengaliNumber(i + 1)}. ${l}`),
      '',
      `ফ্যাক্ট-চেক: ${fcMeta.label} — ${localFactCheck.note}`,
      `কেন গুরুত্বপূর্ণ: ${story.whyItMatters}`,
      `সোর্স (${toBengaliNumber(story.sourceCount)}টি): ${story.sources.map((s) => `${s.name} - ${s.url}`).join('\n')}`,
      `— ${BRAND_NAME}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const shareTextEncoded = encodeURIComponent(
    `${story.title}\n${story.summaryLines[0] || ''}\nসূত্র: ${story.sources[0]?.url || window.location.href}`,
  );
  const firstSourceUrlEncoded = encodeURIComponent(story.sources[0]?.url || window.location.href);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-[2px] p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#FBF9F5] dark:bg-[#171614] border border-[#D6CEBE] dark:border-[#2E2C28] my-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top utility bar */}
        <div className="px-5 sm:px-8 py-4 border-b border-[#E7E2D8] dark:border-[#2E2C28] flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
            <span className="font-semibold text-[#9A3412] dark:text-orange-400">
              {CATEGORY_LABELS[story.category]}
            </span>
            {story.isBreaking && (
              <>
                <span>·</span>
                <span className="font-semibold text-red-700 dark:text-red-400">ব্রেকিং নিউজ</span>
              </>
            )}
            <span>·</span>
            <span>{formatRelativeBangla(story.publishedAt)}</span>
            <span>·</span>
            <span className="tabular-nums">{toBengaliNumber(story.sourceCount)}টি সোর্স</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleToggleSpeech}
              title={isSpeaking ? 'শোনা বন্ধ করুন' : 'পুরো খবর শুনুন'}
              className="p-2 text-stone-600 dark:text-stone-400 hover:text-[#9A3412] cursor-pointer"
            >
              {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onToggleSave(story.id)}
              title="সংরক্ষণ"
              className="p-2 text-stone-600 dark:text-stone-400 hover:text-[#9A3412] cursor-pointer"
            >
              {isSaved ? (
                <BookmarkCheck className="w-4 h-4 text-[#9A3412] dark:text-orange-400" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="p-2 text-stone-600 dark:text-stone-400 hover:text-[#1C1917] dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Cover Image */}
        <div className="aspect-[21/9] bg-stone-200 dark:bg-stone-800 overflow-hidden relative">
          <img
            src={story.imageUrl || getSafeImageForCategory(story.category)}
            alt={story.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = getSafeImageForCategory(story.category);
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
          <div className="absolute bottom-3 left-5 sm:left-8 right-5 flex items-center justify-between text-xs text-stone-100">
            <span>সূত্র: {story.sources.slice(0, 4).map((s) => s.name).join(' · ')}</span>
            <span className="font-medium">{ver.short}</span>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-8 py-6 space-y-6">
          <h2
            id="story-modal-title"
            className="font-editorial text-2xl sm:text-3xl font-bold leading-tight text-[#1C1917] dark:text-[#F2EFE9]"
          >
            {story.title}
          </h2>

          {/* Fact-check panel */}
          <section className={`p-4 border space-y-2 ${fcMeta.bgClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${fcMeta.colorClass}`}>
                {localFactCheck.status === 'misleading' ? (
                  <ShieldAlert className="w-4 h-4" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {fcMeta.label}
              </div>
              <button
                type="button"
                disabled={checkingFact}
                onClick={handleRunFactCheck}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold border border-current bg-white/70 dark:bg-black/20 hover:bg-white dark:hover:bg-black/40 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${checkingFact ? 'animate-spin' : ''}`} />
                {checkingFact ? 'যাচাই হচ্ছে...' : 'লাইভ ফ্যাক্ট-চেক করুন'}
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#1C1917] dark:text-[#F2EFE9] leading-relaxed">
              {localFactCheck.note}
            </p>
            {factError && <p className="text-xs text-red-700 dark:text-red-400">{factError}</p>}
            {localFactCheck.citations && localFactCheck.citations.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px]">
                <span className="text-stone-600 dark:text-stone-400 font-semibold">যাচাই সূত্র:</span>
                {localFactCheck.citations.map((c, i) => (
                  <a
                    key={i}
                    href={sanitizeExternalUrl(c.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 underline text-[#9A3412] dark:text-orange-400"
                  >
                    {c.title.slice(0, 32)}
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                ))}
              </div>
            )}
          </section>

          {/* Navigation Tabs */}
          <div className="border-b border-[#E7E2D8] dark:border-[#2E2C28] flex items-center gap-5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('article')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'article'
                  ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
                  : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
              }`}
            >
              সম্পূর্ণ খবর
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'compare'
                  ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
                  : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
              }`}
            >
              সোর্স লিংক ও তুলনা ({toBengaliNumber(story.sources.length)})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('videos')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                activeTab === 'videos'
                  ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
                  : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              ভিডিও ({toBengaliNumber(videos.length)})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('share')}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'share'
                  ? 'border-[#9A3412] text-[#9A3412] dark:border-orange-400 dark:text-orange-400'
                  : 'border-transparent text-stone-500 hover:text-[#1C1917] dark:hover:text-white'
              }`}
            >
              শেয়ার কার্ড
            </button>
          </div>

          {activeTab === 'article' && (
            <div className="space-y-6">
              {/* 3-line summary */}
              <div className="p-4 sm:p-5 bg-white dark:bg-[#1E1D1A] border border-[#E7E2D8] dark:border-[#2E2C28] space-y-2.5">
                <h3 className="text-xs font-semibold text-[#9A3412] dark:text-orange-400">
                  ৩ লাইনে মূল কথা
                </h3>
                <ul className="space-y-2 text-sm text-[#1C1917] dark:text-[#F2EFE9] leading-relaxed">
                  {story.summaryLines.slice(0, 3).map((line, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="font-mono text-xs pt-0.5 text-[#9A3412] dark:text-orange-400 tabular-nums">
                        0{i + 1}
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Synthesized full report inside আয়না */}
              <article className="space-y-4 max-w-prose text-[16px] leading-[1.85] text-[#1C1917] dark:text-[#EDEAE2]">
                {reportParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </article>

              {/* Why it matters */}
              <div className="p-4 bg-[#F2EDE3] dark:bg-[#22201C] border border-[#E7E2D8] dark:border-[#32302B] space-y-1">
                <h3 className="text-xs font-semibold text-[#9A3412] dark:text-orange-400">
                  কেন গুরুত্বপূর্ণ
                </h3>
                <p className="text-sm leading-relaxed text-[#1C1917] dark:text-[#F2EFE9]">
                  {story.whyItMatters}
                </p>
              </div>

              {/* Quick source chips row */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                  মূল সংবাদমাধ্যমে সরাসরি পড়ুন
                </h3>
                <div className="flex flex-wrap gap-2">
                  {story.sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={sanitizeExternalUrl(src.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1E1D1A] hover:border-[#9A3412] hover:text-[#9A3412] transition-colors"
                    >
                      {src.name}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'compare' && (
            <section className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E2D8] dark:border-[#2E2C28] text-xs text-stone-500 dark:text-stone-400">
                    <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">সংবাদমাধ্যম</th>
                    <th className="py-2.5 pr-4 font-semibold">ওই মাধ্যমের শিরোনাম</th>
                    <th className="py-2.5 font-semibold text-right whitespace-nowrap">লিংক</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28] text-sm">
                  {story.sources.map((src, idx) => (
                    <tr key={idx}>
                      <td className="py-3.5 pr-4 align-top font-semibold text-[#1C1917] dark:text-[#F2EFE9] whitespace-nowrap">
                        {src.name}
                      </td>
                      <td className="py-3.5 pr-4 align-top text-stone-700 dark:text-stone-300 leading-snug">
                        {src.headline}
                      </td>
                      <td className="py-3.5 align-top text-right whitespace-nowrap">
                        <a
                          href={sanitizeExternalUrl(src.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline"
                        >
                          মূল খবর পড়ুন
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {activeTab === 'videos' && (
            <section className="space-y-4">
              {videos.length === 0 ? (
                <div className="p-6 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1E1D1A] text-sm text-stone-600 dark:text-stone-400 space-y-2">
                  <p>এই খবরের জন্য এখনো কোনো যাচাইকৃত YouTube বা Facebook ভিডিও লিংক পাওয়া যায়নি।</p>
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(story.title)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline"
                  >
                    YouTube-এ এই খবরের ভিডিও খুঁজুন
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <div className="space-y-5">
                  {videos.map((vid, idx) => {
                    const embedUrl = vid.platform === 'youtube' ? extractYouTubeEmbedUrl(vid.url) : null;
                    return (
                      <div
                        key={idx}
                        className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1E1D1A] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-red-700 dark:text-red-400 uppercase">
                              {vid.platform === 'youtube'
                                ? 'YouTube ভিডিও'
                                : vid.platform === 'facebook'
                                  ? 'Facebook ভিডিও'
                                  : 'ভিডিও প্রতিবেদন'}
                            </p>
                            <h4 className="font-semibold text-sm text-[#1C1917] dark:text-[#F2EFE9] truncate">
                              {vid.title}
                            </h4>
                          </div>
                          <a
                            href={sanitizeExternalUrl(vid.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] whitespace-nowrap shrink-0"
                          >
                            ভিডিও খুলুন
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        {embedUrl && (
                          <div className="aspect-video bg-black overflow-hidden">
                            <iframe
                              src={embedUrl}
                              title={vid.title}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'share' && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
              <div className="aspect-square border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#111110] flex items-center justify-center overflow-hidden">
                {generatingCard ? (
                  <p className="text-xs text-stone-500">শেয়ার কার্ড তৈরি হচ্ছে...</p>
                ) : shareCardUrl ? (
                  <img src={shareCardUrl} alt="আয়না শেয়ার কার্ড" className="w-full h-full object-contain" />
                ) : (
                  <p className="text-xs text-stone-500">কার্ড পাওয়া যায়নি</p>
                )}
              </div>
              <div className="space-y-4">
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  ফেসবুক, হোয়াটসঅ্যাপ বা টেলিগ্রামে শেয়ার করার জন্য ছবিসহ সারাংশ কার্ডটি প্রস্তুত।
                </p>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    disabled={!shareCardUrl}
                    onClick={() => downloadDataUrl(shareCardUrl, `ayna-${story.id}.png`)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    ইমেজ কার্ড ডাউনলোড (PNG)
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#D6CEBE] dark:border-[#2E2C28] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'সারাংশ কপি হয়েছে' : 'টেক্সট সারাংশ কপি'}
                  </button>
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <a
                      href={`https://wa.me/?text=${shareTextEncoded}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-center py-2 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] hover:border-[#9A3412]"
                    >
                      WhatsApp
                    </a>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${firstSourceUrlEncoded}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-center py-2 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] hover:border-[#9A3412]"
                    >
                      Facebook
                    </a>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Reactions */}
          <section className="pt-5 border-t border-[#E7E2D8] dark:border-[#2E2C28] space-y-3">
            <h3 className="text-xs font-semibold text-stone-500 dark:text-stone-400">
              পাঠকের প্রতিক্রিয়া
            </h3>
            <div className="flex flex-wrap gap-2">
              {REACTION_META.map((r) => {
                const count = story.reactions?.[r.key] ?? 0;
                const selected = userReaction === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => onReact(story, r.key)}
                    disabled={Boolean(userReaction && !selected)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      selected
                        ? 'border-[#9A3412] bg-[#9A3412]/10 text-[#9A3412] dark:border-orange-400 dark:text-orange-300'
                        : 'border-[#E7E2D8] dark:border-[#2E2C28] hover:border-[#9A3412]'
                    }`}
                  >
                    <span aria-hidden="true">{r.emoji}</span>
                    <span>{r.label}</span>
                    <span className="font-mono tabular-nums text-stone-500 dark:text-stone-400">
                      {toBengaliNumber(count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Live Poll */}
          <section className="pt-5 border-t border-[#E7E2D8] dark:border-[#2E2C28] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                আপনার মত কী? — {story.pollQuestion}
              </h3>
              <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                মোট ভোট: {toBengaliNumber(pollTotal)}
              </span>
            </div>

            <div className="space-y-2.5">
              {(['opt0', 'opt1', 'opt2'] as PollOptionKey[]).map((key, idx) => {
                const label = story.pollOptions?.[idx] || `অপশন ${idx + 1}`;
                const count = story.pollCounts?.[key] ?? 0;
                const pct = pollTotal > 0 ? Math.round((count / pollTotal) * 100) : 0;
                const voted = userPollChoice === key;

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={Boolean(userPollChoice)}
                    onClick={() => onVotePoll(story, key)}
                    className={`w-full relative overflow-hidden border text-left px-4 py-3 text-sm transition-colors cursor-pointer disabled:cursor-default ${
                      voted
                        ? 'border-[#9A3412] dark:border-orange-400'
                        : 'border-[#E7E2D8] dark:border-[#2E2C28] hover:border-[#9A3412]'
                    }`}
                  >
                    {userPollChoice && (
                      <span
                        className="absolute inset-y-0 left-0 bg-[#9A3412]/12 dark:bg-orange-400/15 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                        aria-hidden="true"
                      />
                    )}
                    <div className="relative flex items-center justify-between gap-3">
                      <span className="font-medium text-[#1C1917] dark:text-[#F2EFE9]">
                        {label} {voted ? '(আপনার ভোট)' : ''}
                      </span>
                      {userPollChoice && (
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#9A3412] dark:text-orange-400">
                          {toBengaliNumber(pct)}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
