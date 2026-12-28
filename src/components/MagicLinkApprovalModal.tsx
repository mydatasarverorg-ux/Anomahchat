import { useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, Smartphone, AlertTriangle, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { buildApkMagicLinkDeepUrl } from '../services/magicLinkRelayService';

export function MagicLinkApprovalModal() {
  const {
    pendingBrowserApproval,
    approveBrowserMagicLinkRelay,
    dismissBrowserMagicLinkApproval,
  } = useAuth();
  const { language } = useLanguage();
  const bn = language === 'bn';

  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'idle' | 'approved' | 'expired' | 'already_used' | 'error'>('idle');
  const [errorText, setErrorText] = useState('');

  if (!pendingBrowserApproval) return null;

  const deepLinkUrl = buildApkMagicLinkDeepUrl(pendingBrowserApproval.magicLinkUrl);

  const handleApprove = async () => {
    setBusy(true);
    setErrorText('');
    try {
      const result = await approveBrowserMagicLinkRelay();
      if (result === 'ok') {
        setState('approved');
      } else if (result === 'expired' || result === 'not_found') {
        setState('expired');
      } else if (result === 'already_used') {
        setState('already_used');
      } else {
        setState('error');
        setErrorText(
          bn
            ? 'অনুমোদন পাঠানো যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
            : 'Could not send approval right now. Please check your connection and retry.'
        );
      }
    } catch {
      setState('error');
      setErrorText(
        bn
          ? 'অনুমোদন পাঠানো যায়নি। আবার চেষ্টা করুন।'
          : 'Could not send approval right now. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-3xl p-6 shadow-2xl space-y-5 text-center relative">
        <button
          type="button"
          onClick={dismissBrowserMagicLinkApproval}
          className="absolute top-4 right-4 p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          aria-label={bn ? 'বন্ধ করুন' : 'Close'}
        >
          <X className="w-4 h-4" />
        </button>

        {state === 'approved' ? (
          <>
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">
                {bn ? 'অনুমোদন সম্পন্ন হয়েছে!' : 'Login Approved!'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {bn
                  ? 'এখন আপনার Android অ্যাপ (APK)-এ ফিরে যান—স্বয়ংক্রিয়ভাবে লগইন হয়ে যাবে। চাইলে এই ব্রাউজার ট্যাবটি বন্ধ করতে পারেন।'
                  : 'Switch back to your Android app (APK)—it will sign you in automatically. You may close this browser tab.'}
              </p>
            </div>
            <div className="space-y-2.5 pt-1">
              <a
                href={deepLinkUrl}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <Smartphone className="w-4 h-4" />
                <span>{bn ? 'অ্যাপে ফিরে যান' : 'Return to App'}</span>
              </a>
              <button
                type="button"
                onClick={dismissBrowserMagicLinkApproval}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                {bn ? 'ঠিক আছে' : 'Done'}
              </button>
            </div>
          </>
        ) : state === 'expired' || state === 'already_used' ? (
          <>
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">
                {state === 'already_used'
                  ? bn
                    ? 'এই লিংকটি ইতিমধ্যেই ব্যবহৃত'
                    : 'Link Already Approved'
                  : bn
                  ? 'অনুমোদনের মেয়াদ শেষ'
                  : 'Approval Request Expired'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {state === 'already_used'
                  ? bn
                    ? 'এই লগইন রিকোয়েস্টটি আগেই অনুমোদন করা হয়েছে। অ্যাপে গিয়ে দেখুন অথবা নতুন লিংক পাঠান।'
                    : 'This sign-in request was already approved. Check your app or request a new link.'
                  : bn
                  ? 'নিরাপত্তার জন্য ১০ মিনিট পর এই লিংকটি নিষ্ক্রিয় হয়ে গেছে। APK থেকে নতুন ম্যাজিক লিংক পাঠান।'
                  : 'For security, this link expired after 10 minutes. Request a fresh magic link from the APK.'}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissBrowserMagicLinkApproval}
              className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              {bn ? 'বন্ধ করুন' : 'Close'}
            </button>
          </>
        ) : (
          <>
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">
                {bn ? 'অ্যাপে লগইন অনুমোদন করুন' : 'Approve App Sign-In'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {bn
                  ? 'আপনার Anomah Chat Android অ্যাপে (APK) লগইন সম্পূর্ণ করতে নিচের বাটনে চাপ দিন। এই ব্রাউজারে লগইন করা হবে না।'
                  : 'Tap below to finish signing into your Anomah Chat Android app (APK). You will not be signed into this browser.'}
              </p>
            </div>

            {errorText && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200">
                {errorText}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleApprove}
                className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{bn ? 'অনুমোদন পাঠানো হচ্ছে...' : 'Sending Approval...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{bn ? 'অ্যাপে লগইন অনুমোদন করুন' : 'Approve Login in App'}</span>
                  </>
                )}
              </button>

              <a
                href={deepLinkUrl}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition"
              >
                <Smartphone className="w-4 h-4 text-emerald-400" />
                <span>{bn ? 'সরাসরি অ্যাপ খুলুন' : 'Open App Directly'}</span>
              </a>

              <button
                type="button"
                onClick={dismissBrowserMagicLinkApproval}
                className="w-full py-2 text-[11.5px] text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                {bn ? 'বাতিল করুন' : 'Cancel'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
