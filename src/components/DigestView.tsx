import { useState } from 'react';
import { Check, Copy, ArrowUpRight } from 'lucide-react';
import { BRAND_LOGO_URL, BRAND_NAME, CATEGORY_LABELS, formatTodayBangla, toBengaliNumber } from '../lib/constants';
import type { NewsStory } from '../types/news';

interface DigestViewProps {
  stories: NewsStory[];
  onOpenStory: (story: NewsStory) => void;
}

export function DigestView({ stories, onOpenStory }: DigestViewProps) {
  const [copied, setCopied] = useState(false);
  const digestStories = stories.filter((s) => s.isDigest).slice(0, 5);
  const topFive = digestStories.length >= 3 ? digestStories : stories.slice(0, 5);

  const handleCopyDigest = async () => {
    const lines = [
      `সকালের ডাইজেস্ট — আয়না (${formatTodayBangla()})`,
      '',
      ...topFive.map(
        (s, i) =>
          `${toBengaliNumber(i + 1)}. ${s.title}\n   • ${s.summaryLines[0]}\n   • কেন গুরুত্বপূর্ণ: ${s.whyItMatters}\n   • সোর্স (${toBengaliNumber(s.sourceCount)}টি): ${s.sources[0]?.url || ''}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="border-b border-[#D6CEBE] dark:border-[#2E2C28] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center dark:bg-[#FBF9F5] dark:px-2.5 dark:py-0.5 dark:rounded-[2px]">
            <img
              src={BRAND_LOGO_URL}
              alt={BRAND_NAME}
              className="h-10 w-auto object-contain block"
            />
          </div>
          <p className="text-xs font-medium text-[#9A3412] dark:text-orange-400">
            দৈনিক সংক্ষিপ্ত ব্রিফিং · {formatTodayBangla()}
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
            সকালের ৫টি সেরা খবর
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            মাত্র ২ মিনিটে সারাদিনের সবচেয়ে গুরুত্বপূর্ণ ঘটনাগুলোর সারাংশ।
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyDigest}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold border border-[#1C1917] dark:border-[#F2EFE9] hover:bg-[#1C1917] hover:text-white dark:hover:bg-[#F2EFE9] dark:hover:text-[#111110] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'ডাইজেস্ট কপি হয়েছে' : 'Telegram / WhatsApp কপি'}
        </button>
      </div>

      <div className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28]">
        {topFive.map((story, idx) => (
          <article key={story.id} className="py-6 grid grid-cols-[42px_1fr] gap-4 items-start">
            <span className="font-editorial text-3xl font-bold text-[#9A3412] dark:text-orange-400 tabular-nums leading-none pt-1">
              {toBengaliNumber(idx + 1)}
            </span>
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  {CATEGORY_LABELS[story.category]}
                </span>
                <span>·</span>
                <span className="tabular-nums">{toBengaliNumber(story.sourceCount)}টি সোর্স</span>
              </div>
              <h3
                onClick={() => onOpenStory(story)}
                className="font-editorial text-2xl font-bold text-[#1C1917] dark:text-[#F2EFE9] hover:text-[#9A3412] dark:hover:text-orange-400 transition-colors cursor-pointer leading-snug"
              >
                {story.title}
              </h3>
              <ul className="space-y-1.5 text-[15px] text-stone-700 dark:text-stone-300 leading-relaxed">
                {story.summaryLines.slice(0, 3).map((line, i) => (
                  <li key={i}>• {line}</li>
                ))}
              </ul>
              <p className="text-sm text-stone-600 dark:text-stone-400 pt-1">
                <strong className="font-semibold text-[#1C1917] dark:text-[#F2EFE9]">
                  কেন গুরুত্বপূর্ণ:
                </strong>{' '}
                {story.whyItMatters}
              </p>
              <button
                type="button"
                onClick={() => onOpenStory(story)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline cursor-pointer pt-1"
              >
                সব সোর্স তুলনা করুন
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
