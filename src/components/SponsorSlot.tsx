import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import { sanitizeExternalUrl } from '../lib/constants';
import type { SponsorBanner } from '../types/news';

interface SponsorSlotProps {
  banner: SponsorBanner;
  variant: 'header' | 'in-feed' | 'sidebar';
  onView: (bannerId: string) => void;
  onClick: (bannerId: string) => void;
}

export function SponsorSlot({ banner, variant, onView, onClick }: SponsorSlotProps) {
  const viewedRef = useRef<string | null>(null);

  useEffect(() => {
    if (viewedRef.current !== banner.id) {
      viewedRef.current = banner.id;
      onView(banner.id);
    }
  }, [banner.id, onView]);

  const href = sanitizeExternalUrl(banner.targetUrl);

  if (variant === 'header') {
    return (
      <div className="border-b border-[#E7E2D8] dark:border-[#2E2C28] bg-[#F4F0E8] dark:bg-[#171614]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-3">
            <span className="text-[11px] font-medium tracking-wider text-[#9A3412] dark:text-orange-400 shrink-0">
              স্পনসরড · {banner.sponsorName}
            </span>
            <span className="hidden sm:inline text-stone-300 dark:text-stone-700">|</span>
            <p className="text-sm font-medium text-[#1C1917] dark:text-[#F2EFE9] truncate">
              {banner.title}
            </p>
          </div>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onClick(banner.id)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] dark:text-orange-400 hover:underline whitespace-nowrap shrink-0"
          >
            {banner.ctaLabel || 'বিস্তারিত'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (variant === 'sidebar') {
    return (
      <aside className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] overflow-hidden">
        <div className="px-4 pt-3 pb-2 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
          <span>স্পনসরড</span>
          <span>{banner.sponsorName}</span>
        </div>
        {banner.imageUrl && (
          <div className="aspect-[16/10] bg-stone-100 dark:bg-stone-800 overflow-hidden">
            <img
              src={banner.imageUrl}
              alt={banner.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
        )}
        <div className="p-4 space-y-2.5">
          <h4 className="font-editorial text-lg font-bold leading-snug text-[#1C1917] dark:text-[#F2EFE9]">
            {banner.title}
          </h4>
          {banner.description && (
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              {banner.description}
            </p>
          )}
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onClick(banner.id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFE9] dark:text-[#111110] hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            {banner.ctaLabel || 'বিস্তারিত দেখুন'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </aside>
    );
  }

  return (
    <div className="border border-[#D6CEBE] dark:border-[#2E2C28] bg-[#F5F1E9] dark:bg-[#191816] grid grid-cols-1 sm:grid-cols-[200px_1fr] overflow-hidden">
      {banner.imageUrl && (
        <div className="aspect-[16/10] sm:aspect-auto sm:h-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
          <img
            src={banner.imageUrl}
            alt={banner.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        </div>
      )}
      <div className="p-5 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-xs text-[#9A3412] dark:text-orange-400 font-medium">
            স্পনসরড · {banner.sponsorName}
          </p>
          <h4 className="font-editorial text-xl font-bold text-[#1C1917] dark:text-[#F2EFE9] leading-snug">
            {banner.title}
          </h4>
          {banner.description && (
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {banner.description}
            </p>
          )}
        </div>
        <div>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onClick(banner.id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
          >
            {banner.ctaLabel || 'বিস্তারিত দেখুন'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
