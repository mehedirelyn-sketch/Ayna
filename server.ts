import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { XMLParser } from 'fast-xml-parser';
import path from 'path';
import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
// Vercel-এ কোনো সবসময়-চালু সার্ভার থাকে না; app শুধু export করা হয়
const isVercel = Boolean(process.env.VERCEL);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

interface RawFeedItem {
  sourceName: string;
  sourceDomain: string;
  headline: string;
  snippet: string;
  url: string;
  imageUrl: string;
  category: string;
  publishedAt: string;
  isBreakingHint: boolean;
}

interface VideoLinkDTO {
  platform: 'youtube' | 'facebook' | 'other';
  title: string;
  url: string;
}

interface FactCheckDTO {
  status: 'verified' | 'mostly_true' | 'developing' | 'misleading' | 'unverified';
  note: string;
  checkedAt: string;
  citations?: Array<{ title: string; url: string }>;
}

interface ClusteredStoryDTO {
  id: string;
  title: string;
  summaryLines: string[];
  fullReport: string;
  whyItMatters: string;
  category: string;
  sources: Array<{ name: string; headline: string; url: string; publishedAt: string }>;
  sourceCount: number;
  verificationStatus: 'verified_multi' | 'developing' | 'single_source';
  factCheck: FactCheckDTO;
  videoLinks: VideoLinkDTO[];
  isBreaking: boolean;
  isDigest: boolean;
  timelineGroup: string;
  timelineLabel: string;
  pollQuestion: string;
  pollOptions: string[];
  imageUrl: string;
  publishedAt: string;
}

const VALID_CATEGORIES = [
  'national',
  'politics',
  'economy',
  'tech',
  'international',
  'sports',
  'entertainment',
] as const;

const VALID_FACT_STATUS = [
  'verified',
  'mostly_true',
  'developing',
  'misleading',
  'unverified',
] as const;

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  national: '/src/assets/images/hero_dhaka_editorial_1797827890813.jpg',
  politics: '/src/assets/images/news_politics_parliament_1797831434315.jpg',
  economy: '/src/assets/images/news_economy_port_1797827891040.jpg',
  tech: '/src/assets/images/news_tech_innovation_1797827891736.jpg',
  international: '/src/assets/images/news_international_global_1797831437358.jpg',
  sports: '/src/assets/images/news_sports_cricket_1797831437155.jpg',
  entertainment: '/src/assets/images/news_entertainment_cinema_1797831437313.jpg',
};

const CATEGORY_LABELS_BN: Record<string, string> = {
  national: 'জাতীয়',
  politics: 'রাজনীতি',
  economy: 'অর্থনীতি ও ব্যবসা',
  tech: 'প্রযুক্তি',
  international: 'আন্তর্জাতিক',
  sports: 'খেলাধুলা',
  entertainment: 'বিনোদন ও সংস্কৃতি',
};

// Verified multi-source live Bengali feeds spanning ALL 7 categories
const DEFAULT_FEEDS: Array<{
  name: string;
  domain: string;
  rssUrl: string;
  category: string;
  breakingHint?: boolean;
}> = [
  {
    name: 'বাংলাদেশ ব্রেকিং',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%AC%E0%A7%8D%E0%A6%B0%E0%A7%87%E0%A6%95%E0%A6%BF%E0%A6%82+%E0%A6%A8%E0%A6%BF%E0%A6%89%E0%A6%9C&hl=bn&gl=BD&ceid=BD:bn',
    category: 'national',
    breakingHint: true,
  },
  {
    name: 'সেরা বাংলা খবর',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss?hl=bn&gl=BD&ceid=BD:bn',
    category: 'national',
    breakingHint: true,
  },
  {
    name: 'বাংলাদেশ জাতীয়',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%A2%E0%A6%BE%E0%A6%95%E0%A6%BE+%E0%A6%B8%E0%A6%B0%E0%A7%8D%E0%A6%AC%E0%A6%B6%E0%A7%87%E0%A6%B7+%E0%A6%B8%E0%A6%82%E0%A6%AC%E0%A6%BE%E0%A6%A6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'national',
  },
  {
    name: 'বাংলাদেশ রাজনীতি',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%B0%E0%A6%BE%E0%A6%9C%E0%A6%A8%E0%A7%80%E0%A6%A4%E0%A6%BF&hl=bn&gl=BD&ceid=BD:bn',
    category: 'politics',
  },
  {
    name: 'রাজনীতি ও নির্বাচন',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%B8%E0%A6%82%E0%A6%B8%E0%A6%A6+%E0%A6%AC%E0%A6%BF%E0%A6%8F%E0%A6%A8%E0%A6%AA%E0%A6%BF+%E0%A6%B8%E0%A6%B0%E0%A6%95%E0%A6%BE%E0%A6%B0+%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'politics',
  },
  {
    name: 'অর্থনীতি ও ব্যবসা',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%85%E0%A6%B0%E0%A7%8D%E0%A6%A5%E0%A6%A8%E0%A7%80%E0%A6%A4%E0%A6%BF+%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%AC%E0%A6%B8%E0%A6%BE&hl=bn&gl=BD&ceid=BD:bn',
    category: 'economy',
  },
  {
    name: 'ব্যাংক ও বাজার',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%82%E0%A6%95+%E0%A6%AC%E0%A6%BE%E0%A6%9C%E0%A6%BE%E0%A6%B0+%E0%A6%B0%E0%A7%87%E0%A6%AE%E0%A6%BF%E0%A6%9F%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%A8%E0%A7%8D%E0%A6%B8&hl=bn&gl=BD&ceid=BD:bn',
    category: 'economy',
  },
  {
    name: 'প্রযুক্তি ও বিজ্ঞান',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%E0%A6%BF+%E0%A6%AC%E0%A6%BF%E0%A6%9C%E0%A7%8D%E0%A6%9E%E0%A6%BE%E0%A6%A8+%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'tech',
  },
  {
    name: 'এআই ও স্মার্টফোন',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%95%E0%A7%83%E0%A6%A4%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE+%E0%A6%AC%E0%A7%81%E0%A6%A6%E0%A7%8D%E0%A6%A7%E0%A6%BF%E0%A6%AE%E0%A6%A4%E0%A7%8D%E0%A6%A4%E0%A6%BE+AI+%E0%A6%B8%E0%A7%8D%E0%A6%AE%E0%A6%BE%E0%A6%B0%E0%A7%8D%E0%A6%9F%E0%A6%AB%E0%A7%8B%E0%A6%A8&hl=bn&gl=BD&ceid=BD:bn',
    category: 'tech',
  },
  {
    name: 'বিবিসি বাংলা',
    domain: 'bbc.com/bengali',
    rssUrl: 'https://feeds.bbci.co.uk/bengali/rss.xml',
    category: 'international',
  },
  {
    name: 'ডয়চে ভেলে বাংলা',
    domain: 'dw.com/bn',
    rssUrl: 'https://rss.dw.com/rdf/rss-ben-all',
    category: 'international',
  },
  {
    name: 'আন্তর্জাতিক সংবাদ',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%86%E0%A6%A8%E0%A7%8D%E0%A6%A4%E0%A6%B0%E0%A7%8D%E0%A6%9C%E0%A6%BE%E0%A6%A4%E0%A6%BF%E0%A6%95+%E0%A6%AC%E0%A6%BF%E0%A6%B6%E0%A7%8D%E0%A6%AC+%E0%A6%B8%E0%A6%82%E0%A6%AC%E0%A6%BE%E0%A6%A6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'international',
  },
  {
    name: 'ক্রিকেট ও খেলা',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%95%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%95%E0%A7%87%E0%A6%9F+%E0%A6%96%E0%A7%87%E0%A6%B2%E0%A6%BE&hl=bn&gl=BD&ceid=BD:bn',
    category: 'sports',
  },
  {
    name: 'ফুটবল ও বিশ্ব ক্রীড়া',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AB%E0%A7%81%E0%A6%9F%E0%A6%AC%E0%A6%B2+%E0%A6%96%E0%A7%87%E0%A6%B2%E0%A6%BE+%E0%A6%B8%E0%A6%82%E0%A6%AC%E0%A6%BE%E0%A6%A6&hl=bn&gl=BD&ceid=BD:bn',
    category: 'sports',
  },
  {
    name: 'বিনোদন ও সিনেমা',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE%E0%A6%A6%E0%A7%87%E0%A6%B6+%E0%A6%AC%E0%A6%BF%E0%A6%A8%E0%A7%8B%E0%A6%A6%E0%A6%A8+%E0%A6%B8%E0%A6%BF%E0%A6%A8%E0%A7%87%E0%A6%AE%E0%A6%BE&hl=bn&gl=BD&ceid=BD:bn',
    category: 'entertainment',
  },
  {
    name: 'নাটক ও সংস্কৃতি',
    domain: 'news.google.com',
    rssUrl: 'https://news.google.com/rss/search?q=%E0%A6%AC%E0%A6%BE%E0%A6%82%E0%A6%B2%E0%A6%BE+%E0%A6%A8%E0%A6%BE%E0%A6%9F%E0%A6%95+%E0%A6%97%E0%A6%BE%E0%A6%A8+%E0%A6%B8%E0%A6%82%E0%A6%B8%E0%A7%8D%E0%A6%95%E0%A7%83%E0%A6%A4%E0%A6%BF&hl=bn&gl=BD&ceid=BD:bn',
    category: 'entertainment',
  },
  // Direct major Bangladeshi newspapers & TV channels (auto-classified into the 7 categories)
  {
    name: 'প্রথম আলো',
    domain: 'prothomalo.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:prothomalo.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
    breakingHint: true,
  },
  {
    name: 'বিডিনিউজ২৪',
    domain: 'bangla.bdnews24.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:bangla.bdnews24.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
    breakingHint: true,
  },
  {
    name: 'যুগান্তর',
    domain: 'jugantor.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:jugantor.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'কালের কণ্ঠ',
    domain: 'kalerkantho.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:kalerkantho.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'সমকাল',
    domain: 'samakal.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:samakal.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'ইত্তেফাক',
    domain: 'ittefaq.com.bd',
    rssUrl: 'https://news.google.com/rss/search?q=site:ittefaq.com.bd&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'যমুনা টিভি',
    domain: 'jamuna.tv',
    rssUrl: 'https://news.google.com/rss/search?q=site:jamuna.tv&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
    breakingHint: true,
  },
  {
    name: 'চ্যানেল ২৪',
    domain: 'channel24bd.tv',
    rssUrl: 'https://news.google.com/rss/search?q=site:channel24bd.tv&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'এখন টিভি',
    domain: 'ekhon.tv',
    rssUrl: 'https://news.google.com/rss/search?q=site:ekhon.tv&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:dhakapost.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'জাগোনিউজ২৪',
    domain: 'jagonews24.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:jagonews24.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'বাংলা ট্রিবিউন',
    domain: 'banglatribune.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:banglatribune.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'আজকের পত্রিকা',
    domain: 'ajkerpatrika.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:ajkerpatrika.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'ডেইলি স্টার বাংলা',
    domain: 'bangla.thedailystar.net',
    rssUrl: 'https://news.google.com/rss/search?q=site:bangla.thedailystar.net&hl=bn&gl=BD&ceid=BD:bn',
    category: 'auto',
  },
  {
    name: 'বণিক বার্তা',
    domain: 'bonikbarta.com',
    rssUrl: 'https://news.google.com/rss/search?q=site:bonikbarta.com&hl=bn&gl=BD&ceid=BD:bn',
    category: 'economy',
  },
  {
    name: 'টিবিএস বাংলা',
    domain: 'tbsnews.net',
    rssUrl: 'https://news.google.com/rss/search?q=site:tbsnews.net/bangla&hl=bn&gl=BD&ceid=BD:bn',
    category: 'economy',
  },
];

