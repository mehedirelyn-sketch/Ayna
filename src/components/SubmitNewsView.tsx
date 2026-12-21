import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  BD_DISTRICT_SUGGESTIONS,
  BD_DIVISIONS,
  CATEGORIES,
  CATEGORY_LABELS,
  EDITORIAL_IMAGES,
  getSafeImageForCategory,
  SUBMISSION_STATUS_LABELS,
  toBengaliNumber,
} from '../lib/constants';
import {
  deleteSubmissionById,
  fetchMySubmissions,
  submitLocalNews,
} from '../lib/firestoreService';
import type { NewsCategory, NewsSubmission } from '../types/news';

interface SubmitNewsViewProps {
  user: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    displayName: string | null;
  } | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'error') => void;
}

export function SubmitNewsView({ user, onSignIn, onSignOut, onNotify }: SubmitNewsViewProps) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [category, setCategory] = useState<NewsCategory>('national');
  const [division, setDivision] = useState<string>('ঢাকা');
  const [district, setDistrict] = useState<string>('ঢাকা');
  const [locationText, setLocationText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [reporterName, setReporterName] = useState(user?.displayName || '');
  const [submitting, setSubmitting] = useState(false);

  const [mySubmissions, setMySubmissions] = useState<NewsSubmission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);

  useEffect(() => {
    if (user?.displayName && !reporterName) {
      setReporterName(user.displayName);
    }
  }, [user, reporterName]);

  const loadMine = useCallback(async () => {
    if (!user?.emailVerified) {
      setMySubmissions([]);
      return;
    }
    setLoadingSubs(true);
    try {
      const list = await fetchMySubmissions(user.uid);
      setMySubmissions(list);
    } catch {
      // Quietly handle initial empty/loading state
    } finally {
      setLoadingSubs(false);
    }
  }, [user]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) {
      onNotify('শিরোনাম অন্তত ৪ অক্ষরের হতে হবে।', 'error');
      return;
    }
    if (details.trim().length < 20) {
      onNotify('সংবাদের বিস্তারিত অন্তত ২০ অক্ষরে লিখুন।', 'error');
      return;
    }
    if (district.trim().length < 2) {
      onNotify('অনুগ্রহ করে আপনার জেলার নাম লিখুন।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await submitLocalNews({
        title,
        summary,
        details,
        category,
        division,
        district,
        locationText,
        imageUrl: imageUrl.trim() || getSafeImageForCategory(category),
        videoUrl,
        sourceUrl,
        reporterName: reporterName.trim() || user?.displayName || 'স্থানীয় প্রতিনিধি',
      });
      setTitle('');
      setSummary('');
      setDetails('');
      setLocationText('');
      setImageUrl('');
      setVideoUrl('');
      setSourceUrl('');
      onNotify('আপনার এলাকার খবর জমা হয়েছে! অ্যাডমিন অনুমোদন করলেই পোর্টালে প্রকাশিত হবে।');
      await loadMine();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'খবর জমা দেওয়া যায়নি।', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (sub: NewsSubmission) => {
    try {
      await deleteSubmissionById(sub.id);
      setMySubmissions((prev) => prev.filter((item) => item.id !== sub.id));
      onNotify('খবরটি প্রত্যাহার করা হয়েছে।');
    } catch {
      onNotify('প্রত্যাহার করা যায়নি।', 'error');
    }
  };

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 space-y-6">
        <div className="border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-8 sm:p-10 space-y-5 text-center">
          <MapPin className="w-8 h-8 mx-auto text-[#9A3412] dark:text-orange-400" />
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
            আপনার এলাকার খবর পাঠান
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-lg mx-auto">
            যেকোনো পাঠক গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করে নিজের জেলা, উপজেলা বা এলাকার গুরুত্বপূর্ণ খবর, ছবি ও ভিডিও লিংক এখানে জমা দিতে পারবেন। আয়নার অ্যাডমিন প্যানেল থেকে যাচাই ও অনুমোদনের পর আপনার নামসহ খবরটি মূল পোর্টালে প্রকাশিত হবে।
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center justify-center px-6 py-2.5 text-sm font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] transition-colors cursor-pointer"
            >
              গুগল দিয়ে অ্যাকাউন্ট খুলুন / সাইন ইন
            </button>
          </div>
          <div className="pt-5 border-t border-[#E7E2D8] dark:border-[#2E2C28] grid grid-cols-1 sm:grid-cols-3 gap-4 text-left text-xs text-stone-600 dark:text-stone-400">
            <div>
              <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9] mb-1">১. তথ্য জমা দিন</p>
              <p>এলাকা, শিরোনাম, বিস্তারিত বিবরণ ও প্রয়োজনে ছবি বা ভিডিও লিংক দিন।</p>
            </div>
            <div>
              <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9] mb-1">২. অ্যাডমিন যাচাই</p>
              <p>গুজব রোধে প্রতিটি স্থানীয় খবর অ্যাডমিন প্যানেলে যাচাই করা হয়।</p>
            </div>
            <div>
              <p className="font-semibold text-[#1C1917] dark:text-[#F2EFE9] mb-1">৩. প্রকাশ ও ক্রেডিট</p>
              <p>অনুমোদনের সাথে সাথেই আপনার নাম ও জেলার নামসহ পোর্টালে প্রকাশিত হয়।</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const districtOptions = BD_DISTRICT_SUGGESTIONS[division] ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#E7E2D8] dark:border-[#2E2C28] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A3412] dark:text-orange-400">
            স্থানীয় সংবাদদাতা ডেস্ক · {user.displayName || user.email}
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1C1917] dark:text-[#F2EFE9]">
            আপনার এলাকার খবর পাঠান
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            জমা দেওয়া প্রতিটি খবর অ্যাডমিন প্যানেল থেকে যাচাই ও অনুমোদনের পর মূল পোর্টালে প্রকাশিত হবে।
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2 text-xs font-semibold border border-[#D6CEBE] dark:border-[#2E2C28] hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer self-start sm:self-auto"
        >
          সাইন আউট
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-6 space-y-5"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              খবরের শিরোনাম *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={240}
              required
              placeholder="উদাহরণ: নরসিংদীতে নতুন সেতুর নির্মাণকাজ দ্রুত শেষ করার দাবি"
              className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                বিভাগ *
              </label>
              <select
                value={division}
                onChange={(e) => {
                  const nextDiv = e.target.value;
                  setDivision(nextDiv);
                  const first = BD_DISTRICT_SUGGESTIONS[nextDiv]?.[0];
                  if (first) setDistrict(first);
                }}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
              >
                {BD_DIVISIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                জেলা *
              </label>
              <input
                list="bd-districts"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                maxLength={80}
                required
                placeholder="জেলার নাম"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
              />
              <datalist id="bd-districts">
                {districtOptions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                ক্যাটাগরি *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NewsCategory)}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                উপজেলা / নির্দিষ্ট এলাকা
              </label>
              <input
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                maxLength={140}
                placeholder="যেমন: সদর, পলাশ বা রেলগেট বাজার"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                আপনার নাম (ক্রেডিটের জন্য) *
              </label>
              <input
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                maxLength={80}
                required
                placeholder="যেমন: মেহেদী হাসান"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              সংক্ষিপ্ত সারাংশ (ঐচ্ছিক, ১-২ লাইন)
            </label>
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              maxLength={400}
              placeholder="খবরটির মূল কথা এক লাইনে লিখুন..."
              className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              বিস্তারিত সংবাদ *
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={6}
              maxLength={4000}
              required
              placeholder="কী ঘটেছে, কখন ঘটেছে, কারা জড়িত ও স্থানীয় মানুষের প্রতিক্রিয়া স্পষ্টভাবে লিখুন..."
              className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm leading-relaxed focus:outline-none focus:border-[#9A3412]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                ছবির লিংক (ঐচ্ছিক)
              </label>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={500}
                placeholder="https://... (ফাঁকা রাখলে ক্যাটাগরির ছবি যুক্ত হবে)"
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                ছবির প্রিসেট বেছে নিন
              </label>
              <select
                value={imageUrl.startsWith('/src/assets/') ? imageUrl : ''}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] px-3 py-2 text-sm"
              >
                <option value="">স্বয়ংক্রিয় ক্যাটাগরি ছবি</option>
                <option value={EDITORIAL_IMAGES.heroDhaka}>জাতীয় ও ঢাকা</option>
                <option value={EDITORIAL_IMAGES.politicsParliament}>রাজনীতি ও সংসদ</option>
                <option value={EDITORIAL_IMAGES.economyPort}>অর্থনীতি ও বাজার</option>
                <option value={EDITORIAL_IMAGES.techInnovation}>প্রযুক্তি</option>
                <option value={EDITORIAL_IMAGES.sportsCricket}>খেলাধুলা</option>
                <option value={EDITORIAL_IMAGES.entertainmentCinema}>বিনোদন</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                YouTube / Facebook ভিডিও লিংক (ঐচ্ছিক)
              </label>
              <input
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                maxLength={480}
                placeholder="https://youtube.com/... বা https://facebook.com/..."
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                প্রমাণ / সূত্রের লিংক (ঐচ্ছিক)
              </label>
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                maxLength={480}
                placeholder="https://..."
                className="w-full border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-[#9A3412]"
              />
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 border border-[#E7E2D8] dark:border-[#2E2C28] bg-[#FBF9F5] dark:bg-[#151412] text-xs text-stone-600 dark:text-stone-400">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              সত্য ও যাচাইযোগ্য তথ্যই জমা দিন। আপনার ইমেইল কখনোই প্রকাশ্যে দেখানো হবে না; অনুমোদিত হলে কেবল আপনার দেওয়া নাম ও জেলা ক্রেডিট হিসেবে দেখানো হবে।
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 w-full py-3 text-sm font-semibold bg-[#9A3412] text-white hover:bg-[#7C2D12] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'জমা হচ্ছে...' : 'অ্যাডমিন যাচাইয়ের জন্য জমা দিন'}
          </button>
        </form>

        {/* User's Submitted News Status List */}
        <section className="lg:col-span-5 border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-6 space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#E7E2D8] dark:border-[#2E2C28] pb-2.5">
            <h2 className="font-editorial text-xl font-bold">আমার পাঠানো খবর</h2>
            <span className="text-xs text-stone-500 tabular-nums">
              {toBengaliNumber(mySubmissions.length)}টি
            </span>
          </div>

          {loadingSubs ? (
            <p className="text-xs text-stone-500 py-4">লোড হচ্ছে...</p>
          ) : mySubmissions.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400 py-6 leading-relaxed">
              আপনি এখনো কোনো এলাকার খবর পাঠাননি। বাম পাশের ফর্মটি পূরণ করে জমা দিলে এখানে অনুমোদনের অবস্থা দেখতে পারবেন।
            </p>
          ) : (
            <div className="divide-y divide-[#E7E2D8] dark:divide-[#2E2C28]">
              {mySubmissions.map((sub) => {
                const stMeta = SUBMISSION_STATUS_LABELS[sub.status];
                return (
                  <article key={sub.id} className="py-4 first:pt-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className={`inline-flex items-center gap-1 font-semibold ${stMeta.colorClass}`}>
                        {sub.status === 'approved' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : sub.status === 'rejected' ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {stMeta.label}
                      </span>
                      <span className="text-stone-500">
                        {CATEGORY_LABELS[sub.category]}
                      </span>
                    </div>

                    <h3 className="font-semibold text-sm leading-snug text-[#1C1917] dark:text-[#F2EFE9]">
                      {sub.title}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {sub.locationText ? `${sub.locationText}, ` : ''}
                      {sub.district}, {sub.division}
                    </p>

                    {sub.reviewNote && (
                      <p className="text-xs p-2.5 bg-[#FBF9F5] dark:bg-[#151412] border border-[#E7E2D8] dark:border-[#2E2C28] text-stone-600 dark:text-stone-300">
                        অ্যাডমিন মন্তব্য: {sub.reviewNote}
                      </p>
                    )}

                    {sub.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleWithdraw(sub)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer pt-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        প্রত্যাহার করুন
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
