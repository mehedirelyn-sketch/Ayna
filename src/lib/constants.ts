import type { NewsCategory, NewsSourceConfig, ReactionKey, VerificationStatus } from '../types/news';

export const BRAND_NAME = 'আয়না';
export const BRAND_LOGO_URL = '/assets/aistudio/ayna_1_16849825.png';
export const ADMIN_EMAIL = 'mehedi.relyn@gmail.com';

export const EDITORIAL_IMAGES = {
  heroDhaka: '/src/assets/images/hero_dhaka_editorial_1797827890813.jpg',
  politicsParliament: '/src/assets/images/news_politics_parliament_1797831434315.jpg',
  economyPort: '/src/assets/images/news_economy_port_1797827891040.jpg',
  techInnovation: '/src/assets/images/news_tech_innovation_1797827891736.jpg',
  internationalGlobal: '/src/assets/images/news_international_global_1797831437358.jpg',
  sportsCricket: '/src/assets/images/news_sports_cricket_1797831437155.jpg',
  entertainmentCinema: '/src/assets/images/news_entertainment_cinema_1797831437313.jpg',
  sponsorShowcase: '/src/assets/images/sponsor_editorial_banner_1797827892183.jpg',
} as const;

export const CATEGORIES: Array<{ id: NewsCategory; label: string; shortLabel: string }> = [
  { id: 'national', label: 'জাতীয়', shortLabel: 'জাতীয়' },
  { id: 'politics', label: 'রাজনীতি', shortLabel: 'রাজনীতি' },
  { id: 'economy', label: 'অর্থনীতি ও ব্যবসা', shortLabel: 'অর্থনীতি' },
  { id: 'tech', label: 'প্রযুক্তি', shortLabel: 'প্রযুক্তি' },
  { id: 'international', label: 'আন্তর্জাতিক', shortLabel: 'আন্তর্জাতিক' },
  { id: 'sports', label: 'খেলাধুলা', shortLabel: 'খেলা' },
  { id: 'entertainment', label: 'বিনোদন ও সংস্কৃতি', shortLabel: 'বিনোদন' },
];

export const CATEGORY_LABELS: Record<NewsCategory, string> = {
  national: 'জাতীয়',
  politics: 'রাজনীতি',
  economy: 'অর্থনীতি ও ব্যবসা',
  tech: 'প্রযুক্তি',
  international: 'আন্তর্জাতিক',
  sports: 'খেলাধুলা',
  entertainment: 'বিনোদন ও সংস্কৃতি',
};

export const VERIFICATION_LABELS: Record<
  VerificationStatus,
  { label: string; short: string; description: string; colorClass: string }
> = {
  verified_multi: {
    label: 'একাধিক সোর্সে নিশ্চিত',
    short: 'নিশ্চিত',
    description: '৩ বা ততোধিক নির্ভরযোগ্য সংবাদমাধ্যমে একই তথ্য প্রকাশিত হয়েছে।',
    colorClass: 'text-emerald-800 dark:text-emerald-300',
  },
  developing: {
    label: 'চলমান ঘটনা',
    short: 'যাচাই চলছে',
    description: 'একাধিক সোর্সে প্রাথমিক তথ্য এসেছে; আপডেট যুক্ত হচ্ছে।',
    colorClass: 'text-amber-800 dark:text-amber-300',
  },
  single_source: {
    label: 'একক সোর্স · অনিশ্চিত',
    short: 'অনিশ্চিত',
    description: 'এখনো মাত্র একটি সংবাদমাধ্যমে প্রকাশিত; অন্য সোর্সে নিশ্চিত হওয়া বাকি।',
    colorClass: 'text-stone-600 dark:text-stone-400',
  },
};

export const FACT_CHECK_LABELS: Record<
  import('../types/news').FactCheckStatus,
  { label: string; short: string; colorClass: string; bgClass: string }
> = {
  verified: {
    label: 'ফ্যাক্ট-চেক: সত্য ও নিশ্চিত',
    short: 'সত্য নিশ্চিত',
    colorClass: 'text-emerald-800 dark:text-emerald-300',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900',
  },
  mostly_true: {
    label: 'ফ্যাক্ট-চেক: অধিকাংশ সত্য',
    short: 'অধিকাংশ সত্য',
    colorClass: 'text-teal-800 dark:text-teal-300',
    bgClass: 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900',
  },
  developing: {
    label: 'ফ্যাক্ট-চেক: যাচাই চলছে',
    short: 'যাচাই চলছে',
    colorClass: 'text-amber-800 dark:text-amber-300',
    bgClass: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900',
  },
  misleading: {
    label: 'ফ্যাক্ট-চেক: বিভ্রান্তিকর / সতর্কতা',
    short: 'সতর্কতা',
    colorClass: 'text-red-800 dark:text-red-300',
    bgClass: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900',
  },
  unverified: {
    label: 'ফ্যাক্ট-চেক: এখনো অনিশ্চিত',
    short: 'অনিশ্চিত',
    colorClass: 'text-stone-700 dark:text-stone-300',
    bgClass: 'bg-stone-100 dark:bg-stone-900 border-stone-200 dark:border-stone-800',
  },
};