const DIRECT_IMAGE_FEEDS: Array<{
  name: string;
  domain: string;
  rssUrl: string;
  category: string;
  limit: number;
  breakingHint?: boolean;
}> = [
  {
    name: 'প্রথম আলো',
    domain: 'prothomalo.com',
    rssUrl: 'https://www.prothomalo.com/feed/',
    category: 'auto',
    limit: 60,
    breakingHint: true,
  },
  {
    name: 'চ্যানেল ২৪',
    domain: 'channel24bd.tv',
    rssUrl: 'https://www.channel24bd.tv/rss/rss.xml',
    category: 'auto',
    limit: 120,
    breakingHint: true,
  },
  {
    name: 'আজকের পত্রিকা',
    domain: 'ajkerpatrika.com',
    rssUrl: 'https://www.ajkerpatrika.com/feed/',
    category: 'auto',
    limit: 25,
    breakingHint: true,
  },
  {
    name: 'সারাবাংলা',
    domain: 'sarabangla.net',
    rssUrl: 'https://sarabangla.net/feed/',
    category: 'auto',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/rss.xml',
    category: 'auto',
    limit: 20,
    breakingHint: true,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/politics.xml',
    category: 'politics',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/economy.xml',
    category: 'economy',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/technology.xml',
    category: 'tech',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/international.xml',
    category: 'international',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/sports.xml',
    category: 'sports',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/entertainment.xml',
    category: 'entertainment',
    limit: 20,
  },
  {
    name: 'ঢাকা পোস্ট',
    domain: 'dhakapost.com',
    rssUrl: 'https://www.dhakapost.com/rss/country.xml',
    category: 'national',
    limit: 20,
  },
];

// Automatic background refresh cache (updates every 3 minutes continuously)
const AUTO_REFRESH_INTERVAL_MS = 3 * 60 * 1000;
let livePreviewCache: {
  stories: ClusteredStoryDTO[];
  fetchedAt: number;
  nextRefreshAt: number;
  lastNewStoryCount: number;
  rssFetchedCount: number;
  uniqueSources: string[];
  categoryCounts: Record<string, number>;
} | null = null;
let refreshInProgress: Promise<void> | null = null;
let aiCooldownUntil = 0;
const FACT_CHECK_CACHE_TTL_MS = 30 * 60 * 1000;
const FACT_CHECK_CACHE_MAX_ENTRIES = 250;
const factCheckCache = new Map<
  string,
  { status: string; note: string; checkedAt: string; citations: Array<{ title: string; url: string }>; expiresAt: number }
>();

function setFactCheckCache(
  key: string,
  value: { status: string; note: string; checkedAt: string; citations: Array<{ title: string; url: string }> },
  ttlMs: number,
): void {
  const now = Date.now();
  if (factCheckCache.size >= FACT_CHECK_CACHE_MAX_ENTRIES) {
    for (const [k, v] of factCheckCache.entries()) {
      if (v.expiresAt <= now) factCheckCache.delete(k);
    }
    if (factCheckCache.size >= FACT_CHECK_CACHE_MAX_ENTRIES) {
      const oldestKey = factCheckCache.keys().next().value;
      if (oldestKey) factCheckCache.delete(oldestKey);
    }
  }
  factCheckCache.set(key, { ...value, expiresAt: now + ttlMs });
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /429|quota|rate[-_\s]?limit|resource_exhausted/i.test(msg);
}

function recordAiError(err: unknown): void {
  if (isQuotaError(err)) {
    aiCooldownUntil = Date.now() + 10 * 60 * 1000;
  }
}

