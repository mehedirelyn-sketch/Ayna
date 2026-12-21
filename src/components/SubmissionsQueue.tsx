import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Play,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  getSafeImageForCategory,
  sanitizeExternalUrl,
  SUBMISSION_STATUS_LABELS,
  toBengaliNumber,
} from '../lib/constants';
import {
  approveSubmissionAtomic,
  deleteSubmissionById,
  rejectSubmission,
} from '../lib/firestoreService';
import type { NewsSubmission, SubmissionStatus } from '../types/news';

interface SubmissionsQueueProps {
  submissions: NewsSubmission[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'error') => void;
}

export function SubmissionsQueue({ submissions, onRefresh, onNotify }: SubmissionsQueueProps) {
  const [filter, setFilter] = useState<'all' | SubmissionStatus>('pending');
  const [busyId, setBusyId] = useState<string>('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [breakFlags, setBreakFlags] = useState<Record<string, boolean>>({});
  const [pinFlags, setPinFlags] = useState<Record<string, boolean>>({});

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;
  const approvedCount = submissions.filter((s) => s.status === 'approved').length;
  const rejectedCount = submissions.filter((s) => s.status === 'rejected').length;

  const visible = filter === 'all' ? submissions : submissions.filter((s) => s.status === filter);

  const handleApprove = async (sub: NewsSubmission) => {
    setBusyId(sub.id);
    try {
      await approveSubmissionAtomic(sub, {
        isBreaking: Boolean(breakFlags[sub.id]),
        isPinned: Boolean(pinFlags[sub.id]),
        reviewNote: notes[sub.id] || '',
      });
      onNotify(`"${sub.title}" অনুমোদিত হয়ে পোর্টালে প্রকাশিত হয়েছে!`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'অনুমোদন ব্যর্থ হয়েছে।', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleReject = async (sub: NewsSubmission) => {
    setBusyId(sub.id);
    try {
      await rejectSubmission(sub.id, notes[sub.id] || '');
      onNotify('জমা দেওয়া খবরটি বাতিল করা হয়েছে।');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'বাতিল করা যায়নি।', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (sub: NewsSubmission) => {
    setBusyId(sub.id);
    try {
      await deleteSubmissionById(sub.id);
      onNotify('রেকর্ডটি মুছে ফেলা হয়েছে।');
      await onRefresh();
    } catch {
      onNotify('মুছে ফেলা যায়নি।', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: 'pending', label: `অপেক্ষমাণ (${toBengaliNumber(pendingCount)})` },
              { id: 'approved', label: `অনুমোদিত (${toBengaliNumber(approvedCount)})` },
              { id: 'rejected', label: `বাতিল (${toBengaliNumber(rejectedCount)})` },
              { id: 'all', label: `সব (${toBengaliNumber(submissions.length)})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 font-semibold border transition-colors cursor-pointer tabular-nums ${
                filter === f.id
                  ? 'bg-[#1C1917] text-[#FBF9F5] border-[#1C1917] dark:bg-[#F2EFE9] dark:text-[#111110]'
                  : 'border-[#E7E2D8] dark:border-[#2E2C28] text-stone-700 dark:text-stone-300 hover:border-[#9A3412]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-8 text-center text-sm text-stone-500 dark:text-stone-400">
          {filter === 'pending'
            ? 'এই মুহূর্তে অনুমোদনের জন্য কোনো নতুন এলাকার খবর অপেক্ষমাণ নেই।'
            : 'এই তালিকায় কোনো খবর পাওয়া যায়নি।'}
        </div>
      ) : (
        <div className="space-y-5">
          {visible.map((sub) => {
            const stMeta = SUBMISSION_STATUS_LABELS[sub.status];
            const isBusy = busyId === sub.id;
            const img = sub.imageUrl || getSafeImageForCategory(sub.category);

            return (
              <article
                key={sub.id}
                className="border border-[#E7E2D8] dark:border-[#2E2C28] bg-white dark:bg-[#1A1917] p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row gap-5">
                  <img
                    src={img}
                    alt={sub.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = getSafeImageForCategory(sub.category);
                    }}
                    className="w-full md:w-48 h-32 object-cover shrink-0 border border-[#E7E2D8] dark:border-[#2E2C28]"
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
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
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#9A3412] dark:text-orange-400">
                        {CATEGORY_LABELS[sub.category]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300">
                        <MapPin className="w-3 h-3" />
                        {sub.locationText ? `${sub.locationText}, ` : ''}
                        {sub.district}, {sub.division}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-stone-500">প্রতিনিধি: {sub.reporterName}</span>
                    </div>

                    <h3 className="font-editorial text-xl font-bold leading-snug text-[#1C1917] dark:text-[#F2EFE9]">
                      {sub.title}
                    </h3>
                    {sub.summary && (
                      <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
                        {sub.summary}
                      </p>
                    )}
                    <p className="text-sm text-stone-600 dark:text-stone-400 whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto">
                      {sub.details}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                      {sub.videoUrl && (
                        <a
                          href={sanitizeExternalUrl(sub.videoUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400 hover:underline"
                        >
                          <Play className="w-3.5 h-3.5" />
                          ভিডিও লিংক দেখুন
                        </a>
                      )}
                      {sub.sourceUrl && (
                        <a
                          href={sanitizeExternalUrl(sub.sourceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#9A3412] dark:text-orange-400 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          সূত্রের লিংক
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {sub.status === 'pending' ? (
                  <div className="pt-4 border-t border-[#E7E2D8] dark:border-[#2E2C28] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        value={notes[sub.id] || ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                        maxLength={400}
                        placeholder="অ্যাডমিন মন্তব্য (ঐচ্ছিক — বাতিলের কারণ বা ফ্যাক্ট-চেক নোট)"
                        className="flex-1 border border-[#D6CEBE] dark:border-[#2E2C28] bg-transparent px-3 py-1.5 text-xs focus:outline-none focus:border-[#9A3412]"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs text-stone-700 dark:text-stone-300 cursor-pointer whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={Boolean(breakFlags[sub.id])}
                          onChange={(e) =>
                            setBreakFlags((prev) => ({ ...prev, [sub.id]: e.target.checked }))
                          }
                        />
                        ব্রেকিং হিসেবে দিন
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-stone-700 dark:text-stone-300 cursor-pointer whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={Boolean(pinFlags[sub.id])}
                          onChange={(e) =>
                            setPinFlags((prev) => ({ ...prev, [sub.id]: e.target.checked }))
                          }
                        />
                        শীর্ষে পিন
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(sub)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBusy ? 'কাজ চলছে...' : 'অনুমোদন ও প্রকাশ করুন'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReject(sub)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        বাতিল করুন
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(sub)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs text-stone-500 hover:text-red-700 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        মুছুন
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[#E7E2D8] dark:border-[#2E2C28] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                    <span>
                      {sub.reviewNote ? `মন্তব্য: ${sub.reviewNote}` : 'পর্যালোচনা সম্পন্ন'}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(sub)}
                      className="inline-flex items-center gap-1 text-stone-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      তালিকা থেকে মুছুন
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
