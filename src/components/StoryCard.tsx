import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Newspaper,
  Pin,
  Play,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  FACT_CHECK_LABELS,
  formatRelativeBangla,
  getSafeImageForCategory,
  REACTION_META,
  toBengaliNumber,
} from '../lib/constants';
import type { NewsStory, PollOptionKey, ReactionKey } from '../types/news';

interface StoryCardProps {
  story: NewsStory;
  variant: 'lead' | 'featured' | 'compact';
  isSaved: boolean;
  userReaction?: string;
  userPollChoice?: string;
  onOpen: (story: NewsStory) => void;
  onToggleSave: (storyId: string) => void;
  onQuickShare: (story: NewsStory) => void;
  onReact: (story: NewsStory, key: ReactionKey) => Promise<void>;
  onVotePoll: (story: NewsStory, optionKey: PollOptionKey) => Promise<void>;
}

export function StoryCard({
  story,
  variant,
  isSaved,
  userReaction,
  userPollChoice,
  onOpen,
  onToggleSave,
  onQuickShare,
  onReact,
  onVotePoll,
}: StoryCardProps) {
  const imgSrc = story.imageUrl || getSafeImageForCategory(story.category);
  const fcStatus = story.factCheck?.status || (story.sourceCount >= 3 ? 'verified' : story.sourceCount === 2 ? 'developing' : 'unverified');
  const fc = FACT_CHECK_LABELS[fcStatus];
  const hasVideos = Boolean(story.videoLinks && story.videoLinks.length > 0);
  const pollTotal =
    (story.pollCounts?.opt0 ?? 0) +
    (story.pollCounts?.opt1 ?? 0) +
    (story.pollCounts?.opt2 ?? 0);

  const metaLine = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
      <span className="font-semibold text-[#9A3412] dark:text-orange-400">
        {CATEGORY_LABELS[story.category]}
      </span>
      <span aria-hidden="true">·</span>
      <span className="tabular-nums">{toBengaliNumber(story.sourceCount)}টি সোর্স</span>
      <span aria-hidden="true">·</span>
      <span className={`inline-flex items-center gap-1 font-medium ${fc.colorClass}`}>
        {fcStatus === 'verified' || fcStatus === 'mostly_true' ? (
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        ) : fcStatus === 'misleading' ? (
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Clock className="w-3.5 h-3.5 shrink-0" />
        )}
        {fc.short}
      </span>
      {hasVideos && (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400">
            <Play className="w-3 h-3 fill-current" />
            ভিডিও
          </span>
        </>
      )}
      {story.isPinned && (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#1C1917] dark:text-[#F2EFE9]">
            <Pin className="w-3 h-3" />
            শীর্ষে
          </span>
        </>
      )}
      <span aria-hidden="true">·</span>
      <span className="inline-flex items-center gap-1.5">
        {Date.now() - Date.parse(story.publishedAt || '') < 2 * 60 * 60 * 1000 &&
          !Number.isNaN(Date.parse(story.publishedAt || '')) && (
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">নতুন</span>
          )}
        <span>{formatRelativeBangla(story.publishedAt)}</span>
      </span>
    </div>
  );

  const inlineReactions = (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="রিঅ্যাকশন">
      {REACTION_META.map((r) => {
        const count = story.reactions?.[r.key] ?? 0;
        const selected = userReaction === r.key;
        return (
          <button
            key={r.key}
            type="button"
            title={r.label}
            onClick={(e) => {
              e.stopPropagation();
              onReact(story, r.key);
            }}
            disabled={Boolean(userReaction && !selected)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
              selected
                ? 'border-[#9A3412] bg-[#9A3412]/10 text-[#9A3412] dark:border-orange-400 dark:text-orange-300 font-semibold'
                : 'border-[#E7E2D8] dark:border-[#2E2C28] text-stone-700 dark:text-stone-300 hover:border-[#9A3412]'
            }`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="font-mono tabular-nums text-[11px]">{toBengaliNumber(count)}</span>
          </button>
        );
      })}
    </div>
  );

  const inlinePoll = (
    <div className="pt-3 border-t border-[#E7E2D8] dark:border-[#2E2C28] space-y-2">
      <div className="flex items-start justify-between gap-2 text-xs">
        <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9] leading-snug">
          পোল: {story.pollQuestion}
        </p>
        <span className="text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
          {toBengaliNumber(pollTotal)} ভোট
        </span>
      </div>
      <div className={`grid gap-1.5 ${variant === 'compact' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'}`}>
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
              onClick={(e) => {
                e.stopPropagation();
                onVotePoll(story, key);
              }}
              className={`relative overflow-hidden border px-2.5 py-1.5 text-xs text-left transition-colors cursor-pointer disabled:cursor-default ${
                voted
                  ? 'border-[#9A3412] dark:border-orange-400 font-semibold'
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
              <span className="relative flex items-center justify-between gap-2">
                <span className="truncate text-[#1C1917] dark:text-[#F2EFE9]">{label}</span>
                {userPollChoice && (
                  <span className="font-mono text-[11px] tabular-nums text-[#9A3412] dark:text-orange-400 shrink-0">
                    {toBengaliNumber(pct)}%
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (variant === 'lead') {
    return (
      <article className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <button
            type="button"
            onClick={() => onOpen(story)}
            className="lg:col-span-7 group block text-left relative aspect-[16/10] lg:aspect-auto lg:min-h-[360px] bg-stone-200 dark:bg-stone-800 overflow-hidden cursor-pointer"
          >
            <img
              src={imgSrc}
              alt={story.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = getSafeImageForCategory(story.category);
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 text-xs text-stone-100">
              <span className="font-semibold">
                {story.isBreaking ? 'ব্রেকিং নিউজ · ' : ''}
                {story.sources.slice(0, 3).map((s) => s.name).join(' / ')}
              </span>
              {story.verificationStatus === 'verified_multi' && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  একাধিক সোর্সে নিশ্চিত
                </span>
              )}
            </div>
          </button>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              {metaLine}
              <h2
                onClick={() => onOpen(story)}
                className="font-editorial text-2xl sm:text-3xl font-bold leading-[1.24] text-[#1C1917] dark:text-[#F2EFE9] hover:text-[#9A3412] dark:hover:text-orange-400 transition-colors cursor-pointer"
              >
                {story.title}
              </h2>
              <ul className="space-y-1.5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                {story.summaryLines.slice(0, 3).map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-[#9A3412] dark:text-orange-400 font-semibold shrink-0 tabular-nums">
                      {toBengaliNumber(i + 1)}.
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              {inlinePoll}
            </div>

            <div className="space-y-3 pt-2 border-t border-[#E7E2D8] dark:border-[#2E2C28]">
              {inlineReactions}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpen(story)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] hover:bg-[#9A3412] dark:hover:bg-orange-400 dark:hover:text-[#111110] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Newspaper className="w-3.5 h-3.5" />
                  বিস্তারিত পড়ুন ও সোর্স দেখুন
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleSave(story.id)}
                    aria-label="খবর সংরক্ষণ"
                    className="p-2 text-stone-600 dark:text-stone-400 hover:text-[#9A3412] cursor-pointer"
                  >
                    {isSaved ? <BookmarkCheck className="w-4 h-4 text-[#9A3412] dark:text-orange-400" /> : <Bookmark className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickShare(story)}
                    aria-label="শেয়ার কার্ড"
                    className="p-2 text-stone-600 dark:text-stone-400 hover:text-[#9A3412] cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (variant === 'featured') {
    return (
      <article className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] flex flex-col justify-between">
        <div>
          <button
            type="button"
            onClick={() => onOpen(story)}
            className="block w-full relative aspect-[16/10] bg-stone-200 dark:bg-stone-800 overflow-hidden cursor-pointer"
          >
            <img
              src={imgSrc}
              alt={story.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = getSafeImageForCategory(story.category);
              }}
            />
            {story.isBreaking && (
              <span className="absolute top-3 left-3 bg-[#9A3412] text-white px-2.5 py-0.5 text-[11px] font-semibold">
                ব্রেকিং
              </span>
            )}
          </button>
          <div className="p-5 space-y-3">
            {metaLine}
            <h3
              onClick={() => onOpen(story)}
              className="font-editorial text-xl font-bold leading-snug text-[#1C1917] dark:text-[#F2EFE9] hover:text-[#9A3412] dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              {story.title}
            </h3>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-2">
              {story.summaryLines[0]}
            </p>
            {inlinePoll}
          </div>
        </div>
        <div className="px-5 py-3.5 border-t border-[#E7E2D8] dark:border-[#2E2C28] space-y-3">
          {inlineReactions}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpen(story)}
              className="text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              পুরো খবর, ভিডিও ও {toBengaliNumber(story.sourceCount)} সোর্স →
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleSave(story.id)}
                aria-label="খবর সংরক্ষণ"
                className="p-1.5 text-stone-500 hover:text-[#9A3412] cursor-pointer"
              >
                {isSaved ? <BookmarkCheck className="w-4 h-4 text-[#9A3412] dark:text-orange-400" /> : <Bookmark className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => onQuickShare(story)}
                aria-label="শেয়ার কার্ড"
                className="p-1.5 text-stone-500 hover:text-[#9A3412] cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4 items-start">
        <div className="space-y-2 min-w-0">
          {metaLine}
          <h3
            onClick={() => onOpen(story)}
            className="font-editorial text-xl font-bold leading-snug text-[#1C1917] dark:text-[#F2EFE9] hover:text-[#9A3412] dark:hover:text-orange-400 transition-colors cursor-pointer"
          >
            {story.title}
          </h3>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-2">
            {story.summaryLines[0]}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
            সূত্র: {story.sources.slice(0, 4).map((s) => s.name).join(' · ')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpen(story)}
          className="block w-full aspect-[16/10] sm:aspect-[4/3] bg-stone-200 dark:bg-stone-800 overflow-hidden cursor-pointer shrink-0"
        >
          <img
            src={imgSrc}
            alt={story.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = getSafeImageForCategory(story.category);
            }}
          />
        </button>
      </div>

      {inlinePoll}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {inlineReactions}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpen(story)}
            className="text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            পুরো খবর পড়ুন →
          </button>
          <button
            type="button"
            onClick={() => onToggleSave(story.id)}
            aria-label="সংরক্ষণ"
            className="p-1.5 text-stone-500 hover:text-[#9A3412] cursor-pointer"
          >
            {isSaved ? <BookmarkCheck className="w-4 h-4 text-[#9A3412] dark:text-orange-400" /> : <Bookmark className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onQuickShare(story)}
            aria-label="শেয়ার"
            className="p-1.5 text-stone-500 hover:text-[#9A3412] cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