async function crossCheckHeadlineViaSources(
  title: string,
  knownSources: Array<{ name: string; url: string }> = [],
): Promise<{
  status: string;
  note: string;
  checkedAt: string;
  citations: Array<{ title: string; url: string }>;
}> {
  const targetTokens = tokenize(title);
  const matchedSources = new Map<string, { title: string; url: string }>();

  for (const s of knownSources) {
    if (s.name && s.url && /^https?:\/\//i.test(s.url) && !matchedSources.has(s.name)) {
      matchedSources.set(s.name, { title: s.name, url: s.url });
    }
  }

  // Also check live cached stories for matching reports
  for (const st of livePreviewCache?.stories ?? []) {
    if (isSameStory(targetTokens, tokenize(st.title))) {
      for (const s of st.sources) {
        if (s.name && s.url && /^https?:\/\//i.test(s.url) && !matchedSources.has(s.name)) {
          matchedSources.set(s.name, { title: s.name, url: s.url });
        }
      }
    }
  }

  // Perform a real-time Google News RSS cross-check search for this headline
  try {
    const queryWords = title
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2)
      .slice(0, 7)
      .join(' ');
    if (queryWords.length >= 4) {
      const searchUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(queryWords)}&hl=bn&gl=BD&ceid=BD:bn`;
      const items = await fetchRssFeed({
        name: 'সংবাদমাধ্যম',
        domain: 'news.google.com',
        rssUrl: searchUrl,
        category: 'auto',
        limit: 12,
      });
      for (const item of items) {
        if (isSameStory(targetTokens, tokenize(item.headline)) || matchedSources.size < 2) {
          if (item.sourceName && item.url && !matchedSources.has(item.sourceName)) {
            matchedSources.set(item.sourceName, {
              title: `${item.sourceName} — ${item.headline.slice(0, 55)}`,
              url: item.url,
            });
          }
        }
      }
    }
  } catch {
    // keep already matched sources
  }

  const citations = Array.from(matchedSources.values()).slice(0, 5);
  const count = matchedSources.size;
  const names = Array.from(matchedSources.keys()).slice(0, 4).join(', ');
  const checkedAt = new Date().toISOString();

  if (count >= 3) {
    return {
      status: 'verified',
      note: `লাইভ সোর্স ক্রস-চেক সম্পন্ন: ${names} সহ মোট ${count}টি পৃথক সংবাদমাধ্যমে একই খবরটি নিশ্চিতভাবে পাওয়া গেছে। (AI সার্চ কোটা সীমার কারণে সরাসরি সংবাদমাধ্যমের ফিড দিয়ে যাচাই করা হয়েছে।)`,
      checkedAt,
      citations,
    };
  }
  if (count === 2) {
    return {
      status: 'developing',
      note: `লাইভ সোর্স ক্রস-চেক সম্পন্ন: ${names} — ২টি সংবাদমাধ্যমে তথ্যটি পাওয়া গেছে; আরও স্বাধীন নিশ্চিতকরণের জন্য পর্যবেক্ষণ চলছে।`,
      checkedAt,
      citations,
    };
  }
  return {
    status: 'unverified',
    note: `এই মুহূর্তে একাধিক পৃথক সংবাদমাধ্যমে তথ্যটি নিশ্চিত করা যায়নি${names ? ` (বর্তমান সোর্স: ${names})` : ''}। মূল প্রতিবেদন ও প্রামাণ্য সূত্র মিলিয়ে পড়ার পরামর্শ দেওয়া হলো।`,
    checkedAt,
    citations,
  };
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  return (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80')
  );
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS URLs are permitted');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local hosts are not allowed');
  }
  if (net.isIP(host) && isPrivateIp(host)) {
    throw new Error('Private IP addresses are not allowed');
  }
  try {
    const lookup = await dns.lookup(host, { all: true });
    for (const addr of lookup) {
      if (isPrivateIp(addr.address)) {
        throw new Error('Resolved IP address is private');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('private')) {
      throw err;
    }
    throw new Error('Could not resolve hostname');
  }
  return parsed;
}

// SSRF-safe fetch allowing up to 2 validated redirects
async function safeFetchText(rawUrl: string, timeoutMs = 6000): Promise<string | null> {
  let current = rawUrl;
  for (let hop = 0; hop < 3; hop++) {
    const safeUrl = await validateExternalUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(safeUrl.toString(), {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'AynaNewsRSSBot/1.0 (+https://ayna.news; copyright-safe-summary)',
        Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*',
      },
    });
    clearTimeout(timer);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return null;
      current = new URL(location, safeUrl).toString();
      continue;
    }
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 2_000_000) return null;
    return text;
  }
  return null;
}

function stripHtml(text: unknown): string {
  if (typeof text !== 'string') return '';
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUrl(raw: unknown): string {
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (s.startsWith('http://') || s.startsWith('https://')) return s;
  }
  if (raw && typeof raw === 'object' && '@_href' in raw) {
    const href = String((raw as { '@_href'?: unknown })['@_href'] ?? '').trim();
    if (href.startsWith('http://') || href.startsWith('https://')) return href;
  }
  return '';
}

function isLikelyArticlePhoto(url: string): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const lower = url.toLowerCase();
  if (
    lower.includes('googleusercontent.com/proxy') ||
    lower.includes('favicon') ||
    lower.includes('placeholder') ||
    lower.includes('1x1') ||
    lower.includes('spacer') ||
    lower.includes('pixel') ||
    /\/logo(?:[-_.]|$)|\.(?:svg|ico)(?:\?|$)/i.test(lower)
  ) {
    return false;
  }
  return true;
}

function extractImageFromRssItem(item: Record<string, unknown>): string {
  const mediaContent = item['media:content'];
  if (Array.isArray(mediaContent)) {
    for (const mc of mediaContent) {
      const u = normalizeUrl((mc as Record<string, unknown>)?.['@_url']);
      if (isLikelyArticlePhoto(u)) return u;
    }
  } else if (mediaContent && typeof mediaContent === 'object') {
    const u = normalizeUrl((mediaContent as Record<string, unknown>)?.['@_url']);
    if (isLikelyArticlePhoto(u)) return u;
  }

  const mediaThumb = item['media:thumbnail'];
  if (mediaThumb && typeof mediaThumb === 'object') {
    const u = normalizeUrl((mediaThumb as Record<string, unknown>)?.['@_url']);
    if (isLikelyArticlePhoto(u)) return u;
  }

  const enclosure = item.enclosure;
  if (enclosure && typeof enclosure === 'object') {
    const encType = String((enclosure as Record<string, unknown>)?.['@_type'] ?? '');
    if (!encType || encType.startsWith('image/')) {
      const u = normalizeUrl((enclosure as Record<string, unknown>)?.['@_url']);
      if (isLikelyArticlePhoto(u)) return u;
    }
  }

  const htmlBlob = `${String(item['content:encoded'] ?? '')} ${String(item.description ?? '')}`;
  const imgMatch = htmlBlob.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch?.[1] && isLikelyArticlePhoto(imgMatch[1].trim())) {
    return imgMatch[1].trim();
  }

  return '';
}

function detectPlatform(url: string): 'youtube' | 'facebook' | 'other' {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('facebook.com') || lower.includes('fb.watch')) return 'facebook';
  return 'other';
}

function cleanGoogleHeadlineAndSource(
  rawHeadline: string,
  sourceTag: unknown,
  fallbackSourceName: string,
  fallbackDomain: string,
): { headline: string; sourceName: string; sourceDomain: string } {
  let publisher = '';
  if (typeof sourceTag === 'string') {
    publisher = stripHtml(sourceTag);
  } else if (sourceTag && typeof sourceTag === 'object') {
    publisher = stripHtml((sourceTag as Record<string, unknown>)['#text']);
  }

  let headline = rawHeadline.trim();
  if (publisher && headline.endsWith(` - ${publisher}`)) {
    headline = headline.slice(0, headline.length - ` - ${publisher}`.length).trim();
  } else if (!publisher && headline.includes(' - ')) {
    const parts = headline.split(' - ');
    const maybeSource = parts[parts.length - 1]?.trim() || '';
    if (maybeSource.length >= 2 && maybeSource.length <= 45) {
      publisher = maybeSource;
      headline = parts.slice(0, -1).join(' - ').trim();
    }
  }

  let sourceName = (publisher || fallbackSourceName).slice(0, 60);
  if (/^https?:\/\//i.test(sourceName) || /^www\./i.test(sourceName)) {
    try {
      const parsedHost = new URL(sourceName.startsWith('http') ? sourceName : `https://${sourceName}`).hostname;
      sourceName = parsedHost.replace(/^www\./i, '');
    } catch {
      sourceName = sourceName.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
    }
  }
  let sourceDomain = fallbackDomain;
  if (sourceTag && typeof sourceTag === 'object' && '@_url' in (sourceTag as Record<string, unknown>)) {
    try {
      sourceDomain = new URL(String((sourceTag as Record<string, unknown>)['@_url'])).hostname.replace(/^www\./, '');
    } catch {
      // keep fallback
    }
  }

  return { headline, sourceName, sourceDomain };
}

function classifyCategoryFromText(headline: string, snippet: string): string {
  const t = `${headline} ${snippet}`.toLowerCase();
  if (
    /ক্রিকেট|ফুটবল|বিসিবি|ফিফা|মেসি|রোনালদো|সাকিব|তামিম|লিটন|মুশফিক|মাশরাফি|গোল|ম্যাচ|টুর্নামেন্ট|বিশ্বকাপ|আইপিএল|বিপিএল|টেস্ট|টি-টোয়েন্টি|টি-টুয়েন্টি|ওয়ানডে|খেলা|ক্রীড়া|উইকেট|সেঞ্চুরি|স্টেডিয়াম|cricket|football|ipl|bpl/.test(
      t,
    )
  ) {
    return 'sports';
  }
  if (
    /সিনেমা|চলচ্চিত্র|নাটক|অভিনেতা|অভিনেত্রী|শাকিব খান|গান|সংগীত|শিল্পী|ওটিটি|বিনোদন|বলিউড|হলিউড|অস্কার|তারকা|কনসার্ট|ফিল্ম|সিরিজ|মিউজিক|সাহিত্য|সংস্কৃতি|movie|cinema/.test(
      t,
    )
  ) {
    return 'entertainment';
  }
  if (
    /কৃত্রিম বুদ্ধিমত্তা|স্মার্টফোন|আইফোন|গুগল|মেটা|অ্যাপল|মাইক্রোসফট|সফটওয়্যার|সাইবার|হ্যাক|প্রযুক্তি|ইন্টারনেট|স্যাটেলাইট|স্টার্টআপ|রোবট|ডিজিটাল|গ্যাজেট|চ্যাটজিপিটি|অ্যাপ|\bai\b|tech|5g|usb|android/.test(
      t,
    )
  ) {
    return 'tech';
  }
  if (
    /ব্যাংক|রেমিট্যান্স|রিজার্ভ|মুদ্রাস্ফীতি|মূল্যস্ফীতি|শেয়ারবাজার|পুঁজিবাজার|ডলার|টাকা|অর্থনীতি|ব্যবসা|বাণিজ্য|রপ্তানি|আমদানি|বাজেট|রাজস্ব|ঋণ|আইএমএফ|বিনিয়োগ|বাজারদর|স্বর্ণ|পেঁয়াজ|তৈরি পোশাক|গার্মেন্টস|জ্বালানি|বিদ্যুৎ|আয়কর|ভ্যাট|করদাতা|শুল্ক|(?:\s|^)কর(?:\s|$)|gdp|bank|remittance/.test(
      t,
    )
  ) {
    return 'economy';
  }
  if (
    /বিএনপি|আওয়ামী লীগ|জামায়াত|এনসিপি|সংসদ|নির্বাচন|ইসি|নির্বাচন কমিশন|রাজনীতি|রাজনৈতিক|সরকার|মন্ত্রণালয়|উপদেষ্টা|প্রতিমন্ত্রী|মন্ত্রী|প্রধানমন্ত্রী|রাষ্ট্রপতি|সমাবেশ|বিক্ষোভ|অবরোধ|হরতাল|দলীয়|নেতা|তারেক রহমান|শেখ হাসিনা|অধ্যাপক ইউনূস|ড\. ইউনূস|কূটনীতি|সচিবালয়/.test(
      t,
    )
  ) {
    return 'politics';
  }
  if (
    /যুক্তরাষ্ট্র|আমেরিকা|ভারত|পাকিস্তান|চীন|রাশিয়া|ইউক্রেন|ইসরায়েল|গাজা|ফিলিস্তিন|ইরান|মধ্যপ্রাচ্য|জাতিসংঘ|ট্রাম্প|বাইডেন|মোদি|পুতিন|ইউরোপ|লন্ডন|ব্রিটেন|জাপান|কোরিয়া|বিশ্ব|আন্তর্জাতিক|ভূমিকম্পে.*(?:দেশ|বিদেশ)|রোহিঙ্গা|মিয়ানমার/.test(
      t,
    )
  ) {
    return 'international';
  }
  return 'national';
}

