import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { CATEGORY_LABELS, formatRelativeBangla, toBengaliNumber } from '../lib/constants';
import type { NewsStory } from '../types/news';

interface TimelineViewProps {
  stories: NewsStory[];
  onOpenStory: (story: NewsStory) => void;
}

export function TimelineView({ stories, onOpenStory }: TimelineViewProps) {
  const grouped = new Map<string, NewsStory[]>();

  stories.forEach((story) => {
    const key = story.timelineGroup?.trim() || `${CATEGORY_LABELS[story.category]} — সাম্প্রতিক আপডেট`;
    const list = grouped.get(key) ?? [];
    list.push(story);
    grouped.set(key, list);
  });

  const groups = Array.from(grouped.entries()).sort((a, b) => b[1].length - a[1].length);

  if (groups.length === 0) {
    return (
      <div className="py-16 text-center text-stone-500 dark:text-stone-400">
        এখনো কোনো চলমান ঘটনার টাইমলাইন তৈরি হয়নি।
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="border-b border-[#E7E2D8] dark:border-[#2E2C28] pb-4 space-y-1.5">
        <h2 className="font-editorial text-3xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
          চলমান ঘটনার টাইমলাইন
        </h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          বড় ঘটনাগুলোর সব সর্বশেষ আপডেট এক লাইনে সাজিয়ে রাখা হয়েছে, যাতে ৫টি আলাদা খবর খুঁজতে না হয়।
        </p>
      </div>

      <div className="space-y-10">
        {groups.map(([groupTitle, items]) => (
          <section key={groupTitle} className="space-y-4">
            <div className="flex items-baseline justify-between gap-4 border-b border-[#D6CEBE] dark:border-[#2E2C28] pb-2">
              <h3 className="font-editorial text-2xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
                {groupTitle}
              </h3>
              <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                {toBengaliNumber(items.length)}টি আপডেট
              </span>
            </div>

            <div className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28]">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="py-4 grid grid-cols-1 sm:grid-cols-[150px_1fr_auto] gap-3 sm:gap-6 items-start"
                >
                  <div className="text-xs font-mono text-[#9A3412] dark:text-orange-400 tabular-nums pt-0.5">
                    <div>{item.timelineLabel || formatRelativeBangla(item.publishedAt)}</div>
                    <div className="text-stone-500 dark:text-stone-500 font-sans mt-0.5">
                      আপডেট {toBengaliNumber(idx + 1)}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenStory(item)}
                      className="text-left font-editorial text-lg font-bold text-[#1C1917] dark:text-[#F2EFE9] hover:text-[#9A3412] dark:hover:text-orange-400 transition-colors cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                      {item.summaryLines[0]}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1">
                        {item.verificationStatus === 'verified_multi' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {toBengaliNumber(item.sourceCount)}টি সোর্স
                      </span>
                      <span>·</span>
                      <span>{item.sources.slice(0, 2).map((s) => s.name).join(', ')}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenStory(item)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline whitespace-nowrap cursor-pointer pt-1"
                  >
                    তুলনা
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