export function extractYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      if (/^[a-zA-Z0-9_-]{8,15}$/.test(id)) {
        return `https://www.youtube.com/embed/${id}`;
      }
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{8,15}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
      const match = parsed.pathname.match(/\/(shorts|embed|live)\/([a-zA-Z0-9_-]{8,15})/);
      if (match?.[2]) {
        return `https://www.youtube.com/embed/${match[2]}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function detectVideoPlatform(url: string): 'youtube' | 'facebook' | 'other' {
  const lower = (url || '').toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('facebook.com') || lower.includes('fb.watch')) return 'facebook';
  return 'other';
}

export const REACTION_META: Array<{ key: ReactionKey; emoji: string; label: string }> = [
  { key: 'like', emoji: '👍', label: 'তথ্যপূর্ণ' },
  { key: 'love', emoji: '❤️', label: 'দারুণ' },
  { key: 'shock', emoji: '😮', label: 'অবাক' },
  { key: 'sad', emoji: '😢', label: 'দুঃখজনক' },
  { key: 'angry', emoji: '😠', label: 'উদ্বেগজনক' },
];

export const DEFAULT_RSS_SOURCES: Array<Omit<NewsSourceConfig, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'src_gnews_bd_breaking',
    name: 'বাংলাদেশ ব্রেকিং (মাল্টি-সোর্স)',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%AC%E0%A7%8D%E0%A6%B0%E0%A7%87%E0%A6%95%E0%A6%BF%E0%A6%82+%E0%A6%A8%E0%A6%BF%E0%A6%89%E0%A6%9C&hl=bn&gl=BD&ceid=BD:bn',
    category: 'national',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_top',
    name: 'সেরা বাংলা সংবাদ (মাল্টি-সোর্স)',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss?hl=bn&gl=BD&ceid=BD:bn',
    category: 'national',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_politics',
    name: 'রাজনীতি (বাংলাদেশ)',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%B0%E0%A6%BE%E0%A6%9C%E0%A6%A8%E0%A7%80%E0%A6%A4%E0%A6%BF+%E0%A6%B8%E0%A6%82%E0%A6%B8%E0%A6%A6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'politics',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_economy',
    name: 'অর্থনীতি ও ব্যবসা (বাংলাদেশ)',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%85%E0%A6%B0%E0%A7%8D%E0%A6%A5%E0%A6%A8%E0%A7%80%E0%A6%A4%E0%A6%BF+%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%AC%E0%A6%B8%E0%A6%BE&hl=bn&gl=BD&ceid=BD:bn',
    category: 'economy',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_tech',
    name: 'প্রযুক্তি ও বিজ্ঞান',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%E0%A6%BF+%E0%A6%AC%E0%A6%BF%E0%A6%9C%E0%A7%8D%E0%A6%9E%E0%A6%BE%E0%A6%A8+AI+%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'tech',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_sports',
    name: 'খেলাধুলা (বাংলাদেশ)',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%95%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%95%E0%A7%87%E0%A6%9F+%E0%A6%AB%E0%A7%81%E0%A6%9F%E0%A6%AC%E0%A6%B2&hl=bn&gl=BD&ceid=BD:bn',
    category: 'sports',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_ent',
    name: 'বিনোদন ও সংস্কৃতি',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%AC%E0%A6%BF%E0%A6%A8%E0%A7%8B%E0%A6%A6%E0%A6%A8+%E0%A6%B8%E0%A6%BF%E0%A6%A8%E0%A7%87%E0%A6%AE%E0%A6%BE+%E0%A6%A8%E0%A6%BE%E0%A6%9F%E0%A6%95&hl=bn&gl=BD&ceid=BD:bn',
    category: 'entertainment',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_bbc_bangla',
    name: 'বিবিসি বাংলা',
    domain: 'bbc.com/bengali',
    rssUrl: 'https://feeds.bbci.co.uk/bengali/rss.xml',
    category: 'international',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_dw_bangla',
    name: 'ডয়চে ভেলে বাংলা',
    domain: 'dw.com/bn',
    rssUrl: 'https://rss.dw.com/rdf/rss-ben-all',
    category: 'international',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
  {
    id: 'src_gnews_bd_world',
    name: 'আন্তর্জাতিক সংবাদ (বাংলা)',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%86%E0%A6%A8%E0%A7%8D%E0%A6%A4%E0%A6%B0%E0%A7%8D%E0%A6%9C%E0%A6%BE%E0%A6%A4%E0%A6%BF%E0%A6%95+%E0%A6%AC%E0%A6%BF%E0%A6%B6%E0%A7%8D%E0%A6%AC+%E0%A6%B8%E0%A6%82%E0%A6%AC%E0%A6%BE%E0%A6%A6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'international',
    enabled: true,
    lastSyncedAt: '',
    articleCount: 0,
  },
];

export const BD_DIVISIONS = [
  'ঢাকা',
  'চট্টগ্রাম',
  'রাজশাহী',
  'খুলনা',
  'বরিশাল',
  'সিলেট',
  'রংপুর',
  'ময়মনসিংহ',
] as const;

export const BD_DISTRICT_SUGGESTIONS: Record<string, string[]> = {
  ঢাকা: ['ঢাকা', 'গাজীপুর', 'নারায়ণগঞ্জ', 'নরসিংদী', 'টাঙ্গাইল', 'মানিকগঞ্জ', 'মুন্সীগঞ্জ', 'ফরিদপুর', 'কিশোরগঞ্জ', 'মাদারীপুর', 'শরীয়তপুর', 'রাজবাড়ী', 'গোপালগঞ্জ'],
  চট্টগ্রাম: ['চট্টগ্রাম', 'কুমিল্লা', 'কক্সবাজার', 'নোয়াখালী', 'ফেনী', 'ব্রাহ্মণবাড়িয়া', 'চাঁদপুর', 'লক্ষ্মীপুর', 'রাঙামাটি', 'বান্দরবান', 'খাগড়াছড়ি'],
  রাজশাহী: ['রাজশাহী', 'বগুড়া', 'পাবনা', 'সিরাজগঞ্জ', 'নাটোর', 'নওগাঁ', 'চাঁপাইনবাবগঞ্জ', 'জয়পুরহাট'],
  খুলনা: ['খুলনা', 'যশোর', 'সাতক্ষীরা', 'কুষ্টিয়া', 'বাগেরহাট', 'ঝিনাইদহ', 'চুয়াডাঙ্গা', 'মাগুরা', 'মেহেরপুর', 'নড়াইল'],
  বরিশাল: ['বরিশাল', 'পটুয়াখালী', 'ভোলা', 'পিরোজপুর', 'বরগুনা', 'ঝালকাঠি'],
  সিলেট: ['সিলেট', 'মৌলভীবাজার', 'হবিগঞ্জ', 'সুনামগঞ্জ'],
  রংপুর: ['রংপুর', 'দিনাজপুর', 'কুড়িগ্রাম', 'গাইবান্ধা', 'নীলফামারী', 'লালমনিরহাট', 'ঠাকুরগাঁও', 'পঞ্চগড়'],
  ময়মনসিংহ: ['ময়মনসিংহ', 'জামালপুর', 'নেত্রকোণা', 'শেরপুর'],
};

export const SUBMISSION_STATUS_LABELS: Record<'pending' | 'approved' | 'rejected', { label: string; colorClass: string }> = {
  pending: { label: 'অ্যাডমিন যাচাইয়ে অপেক্ষমাণ', colorClass: 'text-amber-800 dark:text-amber-300' },
  approved: { label: 'অনুমোদিত ও প্রকাশিত', colorClass: 'text-emerald-700 dark:text-emerald-400' },
  rejected: { label: 'বাতিল হয়েছে', colorClass: 'text-red-700 dark:text-red-400' },
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliNumber(num: number | string): string {
  return String(num).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatRelativeBangla(iso: string): string {
  if (!iso) return 'সম্প্রতি';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'সম্প্রতি';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'এইমাত্র';
  if (diffMin < 60) return `${toBengaliNumber(diffMin)} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBengaliNumber(diffHr)} ঘণ্টা আগে`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${toBengaliNumber(diffDay)} দিন আগে`;
  return new Date(ts).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' });
}

export function formatTodayBangla(): string {
  return new Date().toLocaleDateString('bn-BD', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getSafeImageForCategory(category: NewsCategory): string {
  if (category === 'politics') return EDITORIAL_IMAGES.politicsParliament;
  if (category === 'economy') return EDITORIAL_IMAGES.economyPort;
  if (category === 'tech') return EDITORIAL_IMAGES.techInnovation;
  if (category === 'international') return EDITORIAL_IMAGES.internationalGlobal;
  if (category === 'sports') return EDITORIAL_IMAGES.sportsCricket;
  if (category === 'entertainment') return EDITORIAL_IMAGES.entertainmentCinema;
  return EDITORIAL_IMAGES.heroDhaka;
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function isBannerCurrentlyActive(banner: { active: boolean; startDate: string; endDate: string }): boolean {
  if (!banner.active) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (banner.startDate && today < banner.startDate) return false;
  if (banner.endDate && today > banner.endDate) return false;
  return true;
}