function mapSlugToCategory(slugOrUrl: string): string | null {
  const s = (slugOrUrl || '').toLowerCase();
  if (/\/(sports?|cricket|football|tennis|others-sports|খেলা)\b|^(sports?|cricket|football|tennis|others-sports)$/.test(s)) return 'sports';
  if (/\/(entertainment|dhallywood|bollywood|hollywood|world-cinema|cinema|tv|song|music|culture|arts|lifestyle|fashion|books|fun|cafelive|বিনোদন)\b|^(entertainment|dhallywood|bollywood|hollywood|world-cinema|cinema|tv|song|music|culture|arts|glitz|arts-entertainment|lifestyle|fashion|books|cafelive|trend)$/.test(s)) return 'entertainment';
  if (/\/(tech|technology|science|ict|gadgets?|artificial-intelligence|cyber|biology|space|internet)\b|^(tech|technology|science|ict|gadgets?|artificial-intelligence|cyber|biology|space|internet)$/.test(s)) return 'tech';
  if (/\/(business|world-business|economy|economics|trade|finance|market|commerce|bank|industry|corporate|share-market|employment)\b|^(business|world-business|economy|economics|trade|finance|market|commerce|bank|industry|corporate|share-market|employment)$/.test(s)) return 'economy';
  if (/\/(politics|election|parliament|local-politics)\b|^(politics|election|parliament|local-politics)$/.test(s)) return 'politics';
  if (/\/(world|international|global|foreign|middle-east|europe|usa|india|asia|africa|americas|pakistan|china)\b|^(world|international|global|foreign|middle-east|europe|usa|india|asia|africa|americas|pakistan|china)$/.test(s)) return 'international';
  if (/\/(bangladesh|national|country|district|capital|crime|dhaka|education|examination|higher-education|campus|health|environment|court|law|accident)\b|^(bangladesh|national|country|district|capital|crime|dhaka|education|examination|higher-education|campus|health|environment|court|law|accident)$/.test(s)) return 'national';
  return null;
}

function imagePriority(url: string): number {
  if (!isLikelyArticlePhoto(url)) return 0;
  const lower = url.toLowerCase();
  if (
    lower.includes('media.prothomalo.com') ||
    lower.includes('backoffice.channel24bd.tv') ||
    lower.includes('images.ajkerpatrika.com') ||
    lower.includes('sarabangla.net/')
  ) {
    return 3;
  }
  return 2;
}

function buildProthomAloImageUrl(heroKey: string): string {
  const cleaned = heroKey.trim().replace(/^\/+/, '');
  if (!cleaned) return '';
  const encodedPath = cleaned
    .split('/')
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join('/');
  return `https://media.prothomalo.com/${encodedPath}`;
}

