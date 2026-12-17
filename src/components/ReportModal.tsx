import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { useModalHistory } from '../hooks/useModalHistory';
import { submitReport, extractReadableFirestoreError } from '../services/adminService';
import type { ReportReason } from '../types/chat';
import {
  ShieldAlert,
  X,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  MessageSquare,
  User,
} from 'lucide-react';

interface ReportModalProps {
  targetUserId: string;
  targetUserName: string;
  targetUserEmail?: string;
  chatId?: string;
  messageId?: string;
  messageText?: string;
  reportedMessageType?: 'text' | 'image' | 'audio' | 'file';
  onClose: () => void;
}

const RECENT_REPORTS_KEY = 'anomah_recent_reports_v1';
const DAILY_REPORT_TS_PREFIX = 'anomah_daily_reports_v1_';

function hasRecentReport(reportKey: string): boolean {
  try {
    const raw = sessionStorage.getItem(RECENT_REPORTS_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return Array.isArray(list) && list.includes(reportKey);
  } catch {
    return false;
  }
}

function recordRecentReport(reportKey: string) {
  try {
    const raw = sessionStorage.getItem(RECENT_REPORTS_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    const next = Array.isArray(list) ? [...list.filter((k) => k !== reportKey), reportKey].slice(-50) : [reportKey];
    sessionStorage.setItem(RECENT_REPORTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function getDailyReportCount(userId?: string): number {
  if (!userId) return 0;
  try {
    const raw = localStorage.getItem(`${DAILY_REPORT_TS_PREFIX}${userId}`);
    if (!raw) return 0;
    const list = JSON.parse(raw) as number[];
    if (!Array.isArray(list)) return 0;
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return list.filter((ts) => typeof ts === 'number' && ts >= cutoff).length;
  } catch {
    return 0;
  }
}

function recordDailyReportTimestamp(userId?: string) {
  if (!userId) return;
  try {
    const key = `${DAILY_REPORT_TS_PREFIX}${userId}`;
    const raw = localStorage.getItem(key);
    const list = raw ? (JSON.parse(raw) as number[]) : [];
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const recent = Array.isArray(list)
      ? list.filter((ts) => typeof ts === 'number' && ts >= cutoff)
      : [];
    recent.push(Date.now());
    localStorage.setItem(key, JSON.stringify(recent.slice(-100)));
  } catch {
    // ignore storage errors
  }
}

export function ReportModal({
  targetUserId,
  targetUserName,
  targetUserEmail,
  chatId,
  messageId,
  messageText,
  reportedMessageType,
  onClose,
}: ReportModalProps) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const { features } = usePlatform();

  useModalHistory(true, onClose);

  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const isSelfReport = Boolean(user?.userId && user.userId === targetUserId);
  const reportKey = user?.userId
    ? `${user.userId}:${chatId || 'dm'}:${messageId || targetUserId}`
    : '';
  const alreadyReportedRecently = Boolean(reportKey && hasRecentReport(reportKey));
  const dailyReportCount = getDailyReportCount(user?.userId);
  const isDailyLimitReached = Boolean(
    features.dailyReportLimit > 0 && dailyReportCount >= features.dailyReportLimit
  );
  const reportsDisabled = !features.allowUserReports;

  const reportReasons: { id: ReportReason; labelKey: any }[] = [
    { id: 'harassment', labelKey: 'reportReasonHarassment' },
    { id: 'hate_speech', labelKey: 'reportReasonHateSpeech' },
    { id: 'spam', labelKey: 'reportReasonSpam' },
    { id: 'scam', labelKey: 'reportReasonScam' },
    { id: 'inappropriate', labelKey: 'reportReasonInappropriate' },
    { id: 'impersonation', labelKey: 'reportReasonImpersonation' },
    { id: 'other', labelKey: 'reportReasonOther' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;
    if (reportsDisabled) {
      setErrorMsg(
        language === 'bn'
          ? 'রিপোর্টিং সিস্টেম বর্তমানে অ্যাডমিন কর্তৃক বন্ধ রয়েছে।'
          : 'User reporting is currently disabled by administrator.'
      );
      return;
    }
    if (isSelfReport) {
      setErrorMsg(
        language === 'bn'
          ? 'আপনি নিজের অ্যাকাউন্টের বিরুদ্ধে রিপোর্ট করতে পারবেন না।'
          : 'You cannot report your own account.'
      );
      return;
    }
    if (alreadyReportedRecently) {
      setErrorMsg(t('alreadyReportedRecently'));
      return;
    }
    if (isDailyLimitReached) {
      setErrorMsg(
        language === 'bn'
          ? `গত ২৪ ঘণ্টায় সর্বোচ্চ ${features.dailyReportLimit}টি রিপোর্টের সীমা পূর্ণ হয়েছে।`
          : `Daily report limit (${features.dailyReportLimit}) reached. Please try again later.`
      );
      return;
    }

    setErrorMsg(null);
    try {
      setSubmitting(true);
      await submitReport({
        reporterId: user.userId,
        reporterName: user.displayName || 'Anonymous User',
        reporterEmail: user.email || '',
        reporterPhoneNumber: user.phoneNumber || undefined,
        reporterInitialPhoneNumber: user.initialPhoneNumber || user.phoneNumber || undefined,
        targetUserId,
        targetUserName,
        targetUserEmail,
        chatId,
        messageId,
        messageText,
        reportedMessageType,
        reason,
        details,
      });
      if (reportKey) recordRecentReport(reportKey);
      recordDailyReportTimestamp(user.userId);
      setSuccess(true);
      closeTimerRef.current = setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err) {
      console.error('Failed to submit report:', err);
      setErrorMsg(
        extractReadableFirestoreError(
          err,
          language,
          language === 'bn'
            ? 'রিপোর্ট জমা দেওয়া যায়নি। দয়া করে ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'Could not submit report. Please check your connection and try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in select-none">
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 text-red-400">
            <div className="w-9 h-9 rounded-xl bg-red-500/15 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">{t('reportModalTitle')}</h3>
              <p className="text-[11px] text-slate-400">{t('reportModalSubtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <p className="text-xs text-slate-300 font-medium max-w-xs mx-auto">
              {t('reportSubmittedSuccess')}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Target Information Snippet */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-2 text-slate-300">
                <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-semibold text-white">{targetUserName}</span>
                {targetUserEmail && (
                  <span className="text-[10px] text-slate-500">({targetUserEmail})</span>
                )}
              </div>
              {messageText && (
                <div className="flex items-start gap-2 pt-1 border-t border-slate-800/80 text-[11px] text-slate-400">
                  <MessageSquare className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                  <p className="italic line-clamp-2 break-words">"{messageText}"</p>
                </div>
              )}
            </div>

            {reportsDisabled && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'bn'
                    ? 'রিপোর্টিং সিস্টেম বর্তমানে অ্যাডমিন কর্তৃক বন্ধ রয়েছে।'
                    : 'User reporting is currently disabled by administrator.'}
                </span>
              </div>
            )}

            {isSelfReport && !reportsDisabled && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'bn'
                    ? 'আপনি নিজের অ্যাকাউন্টের বিরুদ্ধে রিপোর্ট করতে পারবেন না।'
                    : 'You cannot submit a report against yourself.'}
                </span>
              </div>
            )}

            {isDailyLimitReached && !reportsDisabled && !isSelfReport && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'bn'
                    ? `গত ২৪ ঘণ্টায় সর্বোচ্চ ${features.dailyReportLimit}টি রিপোর্টের সীমা পূর্ণ হয়েছে।`
                    : `Daily report limit (${features.dailyReportLimit}) reached. Please try again later.`}
                </span>
              </div>
            )}

            {alreadyReportedRecently && !reportsDisabled && !isSelfReport && !isDailyLimitReached && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t('alreadyReportedRecently')}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Reason Radio Group */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">
                {t('reportReasonLabel')}
              </label>
              <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {reportReasons.map((item) => (
                  <label
                    key={item.id}
                    className={`flex items-center gap-2.5 p-2 rounded-xl text-xs cursor-pointer border transition ${
                      reason === item.id
                        ? 'bg-red-500/15 border-red-500/50 text-white font-medium'
                        : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      value={item.id}
                      checked={reason === item.id}
                      onChange={() => setReason(item.id)}
                      className="accent-red-500 w-3.5 h-3.5"
                    />
                    <span>{t(item.labelKey)}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Additional Details */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-300 block">
                  {t('reportDetailsLabel')}
                </label>
                <span className="text-[10px] text-slate-500 font-mono">
                  {details.length}/2000
                </span>
              </div>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value.slice(0, 2000))}
                maxLength={2000}
                placeholder={t('reportDetailsPlaceholder')}
                rows={2}
                className="w-full p-2.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500/70 resize-none"
              />
            </div>

            {/* Buttons */}
            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={submitting || reportsDisabled || isSelfReport || isDailyLimitReached || alreadyReportedRecently}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer shadow flex items-center gap-2"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>{t('reportSubmitBtn')}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
