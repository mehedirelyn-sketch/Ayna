export type NewsCategory =
  | 'national'
  | 'politics'
  | 'economy'
  | 'tech'
  | 'international'
  | 'sports'
  | 'entertainment';

export type VerificationStatus = 'verified_multi' | 'developing' | 'single_source';

export type FactCheckStatus = 'verified' | 'mostly_true' | 'developing' | 'misleading' | 'unverified';

export type ReactionKey = 'like' | 'love' | 'shock' | 'sad' | 'angry';

export type PollOptionKey = 'opt0' | 'opt1' | 'opt2';

export type BannerSlot = 'header' | 'in-feed' | 'sidebar';

export interface StorySource {
  name: string;
  headline: string;
  url: string;
  publishedAt: string;
}

export interface VideoLink {
  platform: 'youtube' | 'facebook' | 'other';
  title: string;
  url: string;
}

export interface FactCheckInfo {
  status: FactCheckStatus;
  note: string;
  checkedAt: string;
  citations?: Array<{ title: string; url: string }>;
}

export interface ReactionCounts {
  like: number;
  love: number;
  shock: number;
  sad: number;
  angry: number;
}

export interface PollCounts {
  opt0: number;
  opt1: number;
  opt2: number;
}

export interface NewsStory {
  id: string;
  title: string;
  summaryLines: string[];
  fullReport?: string;
  whyItMatters: string;
  category: NewsCategory;
  sources: StorySource[];
  sourceCount: number;
  verificationStatus: VerificationStatus;
  factCheck?: FactCheckInfo;
  videoLinks?: VideoLink[];
  isBreaking: boolean;
  isPinned: boolean;
  isManual: boolean;
  isDigest: boolean;
  imageUrl: string;
  timelineGroup?: string;
  timelineLabel?: string;
  pollQuestion: string;
  pollOptions: string[];
  pollCounts: PollCounts;
  reactions: ReactionCounts;
  authorId: string;
  publishedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isLiveOnly?: boolean;
}

export interface NewsSourceConfig {
  id: string;
  name: string;
  domain: string;
  rssUrl: string;
  category: NewsCategory;
  enabled: boolean;
  lastSyncedAt: string;
  articleCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SponsorBanner {
  id: string;
  title: string;
  sponsorName: string;
  description: string;
  imageUrl: string;
  targetUrl: string;
  ctaLabel: string;
  slot: BannerSlot;
  startDate: string;
  endDate: string;
  active: boolean;
  views: number;
  clicks: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPreferences {
  uid: string;
  followedCategories: NewsCategory[];
  savedStoryIds: string[];
  darkMode: boolean;
  updatedAt?: unknown;
}

export interface StoryVoteRecord {
  storyId: string;
  userId: string;
  kind: 'reaction' | 'poll';
  choice: ReactionKey | PollOptionKey;
  createdAt?: unknown;
}

export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface NewsSubmission {
  id: string;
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
  reporterUid: string;
  status: SubmissionStatus;
  reviewNote: string;
  publishedStoryId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ActiveView = 'home' | 'for-you' | 'timeline' | 'digest' | 'saved' | 'submit' | 'admin';