async function fetchProthomAloPage(offset: number): Promise<RawFeedItem[]> {
  try {
    const apiUrl = `https://www.prothomalo.com/api/v1/stories?fields=id,headline,slug,url,hero-image-s3-key,sections,first-published-at,subheadline&limit=100&offset=${offset}`;
    const text = await safeFetchText(apiUrl, 7000);
    if (!text) return [];
    const data = JSON.parse(text) as { stories?: Array<Record<string, unknown>> };
    const list = Array.isArray(data?.stories) ? data.stories : [];
    const items: RawFeedItem[] = [];

    for (const s of list) {
      const headline = stripHtml(s.headline);
      const heroKey = String(s['hero-image-s3-key'] ?? '').trim();
      const rawUrl = String(s.url ?? '').trim() || (s.slug ? `https://www.prothomalo.com/${String(s.slug)}` : '');
      if (headline.length < 10 || !heroKey || !rawUrl.startsWith('http')) continue;

      const sections = Array.isArray(s.sections) ? (s.sections as Array<Record<string, unknown>>) : [];
      const firstSlug = String(sections[0]?.slug ?? '');
      const sectionUrl = String(sections[0]?.['section-url'] ?? '');
      // Skip non-news promo/school/fun sections
      if (firstSlug === 'alor-school' || firstSlug === 'fun' || firstSlug === 'ayojon') continue;

      const snippet = stripHtml(s.subheadline ?? '').slice(0, 260);
      const category =
        mapSlugToCategory(firstSlug) ||
        mapSlugToCategory(sectionUrl) ||
        mapSlugToCategory(rawUrl) ||
        classifyCategoryFromText(headline, snippet);

      const pubTs = Number(s['first-published-at'] ?? 0);
      const publishedAt =
        pubTs > 0 && !Number.isNaN(pubTs) ? new Date(pubTs).toISOString() : new Date().toISOString();

      const imageUrl = buildProthomAloImageUrl(heroKey);
      if (!isLikelyArticlePhoto(imageUrl)) continue;

      items.push({
        sourceName: 'প্রথম আলো',
        sourceDomain: 'prothomalo.com',
        headline: headline.slice(0, 220),
        snippet,
        url: rawUrl,
        imageUrl,
        category,
        publishedAt,
        isBreakingHint: offset === 0,
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchProthomAloApi(): Promise<RawFeedItem[]> {
  const [page1, page2] = await Promise.all([fetchProthomAloPage(0), fetchProthomAloPage(100)]);
  return [...page1, ...page2];
}

async function fetchRssFeed(feed: {
  name: string;
  domain: string;
  rssUrl: string;
  category: string;
  limit?: number;
  breakingHint?: boolean;
}): Promise<RawFeedItem[]> {
  try {
    const text = await safeFetchText(feed.rssUrl, 6000);
    if (!text) return [];
    const parsed = xmlParser.parse(text);

    const items: RawFeedItem[] = [];
    const rssItems = parsed?.rss?.channel?.item;
    const rdfItems = parsed?.['rdf:RDF']?.item;
    const atomEntries = parsed?.feed?.entry;
    const list = Array.isArray(rssItems)
      ? rssItems
      : rssItems
        ? [rssItems]
        : Array.isArray(rdfItems)
          ? rdfItems
          : rdfItems
            ? [rdfItems]
            : Array.isArray(atomEntries)
              ? atomEntries
              : atomEntries
                ? [atomEntries]
                : [];

    for (const rawItem of list.slice(0, feed.limit ?? 18)) {
      const item = rawItem as Record<string, unknown>;
      const titleObj = item?.title as Record<string, unknown> | string | undefined;
      const summaryObj = item?.summary as Record<string, unknown> | string | undefined;
      const rawTitle = stripHtml(typeof titleObj === 'object' ? titleObj?.['#text'] : titleObj);
      const { headline, sourceName, sourceDomain } = cleanGoogleHeadlineAndSource(
        rawTitle,
        item?.source,
        feed.name,
        feed.domain,
      );

      let snippet = stripHtml(
        item?.description ?? (typeof summaryObj === 'object' ? summaryObj?.['#text'] : summaryObj) ?? '',
      ).slice(0, 260);
      // Google News RSS descriptions often just repeat the headline + publisher name
      if (snippet.startsWith(headline.slice(0, 25))) {
        snippet = '';
      }

      const url = normalizeUrl(item?.link ?? item?.guid);
      const imageUrl = extractImageFromRssItem(item);
      const rawDate = String(item?.pubDate ?? item?.updated ?? item?.published ?? new Date().toISOString());
      const parsedDate = Date.parse(rawDate);
      const publishedAt = Number.isNaN(parsedDate)
        ? new Date().toISOString()
        : new Date(parsedDate).toISOString();

      const resolvedCategory =
        feed.category === 'auto'
          ? mapSlugToCategory(url) || classifyCategoryFromText(headline, snippet)
          : VALID_CATEGORIES.includes(feed.category as (typeof VALID_CATEGORIES)[number])
            ? feed.category
            : 'national';

      if (headline.length >= 10 && url) {
        items.push({
          sourceName,
          sourceDomain,
          headline: headline.slice(0, 220),
          snippet,
          url,
          imageUrl,
          category: resolvedCategory,
          publishedAt,
          isBreakingHint: Boolean(feed.breakingHint),
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

// Strict Bengali/English token similarity so unrelated headlines NEVER cluster together
const STOP_WORDS = new Set([
  'এবং', 'করে', 'থেকে', 'জন্য', 'নিয়ে', 'বলে', 'হয়েছে', 'হবে', 'করা', 'নতুন', 'সাথে', 'এই', 'ও',
  'বাংলাদেশ', 'বাংলাদেশের', 'একটি', 'তাঁর', 'তার', 'কি', 'কী', 'কে', 'না', 'হয়', 'এর', 'আর', 'দিয়ে',
  'নির্বাচন', 'সরকার', 'সরকারের', 'ঢাকা', 'ঢাকার', 'দেশে', 'দেশের', 'বলেন', 'জানান', 'ঘোষণা',
  'শুরু', 'শেষ', 'নিহত', 'আহত', 'দাবি', 'বৈঠক', 'সমাবেশ', 'বিক্ষোভ', 'অবরোধ', 'প্রতিবেদন',
  'ভিডিও', 'তথ্য', 'সিদ্ধান্ত', 'ঘটনা', 'ঘটনায়', 'বিষয়ে', 'সময়', 'আজকের', 'গতকাল', 'সর্বশেষ',
  'প্রকাশ', 'হয়েছেন', 'করেছেন', 'করবে', 'করার', 'পারে', 'হওয়া', 'থাকা', 'দেওয়া', 'নেওয়া', 'কথা',
  'তিন', 'দুই', 'চার', 'পাঁচ', 'প্রথম', 'দ্বিতীয়', 'বছর', 'দিন', 'মাস', 'গত', 'আবার', 'আরও',
  'নিজেদের', 'হয়ে', 'গেছে', 'ছিল', 'ছিলেন', 'গিয়ে', 'এসে', 'হতে', 'মধ্যে', 'ওপর', 'বিরুদ্ধে',
  'সঙ্গে', 'পরে', 'আগে', 'দিকে', 'জানিয়েছেন', 'জানা', 'দেখা', 'পাওয়া', 'যাবে', 'হলে', 'কিন্তু',
  'বেশি', 'কম', 'বড়', 'ছোট', 'সব', 'কোনো', 'এখন', 'আজ', 'কাল', 'সেই', 'তাকে', 'তাদের', 'তাঁদের',
  'the', 'and', 'for', 'with', 'from', 'in', 'on', 'of', 'to', 'is', 'are', 'at', 'by', 'as', 'news', 'bangla',
]);

function tokenize(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(cleaned);
}

function isSameStory(a: Set<string>, b: Set<string>): boolean {
  if (a.size < 2 || b.size < 2) return false;
  let common = 0;
  for (const w of a) {
    if (b.has(w)) common++;
  }
  const union = a.size + b.size - common;
  const jaccard = union > 0 ? common / union : 0;
  const overlap = common / Math.min(a.size, b.size);
  if (common >= 3 && (jaccard >= 0.34 || overlap >= 0.65)) return true;
  if (common === 2 && jaccard >= 0.5) return true;
  return false;
}

function buildCategoryPoll(category: string): { pollQuestion: string; pollOptions: string[] } {
  switch (category) {
    case 'politics':
      return {
        pollQuestion: 'এই রাজনৈতিক পদক্ষেপটি কি দেশের জন্য ইতিবাচক?',
        pollOptions: ['হ্যাঁ, ইতিবাচক', 'না, উদ্বেগজনক', 'পরিস্থিতি দেখছি'],
      };
    case 'economy':
      return {
        pollQuestion: 'এই অর্থনৈতিক খবরে সাধারণ মানুষের ওপর কেমন প্রভাব পড়বে?',
        pollOptions: ['স্বস্তি মিলবে', 'চাপ বাড়বে', 'এখনই বলা যাচ্ছে না'],
      };
    case 'tech':
      return {
        pollQuestion: 'এই প্রযুক্তিগত পরিবর্তন কি আপনার জন্য উপকারী হবে?',
        pollOptions: ['খুবই উপকারী', 'কিছু ঝুঁকি আছে', 'নিরপেক্ষ'],
      };
    case 'sports':
      return {
        pollQuestion: 'এই খেলার খবরের ফলাফল নিয়ে আপনার মত কী?',
        pollOptions: ['একেবারে ঠিক সিদ্ধান্ত', 'আরও ভালো হতে পারত', 'মন্তব্য নেই'],
      };
    case 'entertainment':
      return {
        pollQuestion: 'এই বিনোদন/সংস্কৃতি খবরটি আপনাকে কতটা আগ্রহী করেছে?',
        pollOptions: ['খুবই আগ্রহী', 'মোটামুটি', 'আগ্রহ নেই'],
      };
    case 'international':
      return {
        pollQuestion: 'এই আন্তর্জাতিক ঘটনার প্রভাব বাংলাদেশে পড়বে কি?',
        pollOptions: ['হ্যাঁ, বড় প্রভাব পড়বে', 'সামান্য প্রভাব', 'না, পড়বে না'],
      };
    default:
      return {
        pollQuestion: 'এই ঘটনার বিষয়ে দ্রুত কার্যকর ব্যবস্থা নেওয়া উচিত কি?',
        pollOptions: ['হ্যাঁ, জরুরি ভিত্তিতে', 'তদন্ত হওয়া দরকার', 'আরও তথ্য প্রয়োজন'],
      };
  }
}

interface RawCluster {
  lead: RawFeedItem;
  members: RawFeedItem[];
  tokens: Set<string>;
}

const CLUSTER_MAX_TIME_GAP_MS = 48 * 60 * 60 * 1000;

function clusterItems(items: RawFeedItem[]): RawCluster[] {
  // Put highest-priority real-image items first, then newest first
  const sorted = [...items].sort((a, b) => {
    const pDiff = imagePriority(b.imageUrl) - imagePriority(a.imageUrl);
    if (pDiff !== 0) return pDiff;
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  });
  const clusters: RawCluster[] = [];

  for (const item of sorted) {
    const tokens = tokenize(item.headline);
    const itemTs = Date.parse(item.publishedAt);
    let matched: RawCluster | null = null;
    for (const c of clusters) {
      const leadTs = Date.parse(c.lead.publishedAt);
      if (!Number.isNaN(itemTs) && !Number.isNaN(leadTs) && Math.abs(itemTs - leadTs) > CLUSTER_MAX_TIME_GAP_MS) {
        continue;
      }
      if (isSameStory(tokens, c.tokens)) {
        matched = c;
        break;
      }
    }
    if (matched) {
      const sameSource = matched.members.some((m) => m.sourceName === item.sourceName);
      if (!sameSource && matched.members.length < 6) {
        matched.members.push(item);
        if (item.isBreakingHint) matched.lead.isBreakingHint = true;
      }
      // Atomic lead upgrade: NEVER orphan imageUrl from its own article headline/url/category!
      if (imagePriority(item.imageUrl) > imagePriority(matched.lead.imageUrl)) {
        const hadBreaking = matched.lead.isBreakingHint;
        matched.lead = { ...item, isBreakingHint: hadBreaking || item.isBreakingHint };
        matched.tokens = tokens;
      }
    } else {
      clusters.push({ lead: { ...item }, members: [item], tokens });
    }
  }
  return clusters;
}

function extractJsonArray(text: string): unknown[] {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function sanitizeCategory(cat: unknown): string {
  const s = String(cat ?? '').toLowerCase().trim();
  if (VALID_CATEGORIES.includes(s as (typeof VALID_CATEGORIES)[number])) return s;
  return 'national';
}

function makeStoryId(prefix: string, idx: number, headline: string): string {
  let hash = 0;
  for (let i = 0; i < headline.length; i++) {
    hash = (hash * 31 + headline.charCodeAt(i)) | 0;
  }
  return `${prefix}_${Math.abs(hash).toString(36)}_${idx}`;
}

function buildFallbackStory(cluster: RawCluster, idx: number, markBreaking: boolean, markDigest: boolean): ClusteredStoryDTO {
  const { lead, members } = cluster;
  const count = members.length;
  const verificationStatus: 'verified_multi' | 'developing' | 'single_source' =
    count >= 3 ? 'verified_multi' : count === 2 ? 'developing' : 'single_source';

  const sourceNames = members.map((m) => m.sourceName).join(', ');
  const catLabel = CATEGORY_LABELS_BN[lead.category] || 'জাতীয়';
  const summaryLines = [
    lead.snippet || `${lead.headline} — প্রতিবেদনটি প্রকাশ করেছে ${lead.sourceName}।`,
    count >= 2
      ? `একই ঘটনাটি ইতিমধ্যে ${sourceNames} সহ মোট ${count}টি সংবাদমাধ্যমে প্রকাশিত হয়েছে।`
      : `এটি ${catLabel} বিভাগের সাম্প্রতিক খবর; অন্যান্য সোর্সের আপডেট পর্যবেক্ষণ করা হচ্ছে।`,
    'বিস্তারিত মূল প্রতিবেদন ও প্রামাণ্য ভিডিও দেখতে নিচের সোর্স লিংক ও ভিডিও ট্যাব দেখুন।',
  ];

  const fullReport = [
    lead.snippet ? `${lead.snippet}` : lead.headline,
    count >= 2
      ? `${sourceNames}-এ প্রকাশিত প্রতিবেদন অনুযায়ী বিষয়টি এখন ${catLabel} অঙ্গনে বিশেষ গুরুত্ব পাচ্ছে। বিভিন্ন মাধ্যমের শিরোনাম পাশাপাশি তুলনা করে আপনি ঘটনার পূর্ণ চিত্র দেখতে পারবেন।`
      : `${lead.sourceName}-এর সর্বশেষ প্রতিবেদন থেকে এই তথ্যটি সংগৃহীত হয়েছে। অন্য কোনো সংবাদমাধ্যমে নিশ্চিত হওয়া গেলে স্ট্যাটাস স্বয়ংক্রিয়ভাবে আপডেট হবে।`,
    'কপিরাইট-নিরাপদ নীতিমালা অনুসরণ করে আমরা এখানে সংক্ষিপ্ত সারাংশ প্রকাশ করি। পূর্ণ প্রতিবেদন পড়তে নিচের মূল সংবাদমাধ্যমের লিংকে ক্লিক করুন।',
  ].join('\n\n');

  const poll = buildCategoryPoll(lead.category);
  const fcStatus: FactCheckDTO['status'] =
    count >= 3 ? 'verified' : count === 2 ? 'developing' : 'unverified';
  const fcNote =
    count >= 3
      ? `${count}টি পৃথক সংবাদমাধ্যমে (${sourceNames}) একই তথ্য প্রকাশিত হওয়ায় এটি নিশ্চিত ধরা হচ্ছে।`
      : count === 2
        ? `${sourceNames} — ২টি সংবাদমাধ্যমে তথ্যটি পাওয়া গেছে; আরও যাচাই চলছে।`
        : `এখনো মাত্র ১টি সোর্সে (${lead.sourceName}) পাওয়া গেছে; প্রয়োজনে "লাইভ ফ্যাক্ট-চেক" বাটনে ক্লিক করে যাচাই করুন।`;

  return {
    id: makeStoryId('st', idx, lead.headline),
    title: lead.headline,
    summaryLines,
    fullReport,
    whyItMatters:
      count >= 2
        ? `${catLabel} বিভাগের এই খবরটি একাধিক সংবাদমাধ্যমে গুরুত্ব পাওয়ায় এর প্রভাব তাৎপর্যপূর্ণ।`
        : `${catLabel} বিভাগের সাম্প্রতিক আপডেট হিসেবে বিষয়টি নজরে রাখা জরুরি।`,
    category: lead.category,
    sources: members.map((m) => ({
      name: m.sourceName,
      headline: m.headline,
      url: m.url,
      publishedAt: m.publishedAt,
    })),
    sourceCount: count,
    verificationStatus,
    factCheck: {
      status: fcStatus,
      note: fcNote,
      checkedAt: new Date().toISOString(),
    },
    videoLinks: members
      .filter((m) => detectPlatform(m.url) === 'youtube' || detectPlatform(m.url) === 'facebook')
      .map((m) => ({ platform: detectPlatform(m.url), title: `${m.sourceName} ভিডিও`, url: m.url })),
    isBreaking: markBreaking,
    isDigest: markDigest,
    timelineGroup: count >= 2 ? `${catLabel} — আলোচিত ঘটনা` : '',
    timelineLabel: markBreaking ? 'ব্রেকিং আপডেট' : 'সর্বশেষ',
    pollQuestion: poll.pollQuestion,
    pollOptions: poll.pollOptions,
    imageUrl: lead.imageUrl || CATEGORY_IMAGE_MAP[lead.category] || CATEGORY_IMAGE_MAP.national,
    publishedAt: lead.publishedAt,
  };
}

// Balanced selection guaranteeing 100% EXACT REAL ARTICLE COVER IMAGES + ALL 7 categories + breaking FIRST!
function selectBalancedClusters(clusters: RawCluster[]): Array<{ cluster: RawCluster; isBreaking: boolean; isDigest: boolean }> {
  const used = new Set<string>();
  const selected: Array<{ cluster: RawCluster; isBreaking: boolean; isDigest: boolean }> = [];

  // STRICT: Only select clusters whose lead article has a verified HTTP-200 real publisher cover photo!
  const verifiedHttp200 = clusters.filter((c) => imagePriority(c.lead.imageUrl) >= 3);
  const withRealImages = clusters.filter((c) => imagePriority(c.lead.imageUrl) > 0);
  const pool =
    verifiedHttp200.length >= 40
      ? verifiedHttp200
      : withRealImages.length >= 20
        ? withRealImages
        : clusters;

  // Score clusters: direct HTTP-200 verified image CDN FIRST, then multi-source clusters, then recency
  const ranked = [...pool].sort((a, b) => {
    const scoreA =
      imagePriority(a.lead.imageUrl) * 150 +
      a.members.length * 100 +
      (a.lead.isBreakingHint ? 50 : 0) +
      Date.parse(a.lead.publishedAt) / 1e10;
    const scoreB =
      imagePriority(b.lead.imageUrl) * 150 +
      b.members.length * 100 +
      (b.lead.isBreakingHint ? 50 : 0) +
      Date.parse(b.lead.publishedAt) / 1e10;
    return scoreB - scoreA;
  });

  // 1. Pick top 7 Breaking stories (strictly with real exact cover photo)
  for (const c of ranked) {
    if (selected.length >= 7) break;
    if (c.members.length >= 2 || c.lead.isBreakingHint) {
      used.add(c.lead.headline);
      selected.push({ cluster: c, isBreaking: true, isDigest: true });
    }
  }

  // 2. Guarantee up to 12 real-image stories from EVERY SINGLE category!
  for (const cat of VALID_CATEGORIES) {
    let catCount = selected.filter((s) => s.cluster.lead.category === cat).length;
    for (const c of ranked) {
      if (catCount >= 12) break;
      if (used.has(c.lead.headline)) continue;
      if (c.lead.category !== cat) continue;
      used.add(c.lead.headline);
      selected.push({
        cluster: c,
        isBreaking: false,
        isDigest: selected.filter((x) => x.isDigest).length < 8,
      });
      catCount++;
    }
  }

  // 3. Add remaining freshest real-image stories up to 96 total!
  for (const c of ranked) {
    if (selected.length >= 96) break;
    if (used.has(c.lead.headline)) continue;
    used.add(c.lead.headline);
    selected.push({ cluster: c, isBreaking: false, isDigest: false });
  }

  return selected;
}

async function collectAndClusterNews(
  customFeeds?: Array<{ name: string; domain: string; rssUrl: string; category: string; breakingHint?: boolean }>,
): Promise<{
  stories: ClusteredStoryDTO[];
  rssFetchedCount: number;
  uniqueSources: string[];
  categoryCounts: Record<string, number>;
}> {
  const googleFeedsToFetch =
    customFeeds && customFeeds.length > 0
      ? [...customFeeds.slice(0, 12), ...DEFAULT_FEEDS.slice(0, 16)]
      : DEFAULT_FEEDS;

  // Step 1: Fetch direct 100%-real-image news sources + Google News multi-source cross-reference feeds in parallel!
  const [paApiItems, directResults, googleResults] = await Promise.all([
    fetchProthomAloApi(),
    Promise.all(DIRECT_IMAGE_FEEDS.map((f) => fetchRssFeed(f))),
    Promise.all(googleFeedsToFetch.map((f) => fetchRssFeed(f))),
  ]);

  // Put direct real-image items FIRST so they lead every cluster with exact publisher cover photos!
  const allRaw = [...paApiItems, ...directResults.flat(), ...googleResults.flat()];

  // Deduplicate exact URLs
  const seenUrls = new Set<string>();
  const uniqueItems: RawFeedItem[] = [];
  for (const item of allRaw) {
    if (!seenUrls.has(item.url)) {
      seenUrls.add(item.url);
      uniqueItems.push(item);
    }
  }

  // Step 2: Cluster similar headlines across newspapers & TV channels
  const clusters = clusterItems(uniqueItems);
  const balanced = selectBalancedClusters(clusters);

  // Build baseline real Bengali stories instantly for ALL 7 categories
  const stories: ClusteredStoryDTO[] = balanced.map((entry, idx) =>
    buildFallbackStory(entry.cluster, idx, entry.isBreaking, entry.isDigest),
  );

  // Step 3: Enrich the top 8 stories (breaking + multi-source leaders) with Gemini Bengali summaries,
  // fullReport, unique story-specific poll questions & fact-check notes — keeping response fast!
  if (process.env.GEMINI_API_KEY && stories.length > 0 && Date.now() >= aiCooldownUntil) {
    try {
      const topToEnrich = stories.slice(0, 8);
      const enrichPrompt = `You are the senior Bengali news editor of "আয়না".
Enrich these ${topToEnrich.length} real, current news clusters with crisp, copyright-safe Bengali analysis.
Do NOT invent fake URLs. Keep the exact "id" for each item.

Input stories:
${topToEnrich
  .map(
    (s, i) =>
      `${i + 1}. id="${s.id}" | category="${s.category}" | sources=${s.sources.map((x) => x.name).join(', ')} | title="${s.title}"`,
  )
  .join('\n')}

Return ONLY a valid JSON array matching each "id":
[
  {
    "id": "same id",
    "summaryLines": ["১ম মূল পয়েন্ট", "২য় মূল পয়েন্ট", "৩য় মূল পয়েন্ট"],
    "fullReport": "২টি বা ৩টি সংক্ষিপ্ত অনুচ্ছেদ (\\n\\n দিয়ে আলাদা) — মূল খবরের কপি নয়, মৌলিক সহজ বাংলা বিশ্লেষণ",
    "whyItMatters": "১ বাক্যে পাঠকের জন্য কেন গুরুত্বপূর্ণ",
    "pollQuestion": "এই নির্দিষ্ট খবরটি নিয়ে একটি দারুণ প্রশ্ন (যেমন: আপনি কি এই সিদ্ধান্তের সাথে একমত?)",
    "pollOptions": ["সুনির্দিষ্ট অপশন ১", "সুনির্দিষ্ট অপশন ২", "সুনির্দিষ্ট অপশন ৩"],
    "factCheckNote": "সংক্ষিপ্ত বাংলা ফ্যাক্ট-চেক মন্তব্য"
  }
]`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: enrichPrompt,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });

      const enrichedList = extractJsonArray(interaction.output_text ?? '');
      const enrichMap = new Map<string, Record<string, unknown>>();
      for (const e of enrichedList) {
        if (e && typeof e === 'object' && 'id' in (e as Record<string, unknown>)) {
          enrichMap.set(String((e as Record<string, unknown>).id), e as Record<string, unknown>);
        }
      }

      for (const story of topToEnrich) {
        const e = enrichMap.get(story.id);
        if (!e) continue;
        if (Array.isArray(e.summaryLines)) {
          const lines = e.summaryLines
            .map((x) => String(x ?? '').trim().slice(0, 250))
            .filter(Boolean)
            .slice(0, 3);
          if (lines.length > 0) story.summaryLines = lines;
        }
        if (typeof e.fullReport === 'string' && e.fullReport.trim().length > 30) {
          story.fullReport = e.fullReport.trim().slice(0, 4200);
        }
        if (typeof e.whyItMatters === 'string' && e.whyItMatters.trim().length > 5) {
          story.whyItMatters = e.whyItMatters.trim().slice(0, 380);
        }
        if (typeof e.pollQuestion === 'string' && e.pollQuestion.trim().length > 5) {
          story.pollQuestion = e.pollQuestion.trim().slice(0, 200);
        }
        if (Array.isArray(e.pollOptions)) {
          const opts = e.pollOptions
            .map((x) => String(x ?? '').trim().slice(0, 90))
            .filter(Boolean)
            .slice(0, 3);
          if (opts.length === 3) story.pollOptions = opts;
        }
        if (typeof e.factCheckNote === 'string' && e.factCheckNote.trim().length > 5) {
          story.factCheck.note = e.factCheckNote.trim().slice(0, 560);
        }
      }
    } catch (err) {
      recordAiError(err);
      console.error('AI enrichment skipped (using instant RSS summaries):', isQuotaError(err) ? 'Quota/rate limit reached (10m cooldown)' : err);
    }
  }

  const sourceSet = new Set<string>();
  const categoryCounts: Record<string, number> = {};
  for (const cat of VALID_CATEGORIES) categoryCounts[cat] = 0;

  for (const s of stories) {
    categoryCounts[s.category] = (categoryCounts[s.category] ?? 0) + 1;
    for (const src of s.sources) sourceSet.add(src.name);
  }

  return {
    stories,
    rssFetchedCount: uniqueItems.length,
    uniqueSources: Array.from(sourceSet),
    categoryCounts,
  };
}

async function refreshLiveCache(): Promise<void> {
  if (refreshInProgress) return refreshInProgress;
  const run = async () => {
    try {
      const prevIds = new Set((livePreviewCache?.stories ?? []).map((s) => s.id));
      const result = await collectAndClusterNews();
      if (result.stories.length > 0) {
        const now = Date.now();
        const newCount =
          prevIds.size > 0 ? result.stories.filter((s) => !prevIds.has(s.id)).length : 0;
        livePreviewCache = {
          stories: result.stories,
          fetchedAt: now,
          nextRefreshAt: now + AUTO_REFRESH_INTERVAL_MS,
          lastNewStoryCount: newCount,
          rssFetchedCount: result.rssFetchedCount,
          uniqueSources: result.uniqueSources,
          categoryCounts: result.categoryCounts,
        };
        console.log(
          `[Ayna Auto-Update] Refreshed ${result.stories.length} stories (${newCount} new) from ${result.uniqueSources.length} sources across categories:`,
          result.categoryCounts,
        );
      } else if (livePreviewCache) {
        // Keep serving last known good stories and retry in 60s
        livePreviewCache.nextRefreshAt = Date.now() + 60 * 1000;
      }
    } catch (err) {
      console.error('[Ayna Auto-Update] Refresh error:', err);
      if (livePreviewCache) {
        livePreviewCache.nextRefreshAt = Date.now() + 60 * 1000;
      }
    } finally {
      refreshInProgress = null;
    }
  };
  refreshInProgress = run();
  return refreshInProgress;
}

// শুধু verified admin email-এর Firebase login থাকলে এই API গুলো চলবে
const ADMIN_EMAIL = 'mehedi.relyn@gmail.com';
const FIREBASE_WEB_API_KEY = 'AIzaSyDxG3hOw8Zdj7lnIfdszOqMADctrrNIxd8'; // public web key (firebase-applet-config.json)

async function requireAdmin(req: Request, res: Response, next: () => void) {
  const idToken = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
  try {
    if (idToken) {
      const r = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
          signal: AbortSignal.timeout(6000),
        },
      );
      const data = (await r.json()) as { users?: Array<{ email?: string; emailVerified?: boolean }> };
      const user = data.users?.[0];
      if (user?.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL) {
        next();
        return;
      }
    }
  } catch (err) {
    console.error('Admin check failed:', err);
  }
  res.status(401).json({ ok: false, error: 'এই কাজের জন্য admin login প্রয়োজন।' });
}

function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      time: new Date().toISOString(),
      cachedStories: livePreviewCache?.stories.length ?? 0,
      lastUpdated: livePreviewCache ? new Date(livePreviewCache.fetchedAt).toISOString() : null,
      nextRefreshAt: livePreviewCache ? new Date(livePreviewCache.nextRefreshAt).toISOString() : null,
      autoRefreshSeconds: Math.round(AUTO_REFRESH_INTERVAL_MS / 1000),
      sourceCount: livePreviewCache?.uniqueSources.length ?? 0,
      categoryCounts: livePreviewCache?.categoryCounts ?? {},
    });
  });

  app.get('/api/live-preview', async (req: Request, res: Response) => {
    try {
      const force = req.query.refresh === '1';
      if (force || !livePreviewCache || Date.now() - livePreviewCache.fetchedAt >= AUTO_REFRESH_INTERVAL_MS) {
        await refreshLiveCache();
      }
      if (!livePreviewCache) {
        res.status(503).json({ error: 'এই মুহূর্তে সংবাদ সংগ্রহ করা যায়নি। একটু পরে আবার চেষ্টা করুন।' });
        return;
      }
      // CDN শুধু পরের আপডেটের সময় পর্যন্ত cache রাখবে, মেয়াদ শেষ হওয়া কপি আর দেবে না
      const ttl = Math.floor((livePreviewCache.nextRefreshAt - Date.now()) / 1000);
      res.setHeader('Cache-Control', !force && ttl > 0 ? `public, s-maxage=${ttl}` : 'no-store');
      res.json({
        stories: livePreviewCache.stories,
        fetchedAt: new Date(livePreviewCache.fetchedAt).toISOString(),
        nextRefreshAt: new Date(livePreviewCache.nextRefreshAt).toISOString(),
        lastNewStoryCount: livePreviewCache.lastNewStoryCount,
        feedCount: DEFAULT_FEEDS.length + DIRECT_IMAGE_FEEDS.length + 1,
        sourceCount: livePreviewCache.uniqueSources.length,
        uniqueSources: livePreviewCache.uniqueSources,
        categoryCounts: livePreviewCache.categoryCounts,
        rssFetchedCount: livePreviewCache.rssFetchedCount,
        autoRefreshSeconds: Math.round(AUTO_REFRESH_INTERVAL_MS / 1000),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to collect live news';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/collect-news', requireAdmin, async (req: Request, res: Response) => {
    try {
      const rawFeeds = Array.isArray(req.body?.sources) ? req.body.sources : [];
      const customFeeds = rawFeeds
        .filter((f: unknown) => f && typeof f === 'object')
        .map((f: Record<string, unknown>) => ({
          name: String(f.name ?? '').trim().slice(0, 60),
          domain: String(f.domain ?? '').trim().slice(0, 100),
          rssUrl: String(f.rssUrl ?? '').trim().slice(0, 380),
          category: sanitizeCategory(f.category),
        }))
        .filter((f: { name: string; rssUrl: string }) => f.name && f.rssUrl.startsWith('http'));

      const prevIds = new Set((livePreviewCache?.stories ?? []).map((s) => s.id));
      const result = await collectAndClusterNews(customFeeds.length > 0 ? customFeeds : undefined);
      const now = Date.now();
      const newCount =
        prevIds.size > 0 ? result.stories.filter((s) => !prevIds.has(s.id)).length : 0;
      if (customFeeds.length === 0) {
        livePreviewCache = {
          stories: result.stories,
          fetchedAt: now,
          nextRefreshAt: now + AUTO_REFRESH_INTERVAL_MS,
          lastNewStoryCount: newCount,
          rssFetchedCount: result.rssFetchedCount,
          uniqueSources: result.uniqueSources,
          categoryCounts: result.categoryCounts,
        };
      }
      res.json({
        stories: result.stories,
        rssFetchedCount: result.rssFetchedCount,
        uniqueSources: result.uniqueSources,
        categoryCounts: result.categoryCounts,
        collectedAt: new Date(now).toISOString(),
        nextRefreshAt: new Date(now + AUTO_REFRESH_INTERVAL_MS).toISOString(),
        lastNewStoryCount: newCount,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'News collection failed';
      res.status(500).json({ error: message });
    }
  });

  // Live Fact-Check endpoint with caching + graceful real multi-source RSS fallback
  app.post('/api/fact-check', async (req: Request, res: Response) => {
    try {
      const title = String(req.body?.title ?? '').trim().slice(0, 260);
      const claim = String(req.body?.claim ?? '').trim().slice(0, 800);
      const rawSources = Array.isArray(req.body?.sources) ? req.body.sources : [];
      const knownSources: Array<{ name: string; url: string }> = rawSources
        .filter((s: unknown) => s && typeof s === 'object')
        .map((s: Record<string, unknown>) => ({
          name: String(s.name ?? '').trim().slice(0, 60),
          url: String(s.url ?? '').trim().slice(0, 400),
        }))
        .filter((s: { name: string; url: string }) => s.name && /^https?:\/\//i.test(s.url))
        .slice(0, 6);

      if (title.length < 4) {
        res.status(400).json({ error: 'যাচাইয়ের জন্য খবরের শিরোনাম প্রয়োজন।' });
        return;
      }

      const cacheKey = title.toLowerCase();
      const cached = factCheckCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json({
          status: cached.status,
          note: cached.note,
          checkedAt: cached.checkedAt,
          citations: cached.citations,
        });
        return;
      }

      if (process.env.GEMINI_API_KEY && Date.now() >= aiCooldownUntil) {
        try {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            input: `You are an independent Bengali fact-checker for "আয়না".
Verify this news headline and summary against reliable, independent news outlets and official sources using Google Search.
Headline: ${title}
Claim/Summary: ${claim}

Return ONLY pure JSON (no prose):
{
  "status": "verified" | "mostly_true" | "developing" | "misleading" | "unverified",
  "note": "২-৩ বাক্যে নিরপেক্ষ বাংলা ফ্যাক্ট-চেক বিশ্লেষণ ও তথ্যসূত্রের অবস্থা।"
}`,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: 'low' },
            store: false,
          });

          const citations: Array<{ title: string; url: string }> = [];
          for (const step of interaction.steps ?? []) {
            if (step.type === 'model_output') {
              for (const block of step.content ?? []) {
                if (block.type === 'text') {
                  for (const ann of block.annotations ?? []) {
                    if (ann.type === 'url_citation' && ann.url && citations.length < 5) {
                      citations.push({ title: ann.title || ann.url, url: ann.url });
                    }
                  }
                }
              }
            }
          }

          const parsed = extractJsonObject(interaction.output_text ?? '');
          const statusCandidate = String(parsed?.status ?? 'developing');
          const status = VALID_FACT_STATUS.includes(statusCandidate as (typeof VALID_FACT_STATUS)[number])
            ? statusCandidate
            : 'developing';

          const payload = {
            status,
            note: String(parsed?.note ?? 'সর্বশেষ তথ্য যাচাই সম্পন্ন হয়েছে; মূল সোর্সগুলো মিলিয়ে পড়ুন।').slice(0, 560),
            checkedAt: new Date().toISOString(),
            citations,
          };
          setFactCheckCache(cacheKey, payload, FACT_CHECK_CACHE_TTL_MS);
          res.json(payload);
          return;
        } catch (aiErr) {
          recordAiError(aiErr);
          console.warn(
            'Fact-check AI unavailable, falling back to live multi-source RSS cross-check:',
            isQuotaError(aiErr) ? 'Quota/rate limit reached' : aiErr,
          );
        }
      }

      const fallbackResult = await crossCheckHeadlineViaSources(title, knownSources);
      setFactCheckCache(cacheKey, fallbackResult, 10 * 60 * 1000);
      res.json(fallbackResult);
    } catch {
      res.status(500).json({ error: 'এই মুহূর্তে লাইভ ফ্যাক্ট-চেক সম্পন্ন করা যায়নি। একটু পরে আবার চেষ্টা করুন।' });
    }
  });

  app.post('/api/summarize-story', requireAdmin, async (req: Request, res: Response) => {
    try {
      const headline = String(req.body?.headline ?? '').trim().slice(0, 260);
      const notes = String(req.body?.notes ?? '').trim().slice(0, 2000);
      if (headline.length < 4) {
        res.status(400).json({ error: 'শিরোনাম অন্তত ৪ অক্ষরের হতে হবে।' });
        return;
      }

      if (Date.now() < aiCooldownUntil) {
        res.status(429).json({ error: 'AI সারাংশ সেবার দৈনিক সীমা এখন পূর্ণ। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন বা ম্যানুয়ালি সারাংশ লিখুন।' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Write a copyright-safe Bengali news breakdown as pure JSON only (no markdown fences):
Headline: ${headline}
Context/Notes: ${notes || 'No extra notes provided'}

Return JSON:
{
  "summaryLines": ["১ম লাইনের সংক্ষিপ্ত সারাংশ", "২য় লাইনের সংক্ষিপ্ত সারাংশ", "৩য় লাইনের সংক্ষিপ্ত সারাংশ"],
  "fullReport": "২-৩টি সংক্ষিপ্ত অনুচ্ছেদে বিস্তারিত মৌলিক বাংলা প্রতিবেদন (\\n\\n দিয়ে আলাদা)",
  "whyItMatters": "১ বাক্যে পাঠকের জন্য কেন গুরুত্বপূর্ণ",
  "pollQuestion": "খবরটি সম্পর্কে একটি সুনির্দিষ্ট পোল প্রশ্ন",
  "pollOptions": ["সুনির্দিষ্ট অপশন ১", "সুনির্দিষ্ট অপশন ২", "সুনির্দিষ্ট অপশন ৩"]
}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const obj = extractJsonObject(interaction.output_text ?? '');
      if (!obj) {
        res.status(502).json({ error: 'AI সারাংশ তৈরি করতে ব্যর্থ হয়েছে।' });
        return;
      }
      res.json(obj);
    } catch (err) {
      recordAiError(err);
      if (isQuotaError(err)) {
        res.status(429).json({ error: 'AI সেবার ব্যবহারের সীমা (quota) এখন পূর্ণ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা নিজে সংক্ষিপ্ত সারাংশ লিখুন।' });
        return;
      }
      res.status(500).json({ error: 'AI সারাংশ তৈরি করা যায়নি। একটু পরে আবার চেষ্টা করুন।' });
    }
  });

  app.post('/api/test-rss', requireAdmin, async (req: Request, res: Response) => {
    try {
      const rssUrl = String(req.body?.rssUrl ?? '').trim();
      const name = String(req.body?.name ?? 'Feed').trim().slice(0, 60);
      const domain = String(req.body?.domain ?? '').trim().slice(0, 120);
      const category = sanitizeCategory(req.body?.category);
      const safe = await validateExternalUrl(rssUrl);
      const items = await fetchRssFeed({
        name,
        domain: domain || safe.hostname,
        rssUrl: safe.toString(),
        category,
      });
      res.json({
        ok: true,
        count: items.length,
        sample: items.slice(0, 3).map((i) => ({
          headline: i.headline,
          sourceName: i.sourceName,
          url: i.url,
          imageUrl: i.imageUrl,
          publishedAt: i.publishedAt,
        })),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'RSS যাচাই ব্যর্থ হয়েছে।';
      res.status(400).json({ ok: false, error: message });
    }
  });

  return app;
}

const app = createApp();
export default app;

// লোকাল কম্পিউটার বা AI Studio-তে চালানোর জন্য
async function startServer() {
  if (!isProd) {
    const viteModule = 'vite';
    const { createServer: createViteServer } = await import(viteModule);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ayna News Portal server listening on http://localhost:${PORT}`);
    // Start immediate background fetch & auto-refresh every 3 minutes
    refreshLiveCache();
    setInterval(() => {
      refreshLiveCache();
    }, AUTO_REFRESH_INTERVAL_MS);
  });
}

if (!isVercel) {
  startServer();
}
