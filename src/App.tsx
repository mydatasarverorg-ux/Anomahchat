/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { LoginScreen } from './components/LoginScreen';
import { MagicLinkApprovalModal } from './components/MagicLinkApprovalModal';
import { Sidebar } from './components/Sidebar';
import { DesktopNavRail } from './components/DesktopNavRail';
import { MailWorkspace } from './components/MailWorkspace';
import { GamingWorkspace } from './components/GamingWorkspace';
import { AppLogo } from './components/AppLogo';
import { ChatArea } from './components/ChatArea';
import { NewChatModal } from './components/NewChatModal';
import { ProfileModal, type ProfileTabId } from './components/ProfileModal';
import { ShareLinkModal } from './components/ShareLinkModal';
import { QrScannerModal } from './components/QrScannerModal';
import { RequestsModal } from './components/RequestsModal';
import { ConnectPreviewModal } from './components/ConnectPreviewModal';
import { BannedScreen } from './components/BannedScreen';
import { WarningNoticeModal } from './components/WarningNoticeModal';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { EventBanner } from './components/EventBanner';
import {
  getActiveDecoration,
  getReadableTextColorForHex,
  normalizeNavButtonOrder,
  sanitizeHexColor,
} from './services/eventStudioService';
import { UpdateModal } from './components/UpdateModal';
import { PendingDeviceGate } from './components/PendingDeviceGate';
import { DeviceApprovalModal } from './components/DeviceApprovalModal';
import { useModalHistory } from './hooks/useModalHistory';

const AdminModal = lazy(() => import('./components/AdminModal').then((m) => ({ default: m.AdminModal })));
const CallModal = lazy(() => import('./components/CallModal').then((m) => ({ default: m.CallModal })));
import {
  subscribeToUserChats,
  subscribeToUserFriendships,
  getOrCreateDirectChat,
} from './services/chatService';
import {
  getPendingDeepLinkTarget,
  setPendingDeepLinkTarget,
  isAndroidMobileBrowser,
  buildAndroidAppIntentUrl,
  type DeepLinkTarget,
} from './utils/accountShortcut';
import { subscribeToIncomingDirectCalls } from './services/callService';
import {
  isAppNotificationSupported,
  getAppNotificationPermission,
  requestAppNotificationPermission,
  isAppInBackground,
  showChatOrCallNotification,
  cancelAppNotification,
  type AppNotificationPermission,
} from './services/notificationService';
import {
  isSuperAdmin,
  SUPPORT_DESK_ADDRESS,
  extractPhoneDigits,
  submitRecoveryRequest,
  extractReadableFirestoreError,
} from './services/adminService';
import { subscribeToUserMails } from './services/mailService';
import { subscribeToMyGameInvites } from './services/gamingService';
import { subscribeToLatestRelease, type AppReleaseInfo } from './services/updateService';
import { APP_VERSION, isUpdateAvailable, isNativeApkApp } from './utils/appVersion';
import { validateMobileNumber } from './utils/phoneUtils';
import { generateInitialAvatarDataUrl, isUserAccountDeleted } from './utils/avatarUtils';
import type { AnomahMail, ChatRoom, CallSession, Friendship, UserProfile } from './types/chat';
import type { GameInvite } from './types/gaming';
import {
  Gamepad2,
  Lock,
  Globe,
  Loader2,
  MessageSquarePlus,
  MessageCircle,
  UserCheck,
  Settings,
  Plus,
  ScanLine,
  WifiOff,
  Eye,
  ArrowLeft,
  ShieldCheck,
  MailCheck,
  X,
  LogOut,
  KeyRound,
  Bell,
  Phone,
  AtSign,
  Smartphone,
  Send,
  CheckCircle2,
  Mail,
  ShieldAlert,
  EyeOff,
  RefreshCw,
  Wrench,
  Download,
} from 'lucide-react';

function AppLockGate() {
  const { user, unlockAppWithPin, signOutUser } = useAuth();
  const { language } = useLanguage();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Support ticket state for locked-out users
  const [showSupportForm, setShowSupportForm] = useState(false);
  const [supportPhone, setSupportPhone] = useState(user?.phoneNumber || '');
  const [supportDetails, setSupportDetails] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [supportTicketId, setSupportTicketId] = useState<string | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) return;
    setChecking(true);
    setError(null);
    const res = await unlockAppWithPin(pin);
    if (!res.success) {
      setError(res.error || (language === 'bn' ? 'পিন সঠিক নয়।' : 'Incorrect App-Lock PIN.'));
      setPin('');
    }
    setChecking(false);
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submittingSupport) return;
    setSubmittingSupport(true);
    setSupportError(null);
    try {
      const detailsBody = supportDetails.trim()
        ? `[App-Lock PIN Reset] ${supportDetails.trim()}`
        : '[App-Lock PIN Reset] User forgot Quick App-Lock PIN while locked out.';
      const id = await submitRecoveryRequest({
        email: user.email || '',
        name: user.displayName || undefined,
        username: user.username || undefined,
        contactPhone: supportPhone.trim() || user.phoneNumber || undefined,
        topic: 'app_lock',
        requesterUid: user.userId,
        details: detailsBody.slice(0, 1000),
      });
      setSupportTicketId(id);
      setShowSupportForm(false);
    } catch (err) {
      setSupportError(
        extractReadableFirestoreError(
          err,
          language,
          language === 'bn' ? 'সাপোর্ট টিকিট পাঠানো যায়নি।' : 'Failed to send support ticket.'
        )
      );
    } finally {
      setSubmittingSupport(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 safe-area-container">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <KeyRound className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-base font-bold text-white">
            {language === 'bn' ? 'অ্যাপ লক করা আছে' : 'App-Lock Protected'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {language === 'bn'
              ? `${user?.displayName || 'ব্যবহারকারী'}, চ্যাটে প্রবেশ করতে আপনার ৪-৬ ডিজিটের পিন দিন।`
              : `Enter your 4-6 digit Quick App-Lock PIN for ${user?.displayName || 'your account'}.`}
          </p>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleUnlock} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            autoFocus={!showSupportForm}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••"
            maxLength={6}
            className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-center text-lg font-mono tracking-[0.5em] text-white focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={checking || pin.length < 4}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
          >
            {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{language === 'bn' ? 'আনলক করুন' : 'Unlock App'}</span>
          </button>
        </form>

        {supportTicketId ? (
          <div className="p-3 bg-emerald-950/50 border border-emerald-500/40 rounded-2xl text-left space-y-1 text-xs text-emerald-200">
            <div className="flex items-center gap-1.5 font-bold text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {language === 'bn'
                  ? `টিকিট ${SUPPORT_DESK_ADDRESS} ডেস্কে পাঠানো হয়েছে`
                  : `Ticket sent to ${SUPPORT_DESK_ADDRESS}`}
              </span>
            </div>
            <p className="text-[11px] font-mono text-emerald-300/90">ID: {supportTicketId}</p>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {language === 'bn'
                ? 'অ্যাডমিন পিন রিসেট করলে এই স্ক্রিন স্বয়ংক্রিয়ভাবে আনলক হয়ে যাবে।'
                : 'Once the admin clears your App-Lock PIN, this screen will unlock automatically.'}
            </p>
          </div>
        ) : showSupportForm ? (
          <form
            onSubmit={handleSupportSubmit}
            className="p-3 bg-slate-950 border border-slate-800 rounded-2xl text-left space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'অ্যাপ-লক রিসেট সহায়তা' : 'Request App-Lock Reset'}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowSupportForm(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {supportError && (
              <div className="p-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[11px]">
                {supportError}
              </div>
            )}

            <input
              type="tel"
              maxLength={50}
              placeholder={language === 'bn' ? 'যোগাযোগের মোবাইল নম্বর' : 'Contact mobile number'}
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <textarea
              rows={2}
              maxLength={850}
              placeholder={
                language === 'bn'
                  ? 'পিন রিসেটের কারণ লিখুন (ঐচ্ছিক)...'
                  : 'Optional note for admin verification...'
              }
              value={supportDetails}
              onChange={(e) => setSupportDetails(e.target.value.slice(0, 850))}
              className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
            />
            <button
              type="submit"
              disabled={submittingSupport}
              className="w-full py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              {submittingSupport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{language === 'bn' ? 'অ্যাডমিনকে রিকোয়েস্ট পাঠান' : 'Send Reset Request'}</span>
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowSupportForm(true)}
            className="text-xs text-amber-400 hover:text-amber-300 underline cursor-pointer block mx-auto"
          >
            {language === 'bn'
              ? 'অ্যাপ-লক পিন ভুলে গেছেন? সাপোর্টে অনুরোধ করুন'
              : 'Forgot App-Lock PIN? Request Support'}
          </button>
        )}

        <button
          type="button"
          onClick={signOutUser}
          className="text-xs text-slate-400 hover:text-rose-400 inline-flex items-center gap-1.5 cursor-pointer transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{language === 'bn' ? 'লগআউট করে পাসওয়ার্ড দিয়ে ঢুকুন' : 'Sign out & use password'}</span>
        </button>
      </div>
    </div>
  );
}

function PhoneNumberGate() {
  const { user, savePhoneNumber, signOutUser } = useAuth();
  const { language } = useLanguage();
  const { features } = usePlatform();
  const [phone, setPhone] = useState('');
  const [usernameInput, setUsernameInput] = useState(user?.username || '');
  const [allowPhoneDiscovery, setAllowPhoneDiscovery] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const phoneCheck = validateMobileNumber(phone, language);
    if (!phoneCheck.valid) {
      setError(
        phoneCheck.error ||
          (language === 'bn'
            ? 'দয়া করে সঠিক মোবাইল নম্বর দিন।'
            : 'Please enter a valid mobile number.')
      );
      return;
    }
    setSaving(true);
    try {
      await savePhoneNumber(
        phoneCheck.normalized,
        !user?.username && usernameInput.trim() ? usernameInput.trim() : undefined,
        features.allowPhoneDiscovery ? allowPhoneDiscovery : false
      );
    } catch (err: unknown) {
      setError(
        extractReadableFirestoreError(
          err,
          language,
          language === 'bn' ? 'মোবাইল নম্বর সংরক্ষণ করতে সমস্যা হয়েছে।' : 'Failed to save mobile number.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 safe-area-container">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Phone className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-white">
            {language === 'bn' ? 'অ্যাকাউন্ট সুরক্ষায় মোবাইল নম্বর যুক্ত করুন' : 'Add Your Mobile Number'}
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {language === 'bn'
              ? `আপনার অ্যাকাউন্ট পরিচিতি নিশ্চিত করতে এবং ভবিষ্যতে ইমেইল/অ্যাকাউন্ট রিকভারির (${SUPPORT_DESK_ADDRESS}) জন্য মোবাইল নম্বর যুক্ত করা বাধ্যতামূলক। একটি মোবাইল নম্বর দিয়ে সর্বোচ্চ ${features.maxAccountsPerPhone}টি অ্যাকাউন্ট খোলা যাবে।`
              : `A real mobile number is required for identity verification and recovery via ${SUPPORT_DESK_ADDRESS}. Maximum ${features.maxAccountsPerPhone} accounts can share one mobile number.`}
          </p>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200 text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300 block">
              {language === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'} <span className="text-emerald-400">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                autoFocus
                maxLength={50}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1XXX-XXXXXX"
                className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <p className="text-[10px] text-slate-400">
              {language === 'bn'
                ? `একই মোবাইল নম্বরে সর্বোচ্চ ${features.maxAccountsPerPhone}টি অ্যাকাউন্ট অনুমোদিত · ভুয়া/ডামি নম্বর নিষিদ্ধ।`
                : `Max ${features.maxAccountsPerPhone} accounts per number · Dummy numbers are not permitted.`}
            </p>
          </div>

          {!user?.username && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 block">
                {language === 'bn' ? 'ইউজারনেম (ঐচ্ছিক)' : 'Username (Optional)'}
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={50}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value.replace(/\s+/g, ''))}
                  placeholder="username"
                  className="w-full pl-10 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          {features.allowPhoneDiscovery && (
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-200">
                  {language === 'bn'
                    ? 'সঠিক নম্বর দিয়ে বন্ধুদের খুঁজতে দিন'
                    : 'Allow friends to find me by exact number'}
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                  {language === 'bn'
                    ? 'পরে প্রোফাইল → প্রাইভেসি থেকে যেকোনো সময় বন্ধ করতে পারবেন।'
                    : 'You can turn this off anytime in Profile → Privacy & Security.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={allowPhoneDiscovery}
                onClick={() => setAllowPhoneDiscovery((prev) => !prev)}
                className={`w-10 h-5 rounded-full transition relative shrink-0 cursor-pointer ${
                  allowPhoneDiscovery ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 bg-white rounded-full shadow transition-transform ${
                    allowPhoneDiscovery ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || extractPhoneDigits(phone).length < 8}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2 shadow"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{language === 'bn' ? 'সংরক্ষণ করে চ্যাটে প্রবেশ করুন' : 'Save & Continue to Anomah Chat'}</span>
          </button>
        </form>

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-slate-400 hover:text-rose-400 inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'অন্য অ্যাকাউন্ট দিয়ে ঢুকুন (লগআউট)' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ForceAppLockPinGate() {
  const { user, setAppLockPin, signOutUser } = useAuth();
  const { language } = useLanguage();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setError(
        language === 'bn'
          ? 'অবশ্যই ৪ থেকে ৬ ডিজিটের সংখ্যা দিন।'
          : 'Please enter a valid 4 to 6 digit numeric PIN.'
      );
      return;
    }
    if (pin !== confirmPin) {
      setError(
        language === 'bn'
          ? 'দুইবার দেওয়া পিন মেলেনি। আবার পরীক্ষা করুন।'
          : 'PINs do not match. Please verify.'
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await setAppLockPin(pin);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'bn'
          ? 'অ্যাপ-লক পিন সংরক্ষণ করা যায়নি।'
          : 'Failed to save App-Lock PIN.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 safe-area-container">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <KeyRound className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-white">
            {language === 'bn' ? 'বাধ্যতামূলক অ্যাপ-লক পিন সেট করুন' : 'App-Lock PIN Required'}
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {language === 'bn'
              ? `${user?.displayName || 'ব্যবহারকারী'}, নিরাপত্তা নীতির কারণে চ্যাটে প্রবেশের আগে ৪-৬ ডিজিটের একটি অ্যাপ-লক পিন সেট করা বাধ্যতামূলক।`
              : `Security policy requires setting a 4-6 digit Quick App-Lock PIN before entering chats${user?.displayName ? `, ${user.displayName}` : ''}.`}
          </p>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200 text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSavePin} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300 block">
              {language === 'bn' ? 'নতুন অ্যাপ-লক পিন (৪-৬ সংখ্যা)' : 'New App-Lock PIN (4-6 digits)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-center text-base font-mono tracking-[0.5em] text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300 block">
              {language === 'bn' ? 'পিন নিশ্চিত করুন' : 'Confirm PIN'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              required
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-center text-base font-mono tracking-[0.5em] text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving || pin.length < 4 || confirmPin.length < 4}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2 shadow"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{language === 'bn' ? 'পিন সংরক্ষণ করে এগিয়ে যান' : 'Save PIN & Continue'}</span>
          </button>
        </form>

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={signOutUser}
            className="text-xs text-slate-400 hover:text-rose-400 inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'লগআউট করুন' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ChatDashboard({ user }: { user: UserProfile }) {
  const {
    deletionNotice,
    recoverAccount,
    signOutUser,
    firebaseUser,
    resendVerificationEmail,
    pendingApprovalSessions,
    adminAlertSessions,
    userSessions,
    acknowledgeAdminAlert,
    blockDeviceWithVerification,
    hasPasswordProvider,
    sendPasswordReset,
    approveDeviceByQr,
  } = useAuth();
  const deviceAttentionCount = useMemo(
    () =>
      userSessions.filter(
        (s) => s.status === 'pending_approval' || (s.status === 'active' && s.adminAlertPending)
      ).length,
    [userSessions]
  );
  const { t, language } = useLanguage();
  const { features, eventUiStudio } = usePlatform();
  const [chats, setChats] = useState<ChatRoom[]>([]);
  const [mails, setMails] = useState<AnomahMail[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [gameInvites, setGameInvites] = useState<GameInvite[]>([]);
  const [activeMainView, setActiveMainView] = useState<'chats' | 'mail' | 'games'>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [selectedChat, setSelectedChat] = useState<ChatRoom | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatInitialSearch, setNewChatInitialSearch] = useState('');
  const [showRequests, setShowRequests] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<ProfileTabId>('profile');
  const [showShare, setShowShare] = useState(false);
  const [shareGroupTarget, setShareGroupTarget] = useState<ChatRoom | null>(null);
  const [connectPreviewTarget, setConnectPreviewTarget] = useState<DeepLinkTarget | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [callSession, setCallSession] = useState<CallSession | null>(null);
  const [dismissVerifyBanner, setDismissVerifyBanner] = useState(false);
  const [verificationSentNote, setVerificationSentNote] = useState<string | null>(null);
  const [alertBlockTargetId, setAlertBlockTargetId] = useState<string | null>(null);
  const [alertPassword, setAlertPassword] = useState('');
  const [alertShowPassword, setAlertShowPassword] = useState(false);
  const [alertFallbackSecret, setAlertFallbackSecret] = useState('');
  const [showAlertFallbackBox, setShowAlertFallbackBox] = useState(false);
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [blockedAlertNotice, setBlockedAlertNotice] = useState<{
    deviceLabel: string;
    resetSent: boolean;
  } | null>(null);
  const [qrApproveToast, setQrApproveToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [notifPermission, setNotifPermission] = useState<AppNotificationPermission>(() =>
    getAppNotificationPermission()
  );
  const [dismissNotifBanner, setDismissNotifBanner] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('anomah_dismiss_notif_banner') === '1';
    } catch {
      return false;
    }
  });

  // Refs for background notification deduplication and Android tap deep-linking
  const activeChatIdRef = useRef<string | null>(null);
  const chatsRef = useRef<ChatRoom[]>([]);
  const chatsInitializedRef = useRef(false);
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const lastNotifiedMsgTimeRef = useRef<Map<string, string>>(new Map());
  const activeIncomingCallNotifRef = useRef<string | null>(null);
  const callActiveRef = useRef(false);
  const pendingOpenChatIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
    if (activeChatId) {
      cancelAppNotification(`msg_${activeChatId}`);
    }
  }, [activeChatId]);

  useEffect(() => {
    chatsRef.current = chats;
    if (pendingOpenChatIdRef.current) {
      const target = chats.find((c) => c.id === pendingOpenChatIdRef.current);
      if (target) {
        setActiveChatId(target.id);
        setSelectedChat(target);
        pendingOpenChatIdRef.current = null;
      }
    }
  }, [chats]);

  useEffect(() => {
    callActiveRef.current = Boolean(callSession?.active);
    if (!callSession && activeIncomingCallNotifRef.current) {
      cancelAppNotification(activeIncomingCallNotifRef.current);
      activeIncomingCallNotifRef.current = null;
    }
  }, [callSession]);

  // Sync notification permission state when returning from system dialog or settings
  useEffect(() => {
    const syncPerm = () => setNotifPermission(getAppNotificationPermission());
    window.addEventListener('anomah_notification_permission_changed', syncPerm);
    window.addEventListener('focus', syncPerm);
    document.addEventListener('visibilitychange', syncPerm);
    return () => {
      window.removeEventListener('anomah_notification_permission_changed', syncPerm);
      window.removeEventListener('focus', syncPerm);
      document.removeEventListener('visibilitychange', syncPerm);
    };
  }, []);

  // Open chat when user taps an Android native notification (handles both warm & cold launch)
  useEffect(() => {
    const openFromNotification = (chatId?: string | null) => {
      if (!chatId) return;
      const found = chatsRef.current.find((c) => c.id === chatId);
      if (found) {
        setActiveChatId(found.id);
        setSelectedChat(found);
        pendingOpenChatIdRef.current = null;
      } else {
        setActiveChatId(chatId);
        pendingOpenChatIdRef.current = chatId;
      }
    };

    const win = window as unknown as { __pendingNotificationChatId?: string };
    if (win.__pendingNotificationChatId) {
      const pendingId = win.__pendingNotificationChatId;
      delete win.__pendingNotificationChatId;
      openFromNotification(pendingId);
    }

    const handleOpenEvent = (e: CustomEvent<{ chatId?: string }>) => {
      openFromNotification(e.detail?.chatId);
    };
    window.addEventListener('anomah_open_chat_from_notification', handleOpenEvent as EventListener);
    return () => {
      window.removeEventListener('anomah_open_chat_from_notification', handleOpenEvent as EventListener);
    };
  }, []);

  // Ghost Inspection State (Admin enters user DM without login)
  const [ghostUser, setGhostUser] = useState<UserProfile | null>(null);
  const ghostUserRef = useRef<UserProfile | null>(null);
  ghostUserRef.current = ghostUser;
  const userRef = useRef(user);
  userRef.current = user;
  const languageRef = useRef(language);
  languageRef.current = language;
  const featuresRef = useRef(features);
  featuresRef.current = features;

  // Subscribe to Anomah Mail (@anomah.me) for active user or inspected Ghost user when enabled
  useEffect(() => {
    const mailOwnerUid = ghostUser?.userId || user.userId;
    if (!mailOwnerUid || !features.enableMailSystem) {
      setMails([]);
      return;
    }
    const unsub = subscribeToUserMails(
      mailOwnerUid,
      features.mailTrashAutoPurgeDays,
      setMails
    );
    return () => unsub();
  }, [user.userId, ghostUser?.userId, features.enableMailSystem, features.mailTrashAutoPurgeDays]);

  useEffect(() => {
    if (!features.enableMailSystem) {
      setActiveMainView((prev) => (prev === 'mail' ? 'chats' : prev));
    }
  }, [features.enableMailSystem]);

  useEffect(() => {
    if (!user.userId || ghostUser?.userId || !features.enableGamingZone) {
      setGameInvites([]);
      return;
    }
    const unsub = subscribeToMyGameInvites(user.userId, setGameInvites);
    return () => unsub();
  }, [user.userId, ghostUser?.userId, features.enableGamingZone]);

  useEffect(() => {
    if (!features.enableGamingZone || ghostUser?.userId) {
      setActiveMainView((prev) => (prev === 'games' ? 'chats' : prev));
    }
  }, [features.enableGamingZone, ghostUser?.userId]);

  const unreadMailCount = useMemo(() => {
    const mailOwnerUid = ghostUser?.userId || user.userId;
    if (!features.enableMailSystem || !mailOwnerUid) return 0;
    return mails.filter(
      (m) =>
        m.recipientUid === mailOwnerUid &&
        !m.readByRecipient &&
        !(m.trashedBy || []).includes(mailOwnerUid)
    ).length;
  }, [mails, user.userId, ghostUser?.userId, features.enableMailSystem]);

  // Handle personal chat & group deep-links (?chat=, ?group=, QR scanner, or native APK intent)
  useEffect(() => {
    if (ghostUser?.userId || !user.userId) return;

    const openTarget = (target: DeepLinkTarget | null) => {
      if (!target || !target.value) return;
      setPendingDeepLinkTarget(null);
      const win = window as unknown as { __pendingDeepLink?: DeepLinkTarget };
      if (win.__pendingDeepLink) delete win.__pendingDeepLink;
      setConnectPreviewTarget(target);
    };

    const win = window as unknown as { __pendingDeepLink?: DeepLinkTarget };
    if (win.__pendingDeepLink) {
      openTarget(win.__pendingDeepLink);
    } else {
      const stored = getPendingDeepLinkTarget();
      if (stored) {
        openTarget(stored);
      }
    }

    const handleDeepLinkEvent = (e: CustomEvent<DeepLinkTarget>) => {
      if (e.detail) {
        openTarget(e.detail);
      }
    };
    window.addEventListener('anomah_deep_link', handleDeepLinkEvent as EventListener);
    return () => {
      window.removeEventListener('anomah_deep_link', handleDeepLinkEvent as EventListener);
    };
  }, [user.userId, ghostUser?.userId]);

  // Subscribe to live friendships & friend requests
  useEffect(() => {
    if (ghostUser?.userId || !user.userId) {
      setFriendships([]);
      return;
    }
    const unsubscribe = subscribeToUserFriendships(user.userId, setFriendships);
    return () => unsubscribe();
  }, [user.userId, ghostUser?.userId]);

  const pendingRequestsCount = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === 'pending' && f.receiverId === user.userId
      ).length,
    [friendships, user.userId]
  );

  const isPasswordAccount = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const needsEmailVerification = Boolean(
    firebaseUser && !firebaseUser.emailVerified && isPasswordAccount && !dismissVerifyBanner
  );
  const canAccessAdminPanel =
    isSuperAdmin(user?.email) && Boolean(firebaseUser?.emailVerified);

  // Online / Offline state detection (WhatsApp style)
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Subscribe to all chats where current user (or ghost inspected user) is a participant
  useEffect(() => {
    const targetUserId = ghostUser?.userId || user.userId;
    if (!targetUserId) return;
    chatsInitializedRef.current = false;
    seenChatIdsRef.current.clear();
    lastNotifiedMsgTimeRef.current.clear();

    const unsubscribe = subscribeToUserChats(targetUserId, (data) => {
      setChats(data);
      const nextIds = new Set(data.map((c) => c.id));
      const activeId = activeChatIdRef.current;
      if (activeId && seenChatIdsRef.current.has(activeId) && !nextIds.has(activeId)) {
        setActiveChatId(null);
      }
      setSelectedChat((prev) =>
        prev && seenChatIdsRef.current.has(prev.id) && !nextIds.has(prev.id) ? null : prev
      );
      seenChatIdsRef.current = nextIds;

      if (ghostUserRef.current) return;

      if (!chatsInitializedRef.current) {
        chatsInitializedRef.current = true;
        data.forEach((chat) => {
          if (chat.lastMessageTime) {
            lastNotifiedMsgTimeRef.current.set(chat.id, chat.lastMessageTime);
          }
        });
        return;
      }

      data.forEach((chat) => {
        const latestTime = chat.lastMessageTime;
        if (!latestTime) return;
        const prevTime = lastNotifiedMsgTimeRef.current.get(chat.id);
        if (prevTime && latestTime <= prevTime) return;
        lastNotifiedMsgTimeRef.current.set(chat.id, latestTime);

        const isFromOther = Boolean(
          chat.lastMessageSenderId &&
          chat.lastMessageSenderId !== 'system' &&
          chat.lastMessageSenderId !== user.userId
        );
        const shouldAlert = isAppInBackground() || activeChatIdRef.current !== chat.id;
        if (!isFromOther || !shouldAlert) return;

        let title = chat.name || 'Anomah Chat';
        let icon: string | undefined = chat.groupPhoto;
        if (chat.type === 'direct') {
          const partnerId = chat.participantIds.find((id) => id !== user.userId);
          const partner = partnerId ? chat.participantDetails?.[partnerId] : undefined;
          title = partner?.displayName || title;
          icon = partner?.photoURL || icon;
        } else if (chat.lastMessageSenderId) {
          const senderName = chat.participantDetails?.[chat.lastMessageSenderId]?.displayName;
          if (senderName) {
            title = `${chat.name || 'Group'} • ${senderName}`;
          }
        }

        const currentLang = languageRef.current;
        const body = chat.lastMessageText?.trim()
          ? chat.lastMessageText
          : currentLang === 'bn'
          ? 'নতুন মেসেজ এসেছে'
          : 'Sent you a message';

        showChatOrCallNotification({
          id: `msg_${chat.id}`,
          title,
          body,
          type: 'message',
          chatId: chat.id,
          icon,
          onClick: () => {
            setActiveChatId(chat.id);
            setSelectedChat(chat);
          },
        });
      });
    });

    return () => unsubscribe();
  }, [user.userId, ghostUser?.userId]);

  const directChatIdsKey = useMemo(
    () =>
      chats
        .filter((c) => c.type === 'direct' && !c.isSuspended)
        .map((c) => c.id)
        .sort()
        .join(','),
    [chats]
  );

  // Listen for incoming 1-on-1 WebRTC calls across active direct chats
  useEffect(() => {
    if (ghostUser?.userId || user.isBanned || !directChatIdsKey) return;
    const directChats = chatsRef.current.filter((c) => c.type === 'direct' && !c.isSuspended);
    if (directChats.length === 0) return;

    const unsubscribe = subscribeToIncomingDirectCalls(user.userId, directChats, (incoming) => {
      if (!incoming) return;
      const currentFeatures = featuresRef.current;
      if (incoming.type === 'audio' && !currentFeatures.enableAudioCalls) return;
      if (incoming.type === 'video' && !currentFeatures.enableVideoCalls) return;

      if (!callActiveRef.current && activeIncomingCallNotifRef.current !== incoming.id && isAppInBackground()) {
        activeIncomingCallNotifRef.current = incoming.id;
        const currentLang = languageRef.current;
        showChatOrCallNotification({
          id: incoming.id,
          title: incoming.callerName || 'Anomah Chat',
          body:
            incoming.type === 'video'
              ? currentLang === 'bn'
                ? 'ইনকামিং ভিডিও কল আসছে...'
                : 'Incoming video call...'
              : currentLang === 'bn'
              ? 'ইনকামিং অডিও কল আসছে...'
              : 'Incoming voice call...',
          type: 'call',
          chatId: incoming.chatId,
          icon: incoming.callerPhoto,
          onClick: () => {
            setActiveChatId(incoming.chatId);
          },
        });
      }

      setCallSession((prev) => {
        if (prev && prev.active) return prev;
        return {
          active: true,
          callId: incoming.id,
          chatId: incoming.chatId,
          role: 'callee',
          type: incoming.type,
          partnerId: incoming.callerId,
          recipientName: incoming.callerName,
          recipientPhoto: incoming.callerPhoto,
          status: 'ringing',
          isMuted: false,
          isVideoOff: incoming.type === 'audio',
          durationSeconds: 0,
          signalData: incoming,
        };
      });
    });

    return () => unsubscribe();
  }, [directChatIdsKey, user.userId, user.isBanned, ghostUser?.userId]);

  const handleExitGhostMode = useCallback(() => {
    setGhostUser(null);
    setActiveChatId(null);
    setSelectedChat(null);
    setActiveMainView('chats');
    setShowAdmin(true);
  }, []);

  // Handle mobile hardware back and Escape key while in Ghost Mode
  useModalHistory(Boolean(ghostUser), handleExitGhostMode);

  const activeChat =
    (activeChatId ? chats.find((c) => c.id === activeChatId) : null) ||
    (selectedChat &&
    Array.isArray(selectedChat.participantIds) &&
    selectedChat.participantIds.includes((ghostUser || user).userId)
      ? selectedChat
      : null);

  return (
    <div className="h-screen h-[100dvh] w-screen bg-slate-950 flex flex-col overflow-hidden font-sans relative safe-area-container">
      {/* 15-Day Account Deletion Recovery Banner */}
      {deletionNotice && (
        <div className="bg-gradient-to-r from-red-600 to-rose-600 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 z-50 shadow-md">
          <div className="flex items-center gap-2">
            <span className="font-bold bg-white/20 px-2 py-0.5 rounded-full text-[10px]">
              {t('gracePeriodTitle')}
            </span>
            <span>
              {t('gracePeriodBanner', { days: deletionNotice.daysRemaining })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={recoverAccount}
              className="px-3 py-1 bg-white text-slate-900 hover:bg-slate-100 rounded-lg font-bold text-xs cursor-pointer shadow transition"
            >
              {t('recoverAccountBtn')}
            </button>
            <button
              onClick={signOutUser}
              className="px-2.5 py-1 bg-black/25 hover:bg-black/40 text-white rounded-lg text-xs cursor-pointer transition"
            >
              {t('logoutBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Email Verification Reminder Banner */}
      {needsEmailVerification && (
        <div className="bg-amber-950/90 border-b border-amber-500/30 text-amber-100 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <MailCheck className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              {verificationSentNote ||
                (language === 'bn'
                  ? 'নিরাপত্তার জন্য আপনার ইমেইল ভেরিফাই করুন (ইনবক্স বা স্প্যাম চেক করুন)।'
                  : 'Please verify your email address for full account security.')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                try {
                  await resendVerificationEmail();
                  setVerificationSentNote(
                    language === 'bn'
                      ? 'ভেরিফিকেশন লিংক পাঠানো হয়েছে! লিংকে ক্লিক করে রিলোড করুন।'
                      : 'Verification email sent! Check your inbox then reload.'
                  );
                } catch {
                  setVerificationSentNote(
                    language === 'bn' ? 'কিছুক্ষণ পর আবার চেষ্টা করুন।' : 'Please try again shortly.'
                  );
                }
              }}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg font-bold text-[11px] cursor-pointer transition"
            >
              {language === 'bn' ? 'ভেরিফিকেশন লিংক পাঠান' : 'Resend Verification'}
            </button>
            <button
              type="button"
              onClick={() => setDismissVerifyBanner(true)}
              className="p-1 text-amber-300 hover:text-white cursor-pointer"
              aria-label={t('close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Notification Permission Opt-In Banner */}
      {isAppNotificationSupported() && notifPermission === 'default' && !dismissNotifBanner && !ghostUser && (
        <div className="bg-slate-900/95 border-b border-emerald-500/30 text-slate-100 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">
              {language === 'bn'
                ? 'অ্যাপ মিনিমাইজ বা ব্যাকগ্রাউন্ডে থাকলেও মেসেজ ও কলের এলার্ট পেতে নোটিফিকেশন চালু করুন।'
                : 'Enable notifications to receive alerts for new messages and incoming calls in the background.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const result = await requestAppNotificationPermission();
                setNotifPermission(result);
              }}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] cursor-pointer transition shadow-xs"
            >
              {language === 'bn' ? 'চালু করুন' : 'Enable Alerts'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDismissNotifBanner(true);
                try {
                  sessionStorage.setItem('anomah_dismiss_notif_banner', '1');
                } catch {
                  // ignore
                }
              }}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label={t('close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Offline Status Banner (WhatsApp/Messenger Style) */}
      {!isOnline && (
        <div className="bg-amber-600/95 text-amber-50 text-[11px] font-semibold py-1 px-4 text-center flex items-center justify-center gap-2 shadow-lg backdrop-blur-sm z-40">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}

      {/* QR Device Approval Confirmation Toast Banner */}
      {qrApproveToast && (
        <div
          className={`px-4 py-2.5 text-xs flex items-center justify-between gap-2 z-50 border-b ${
            qrApproveToast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {qrApproveToast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="truncate">{qrApproveToast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setQrApproveToast(null)}
            className="p-1 text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label={t('close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Global Broadcast Announcement Banner */}
      {features.showGlobalAnnouncements && <AnnouncementBanner />}

      {/* Global Admin Event / Video Wish Banner (top_strip placement) */}
      {!ghostUser && <EventBanner placement="top_strip" />}

      {/* Admin Ghost Mode Top Persistent Banner */}
      {ghostUser && (
        <div className="bg-slate-900 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2.5 z-50 shadow-sm animate-in slide-in-from-top-2 border-b border-sky-500/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center shrink-0 border border-sky-500/20 shadow-xs">
              <Eye className="w-4 h-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-sky-400 tracking-wider">
                  {t('ghostModeBannerTitle')}
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-semibold text-xs text-white truncate">{ghostUser.displayName}</span>
                {ghostUser.email && (
                  <span className="text-slate-400 text-xs truncate hidden sm:inline">({ghostUser.email})</span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5 hidden md:block">
                {t('ghostModeBannerDesc')
                  .replace('{name}', ghostUser.displayName)
                  .replace('{email}', ghostUser.email || ghostUser.userId)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleExitGhostMode}
              className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-medium text-xs cursor-pointer shadow-xs transition flex items-center gap-1.5 active:scale-[0.99]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('exitGhostModeBtn')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Super Admin Fast-Alert Login Notification Banner */}
      {!ghostUser && blockedAlertNotice && (
        <div className="bg-amber-950/90 border-b border-amber-500/40 text-amber-100 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {language === 'bn'
                ? `"${blockedAlertNotice.deviceLabel}" ব্লক ও লগ-আউট করা হয়েছে। নিরাপত্তার স্বার্থে এখনই পাসওয়ার্ড পরিবর্তন বা রিসেট করে নিন।`
                : `"${blockedAlertNotice.deviceLabel}" has been blocked and logged out. Please change or reset your password immediately.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasPasswordProvider && user.email && (
              <button
                type="button"
                disabled={alertBusy || blockedAlertNotice.resetSent}
                onClick={async () => {
                  setAlertBusy(true);
                  setAlertError(null);
                  try {
                    await sendPasswordReset(user.email);
                    setBlockedAlertNotice((prev) => (prev ? { ...prev, resetSent: true } : null));
                  } catch (err) {
                    setAlertError(
                      err instanceof Error
                        ? err.message
                        : language === 'bn'
                        ? 'রিসেট ইমেইল পাঠানো যায়নি।'
                        : 'Failed to send password reset email.'
                    );
                  } finally {
                    setAlertBusy(false);
                  }
                }}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white rounded-lg font-bold text-[11px] cursor-pointer transition inline-flex items-center gap-1"
              >
                <Mail className="w-3 h-3" />
                <span>
                  {blockedAlertNotice.resetSent
                    ? language === 'bn'
                      ? 'রিসেট ইমেইল পাঠানো হয়েছে'
                      : 'Reset Email Sent'
                    : language === 'bn'
                    ? 'পাসওয়ার্ড রিসেট লিংক পাঠান'
                    : 'Send Password Reset'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setBlockedAlertNotice(null)}
              className="p-1 text-amber-300 hover:text-white cursor-pointer"
              aria-label={t('close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {!ghostUser && !blockedAlertNotice && adminAlertSessions.length > 0 && (() => {
        const sess = adminAlertSessions[0];
        const isVerifying = alertBlockTargetId === sess.deviceId;
        return (
          <div className="bg-sky-950/90 border-b border-sky-500/40 text-sky-100 px-4 py-2.5 text-xs space-y-2 z-40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="leading-snug">
                  {language === 'bn'
                    ? `নতুন ডিভাইস থেকে অ্যাডমিন লগইন হয়েছে: ${sess.deviceLabel}${
                        sess.approxLocation ? ` · ${sess.approxLocation}` : ''
                      } · ${new Date(sess.loginAt || sess.createdAt).toLocaleTimeString('bn-BD', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : `New Super Admin login detected: ${sess.deviceLabel}${
                        sess.approxLocation ? ` · ${sess.approxLocation}` : ''
                      } · ${new Date(sess.loginAt || sess.createdAt).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  disabled={alertBusy}
                  onClick={async () => {
                    setAlertBusy(true);
                    setAlertError(null);
                    try {
                      await acknowledgeAdminAlert(sess.deviceId, true);
                      setAlertBlockTargetId(null);
                      setAlertPassword('');
                      setAlertFallbackSecret('');
                      setShowAlertFallbackBox(false);
                    } catch (err) {
                      setAlertError(
                        err instanceof Error
                          ? err.message
                          : language === 'bn'
                          ? 'অ্যালার্ট আপডেট করা যায়নি।'
                          : 'Could not acknowledge login alert.'
                      );
                    } finally {
                      setAlertBusy(false);
                    }
                  }}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg font-bold text-[11px] cursor-pointer transition"
                >
                  {language === 'bn' ? 'হ্যাঁ, আমিই (বিশ্বস্ত)' : "Yes, It's Me (Trust)"}
                </button>
                <button
                  type="button"
                  disabled={alertBusy}
                  onClick={() => {
                    setAlertError(null);
                    setAlertPassword('');
                    setAlertFallbackSecret('');
                    setShowAlertFallbackBox(false);
                    setAlertBlockTargetId(isVerifying ? null : sess.deviceId);
                  }}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-lg font-bold text-[11px] cursor-pointer transition"
                >
                  {language === 'bn' ? 'এটা আমি না · ব্লক করুন' : 'Not Me · Block'}
                </button>
              </div>
            </div>

            {isVerifying && (
              <div className="p-2.5 bg-slate-950/80 border border-rose-500/35 rounded-xl space-y-2">
                {alertError && (
                  <div className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                    {alertError}
                  </div>
                )}
                {hasPasswordProvider ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <input
                        type={alertShowPassword ? 'text' : 'password'}
                        value={alertPassword}
                        onChange={(e) => setAlertPassword(e.target.value)}
                        placeholder={
                          language === 'bn'
                            ? 'ব্লক নিশ্চিত করতে আপনার অ্যাকাউন্ট পাসওয়ার্ড দিন'
                            : 'Enter account password to confirm block'
                        }
                        className="w-full px-3 py-1.5 pr-8 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-rose-500"
                      />
                      <button
                        type="button"
                        onClick={() => setAlertShowPassword((p) => !p)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {alertShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={alertBusy || !alertPassword.trim()}
                      onClick={async () => {
                        setAlertBusy(true);
                        setAlertError(null);
                        try {
                          await blockDeviceWithVerification(sess.deviceId, {
                            password: alertPassword,
                          });
                          setAlertBlockTargetId(null);
                          setAlertPassword('');
                          setBlockedAlertNotice({
                            deviceLabel: sess.deviceLabel,
                            resetSent: false,
                          });
                        } catch (err) {
                          setAlertError(err instanceof Error ? err.message : 'Verification failed.');
                        } finally {
                          setAlertBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      {language === 'bn' ? 'যাচাই করে ব্লক করুন' : 'Verify & Block'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAlertBlockTargetId(null);
                        setAlertPassword('');
                        setAlertError(null);
                      }}
                      className="px-2.5 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-[11px] cursor-pointer"
                    >
                      {t('cancel')}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={alertBusy}
                        onClick={async () => {
                          setAlertBusy(true);
                          setAlertError(null);
                          try {
                            await blockDeviceWithVerification(sess.deviceId, { verifyGoogle: true });
                            setAlertBlockTargetId(null);
                            setShowAlertFallbackBox(false);
                            setAlertFallbackSecret('');
                            setBlockedAlertNotice({
                              deviceLabel: sess.deviceLabel,
                              resetSent: false,
                            });
                          } catch (err) {
                            setAlertError(err instanceof Error ? err.message : 'Verification failed.');
                          } finally {
                            setAlertBusy(false);
                          }
                        }}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        {language === 'bn' ? 'Google যাচাই করে ব্লক' : 'Verify with Google & Block'}
                      </button>
                      <button
                        type="button"
                        disabled={alertBusy}
                        onClick={() => {
                          setAlertError(null);
                          setShowAlertFallbackBox((prev) => !prev);
                        }}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        {user.hasAppLockPin
                          ? language === 'bn'
                            ? 'পিন দিয়ে নিশ্চিত করুন'
                            : 'Verify with App-Lock PIN'
                          : language === 'bn'
                          ? 'পপআপ না খুললে ইমেইল নিশ্চিত করুন'
                          : 'Confirm with Account Email'}
                      </button>
                    </div>
                    {showAlertFallbackBox && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type={user.hasAppLockPin ? 'password' : 'email'}
                          inputMode={user.hasAppLockPin ? 'numeric' : 'email'}
                          maxLength={user.hasAppLockPin ? 6 : 150}
                          value={alertFallbackSecret}
                          onChange={(e) =>
                            setAlertFallbackSecret(
                              user.hasAppLockPin
                                ? e.target.value.replace(/\D/g, '').slice(0, 6)
                                : e.target.value
                            )
                          }
                          placeholder={
                            user.hasAppLockPin
                              ? language === 'bn'
                                ? '৪-৬ ডিজিটের অ্যাপ-লক পিন'
                                : '4-6 digit App-Lock PIN'
                              : language === 'bn'
                              ? 'আপনার অ্যাকাউন্ট ইমেইল লিখুন'
                              : 'Type your account email'
                          }
                          className="flex-1 min-w-[180px] px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-rose-500"
                        />
                        <button
                          type="button"
                          disabled={alertBusy || !alertFallbackSecret.trim()}
                          onClick={async () => {
                            setAlertBusy(true);
                            setAlertError(null);
                            try {
                              await blockDeviceWithVerification(sess.deviceId, {
                                allowPopupFallback: true,
                                ...(user.hasAppLockPin
                                  ? { appLockPin: alertFallbackSecret }
                                  : { confirmedEmail: alertFallbackSecret }),
                              });
                              setAlertBlockTargetId(null);
                              setShowAlertFallbackBox(false);
                              setAlertFallbackSecret('');
                              setBlockedAlertNotice({
                                deviceLabel: sess.deviceLabel,
                                resetSent: false,
                              });
                            } catch (err) {
                              setAlertError(err instanceof Error ? err.message : 'Verification failed.');
                            } finally {
                              setAlertBusy(false);
                            }
                          }}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          {language === 'bn' ? 'নিশ্চিত ও ব্লক' : 'Confirm & Block'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      <div className="flex-1 flex overflow-hidden relative">
      {/* Desktop Web Pro Slim Navigation Rail */}
      <DesktopNavRail
        displayUser={ghostUser || user}
        ghostUser={ghostUser}
        activeView={activeMainView}
        unreadMailCount={unreadMailCount}
        pendingGameInvitesCount={gameInvites.length}
        pendingRequestsCount={pendingRequestsCount}
        deviceAttentionCount={deviceAttentionCount}
        canAccessAdminPanel={canAccessAdminPanel}
        onFocusChats={() => {
          setActiveMainView('chats');
          setActiveChatId(null);
          setSelectedChat(null);
          document.getElementById('sidebar-chat-list')?.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenMail={() => {
          if (features.enableMailSystem) {
            setActiveChatId(null);
            setSelectedChat(null);
            setActiveMainView('mail');
          }
        }}
        onOpenGames={() => {
          if (!ghostUser && features.enableGamingZone) {
            setActiveChatId(null);
            setSelectedChat(null);
            setActiveMainView('games');
          }
        }}
        onOpenRequests={() => {
          if (features.enableFriendsSystem) setShowRequests(true);
        }}
        onOpenQrScanner={() => {
          if (features.enableQrScanner) setShowQrScanner(true);
        }}
        onOpenShare={() => {
          if (features.enableProfileShare) {
            setShareGroupTarget(null);
            setShowShare(true);
          }
        }}
        onOpenAdmin={() => {
          if (canAccessAdminPanel) setShowAdmin(true);
        }}
        onOpenSettings={() => {
          setProfileInitialTab('appearance');
          setShowProfile(true);
        }}
        onOpenProfile={() => {
          setProfileInitialTab('profile');
          setShowProfile(true);
        }}
        onExitGhostMode={handleExitGhostMode}
      />

      {/* Sidebar + Mobile PWA Bottom Navigation: Visible on desktop, or on mobile when neither active chat nor mail workspace is opened */}
      <div
        className={`${
          activeChat ||
          (activeMainView === 'mail' && features.enableMailSystem) ||
          (activeMainView === 'games' && features.enableGamingZone && !ghostUser)
            ? 'hidden md:flex'
            : 'flex'
        } w-full md:w-auto h-full flex-col relative overflow-hidden`}
      >
        <div className="flex-1 min-h-0 flex flex-col">
          <Sidebar
            chats={chats}
            activeChatId={activeChat?.id || activeChatId}
            onSelectChat={(id) => {
              setActiveMainView('chats');
              setActiveChatId(id);
              const found = chats.find((c) => c.id === id);
              if (found) setSelectedChat(found);
            }}
            onOpenNewChat={() => {
              setNewChatInitialSearch('');
              setShowNewChat(true);
            }}
            onSearchUsersGlobally={(q) => {
              setNewChatInitialSearch(q);
              setShowNewChat(true);
            }}
            onOpenProfile={() => {
              setProfileInitialTab('profile');
              setShowProfile(true);
            }}
            onOpenShare={() => {
              if (features.enableProfileShare) {
                setShareGroupTarget(null);
                setShowShare(true);
              }
            }}
            onOpenSupport={() => {
              setProfileInitialTab('support');
              setShowProfile(true);
            }}
            onOpenAbout={() => {
              setProfileInitialTab('about');
              setShowProfile(true);
            }}
            onOpenRequests={() => {
              if (features.enableFriendsSystem) setShowRequests(true);
            }}
            onOpenQrScanner={() => {
              if (features.enableQrScanner) setShowQrScanner(true);
            }}
            pendingRequestsCount={pendingRequestsCount}
            onOpenAdmin={() => {
              if (canAccessAdminPanel) setShowAdmin(true);
            }}
            ghostUser={ghostUser}
            onExitGhostMode={handleExitGhostMode}
          />
        </div>

        {/* Mobile PWA / APK Thumb-Friendly Floating New Chat Button */}
        {!ghostUser && (
          <button
            type="button"
            onClick={() => setShowNewChat(true)}
            className="md:hidden absolute bottom-[72px] right-4 z-30 w-[52px] h-[52px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/40 flex items-center justify-center active:scale-95 transition cursor-pointer"
            title={t('newChatTooltip')}
            aria-label={t('startNewChatBtn')}
          >
            <Plus className="w-6 h-6 stroke-[2.25]" />
          </button>
        )}

        {/* Mobile PWA / APK Compact Bottom Tab Bar (Dynamic auto-reflow & Admin-ordered) */}
        {(() => {
          const showMobileMail = features.enableMailSystem;
          const showMobileFriends = !ghostUser && features.enableFriendsSystem;
          const showMobileGames = !ghostUser && features.enableGamingZone;
          const mobileOrder = normalizeNavButtonOrder(eventUiStudio.navButtonOrder).filter(
            (id) =>
              id === 'chats' ||
              (id === 'mail' && showMobileMail) ||
              (id === 'friends' && showMobileFriends)
          );
          const totalTabs = mobileOrder.length + (showMobileGames ? 1 : 0) + 1;
          const gridColsClass =
            totalTabs === 5
              ? 'grid-cols-5'
              : totalTabs === 4
              ? 'grid-cols-4'
              : totalTabs === 3
              ? 'grid-cols-3'
              : 'grid-cols-2';

          const renderMobileBadge = (
            id: 'chats' | 'mail' | 'friends' | 'settings',
            hasCounter: boolean
          ) => {
            const deco = getActiveDecoration(eventUiStudio, id);
            if (!deco) return null;
            if (deco.emoji) {
              return (
                <span
                  className={`pointer-events-none absolute top-1 text-[11px] leading-none ${
                    hasCounter ? 'left-1/2 -translate-x-5' : 'right-1/2 translate-x-5'
                  } ${deco.pulse ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                >
                  {deco.emoji}
                </span>
              );
            }
            if (deco.badgeText) {
              const bg = sanitizeHexColor(deco.badgeBgColor, '#10b981');
              return (
                <span
                  className={`pointer-events-none absolute top-1 px-1 py-0.5 rounded text-[7px] font-extrabold leading-none ${
                    hasCounter ? 'left-1/2 -translate-x-6' : 'right-1/2 translate-x-6'
                  } ${deco.pulse ? 'animate-pulse' : ''}`}
                  style={{ backgroundColor: bg, color: getReadableTextColorForHex(bg) }}
                >
                  {deco.badgeText}
                </span>
              );
            }
            return null;
          };

          const settingsDeco = getActiveDecoration(eventUiStudio, 'settings');
          const settingsTitle =
            (language === 'bn'
              ? settingsDeco?.tooltipBn || settingsDeco?.tooltipEn
              : settingsDeco?.tooltipEn || settingsDeco?.tooltipBn) || undefined;

          return (
            <nav
              aria-label={language === 'bn' ? 'মোবাইল নেভিগেশন' : 'Mobile navigation'}
              className={`md:hidden shrink-0 h-14 bg-slate-900/95 backdrop-blur-md border-t border-slate-800/80 grid ${gridColsClass} items-center z-20`}
            >
              {mobileOrder.map((id) => {
                const deco = getActiveDecoration(eventUiStudio, id);
                const customTitle =
                  (language === 'bn'
                    ? deco?.tooltipBn || deco?.tooltipEn
                    : deco?.tooltipEn || deco?.tooltipBn) || undefined;

                if (id === 'chats') {
                  return (
                    <button
                      key="chats"
                      type="button"
                      title={customTitle}
                      onClick={() => {
                        setActiveMainView('chats');
                        document
                          .getElementById('sidebar-chat-list')
                          ?.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                        activeMainView === 'chats'
                          ? 'text-emerald-400'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <MessageCircle className="w-5 h-5" />
                      <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                        {language === 'bn' ? 'চ্যাট' : 'Chats'}
                      </span>
                      {renderMobileBadge('chats', false)}
                    </button>
                  );
                }

                if (id === 'mail') {
                  return (
                    <button
                      key="mail"
                      type="button"
                      title={customTitle}
                      onClick={() => {
                        setActiveChatId(null);
                        setSelectedChat(null);
                        setActiveMainView('mail');
                      }}
                      className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                        activeMainView === 'mail'
                          ? 'text-emerald-400'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Mail className="w-5 h-5" />
                      <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                        {language === 'bn' ? 'মেইল' : 'Mail'}
                      </span>
                      {unreadMailCount > 0 && (
                        <span className="absolute top-1.5 right-1/2 translate-x-4 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                          {unreadMailCount > 99 ? '99+' : unreadMailCount}
                        </span>
                      )}
                      {renderMobileBadge('mail', unreadMailCount > 0)}
                    </button>
                  );
                }

                if (id === 'friends') {
                  return (
                    <button
                      key="friends"
                      type="button"
                      title={customTitle}
                      onClick={() => setShowRequests(true)}
                      className="relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-white cursor-pointer transition"
                    >
                      <UserCheck className="w-5 h-5" />
                      <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                        {language === 'bn' ? 'ফ্রেন্ডস' : 'Friends'}
                      </span>
                      {pendingRequestsCount > 0 && (
                        <span className="absolute top-1.5 right-1/2 translate-x-4 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                          {pendingRequestsCount > 99 ? '99+' : pendingRequestsCount}
                        </span>
                      )}
                      {renderMobileBadge('friends', pendingRequestsCount > 0)}
                    </button>
                  );
                }

                return null;
              })}

              {showMobileGames && (
                <button
                  key="games"
                  type="button"
                  title={language === 'bn' ? 'গেমিং জোন' : 'Gaming Zone'}
                  onClick={() => {
                    setActiveChatId(null);
                    setSelectedChat(null);
                    setActiveMainView('games');
                  }}
                  className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                    activeMainView === 'games'
                      ? 'text-emerald-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Gamepad2 className="w-5 h-5" />
                  <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                    {language === 'bn' ? 'গেমস' : 'Games'}
                  </span>
                  {gameInvites.length > 0 && (
                    <span className="absolute top-1.5 right-1/2 translate-x-4 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center shadow">
                      {gameInvites.length > 99 ? '99+' : gameInvites.length}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                title={settingsTitle}
                onClick={() => {
                  if (ghostUser) {
                    handleExitGhostMode();
                  } else {
                    setProfileInitialTab('profile');
                    setShowProfile(true);
                  }
                }}
                className="relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-white cursor-pointer transition"
              >
                {ghostUser ? (
                  <ArrowLeft className="w-5 h-5 text-sky-400" />
                ) : (
                  <Settings className="w-5 h-5" />
                )}
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {ghostUser
                    ? language === 'bn'
                      ? 'ফিরুন'
                      : 'Exit'
                    : language === 'bn'
                    ? 'সেটিংস'
                    : 'Settings'}
                </span>
                {!ghostUser && deviceAttentionCount > 0 && (
                  <span className="absolute top-2 right-1/2 translate-x-3.5 w-2 h-2 rounded-full bg-amber-400" />
                )}
                {!ghostUser && renderMobileBadge('settings', deviceAttentionCount > 0)}
              </button>
            </nav>
          );
        })()}
      </div>

      {/* Main Conversation / Mail Workspace Area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-slate-950">
        {activeChat ? (
          <ChatArea
            key={activeChat.id}
            chat={activeChat}
            friendships={friendships}
            onBack={() => {
              setActiveChatId(null);
              setSelectedChat(null);
            }}
            onStartCall={(session) => setCallSession(session)}
            onOpenGroupShareQR={(groupChat) => {
              if (!features.enableProfileShare) return;
              setShareGroupTarget(groupChat);
              setShowShare(true);
            }}
            ghostUser={ghostUser}
            onExitGhostMode={handleExitGhostMode}
          />
        ) : activeMainView === 'mail' && features.enableMailSystem ? (
          <MailWorkspace
            mails={mails}
            friendships={friendships}
            onCloseMobile={() => setActiveMainView('chats')}
            ghostUser={ghostUser}
            onExitGhostMode={handleExitGhostMode}
          />
        ) : activeMainView === 'games' && features.enableGamingZone && !ghostUser ? (
          <GamingWorkspace
            currentUser={user}
            friendships={friendships}
            pendingInvites={gameInvites}
            onCloseMobile={() => setActiveMainView('chats')}
          />
        ) : (
          /* Clean Empty Conversation Canvas */
          <div className="hidden md:flex relative overflow-hidden flex-1 flex-col items-center justify-center p-8 bg-slate-950 chat-canvas-pattern text-center select-none border-l border-slate-800/80">
            <div aria-hidden="true" className="chat-wallpaper-backdrop" />
            <div className="relative z-[1] max-w-md flex flex-col items-center bg-slate-900/90 backdrop-blur-md border border-slate-800/80 rounded-3xl px-8 py-9 shadow-xl">
              <AppLogo className="w-16 h-16 mb-4 drop-shadow-md" />

              <h2 className="text-lg font-bold text-white mb-1.5 text-balance">{t('emptyChatTitle')}</h2>
              <p className="text-[13px] text-slate-400 leading-relaxed mb-6">
                {t('emptyChatSubtitle')}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="min-h-[42px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[13px] font-semibold shadow-sm transition cursor-pointer inline-flex items-center gap-2 active:scale-[0.99] whitespace-nowrap"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>{t('startNewChatBtn')}</span>
                </button>
                {!ghostUser && features.enableQrScanner && (
                  <button
                    type="button"
                    onClick={() => setShowQrScanner(true)}
                    className="min-h-[42px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/70 rounded-xl text-[13px] font-semibold transition cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <ScanLine className="w-4 h-4 text-emerald-400" />
                    <span>{language === 'bn' ? 'QR স্ক্যান' : 'Scan QR'}</span>
                  </button>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-slate-800/80 w-full flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <Lock className="w-3.5 h-3.5" />
                <span>{t('securityFooter')}</span>
              </div>
            </div>
          </div>
        )}
      </main>
      </div>

      {/* User Warning Modal if Warning Issued */}
      <WarningNoticeModal />

      {/* Real-time New Device Login Approval Alert */}
      {pendingApprovalSessions.length > 0 && <DeviceApprovalModal />}

      {/* Super Admin Control Panel Modal (Requires verified Super Admin email) */}
      {showAdmin && canAccessAdminPanel && (
        <Suspense fallback={null}>
          <AdminModal
            onClose={() => setShowAdmin(false)}
            onEnterGhostMode={(targetUser, targetChatId, targetView) => {
              if (isUserAccountDeleted(targetUser)) return;
              setGhostUser(targetUser);
              setShowAdmin(false);
              if (targetView === 'mail') {
                setActiveChatId(null);
                setSelectedChat(null);
                setActiveMainView('mail');
              } else {
                setActiveMainView('chats');
                if (targetChatId) {
                  setActiveChatId(targetChatId);
                } else {
                  setActiveChatId(null);
                  setSelectedChat(null);
                }
              }
            }}
          />
        </Suspense>
      )}

      {/* Global Admin Event / Video Wish Popup Modal */}
      {!ghostUser && !showAdmin && <EventBanner placement="popup_modal" />}

      {/* Modals */}
      {showNewChat && (
        <NewChatModal
          existingChats={chats}
          friendships={friendships}
          initialSearch={newChatInitialSearch}
          onClose={() => {
            setShowNewChat(false);
            setNewChatInitialSearch('');
          }}
          onSelectChat={(room) => {
            setActiveChatId(room.id);
            setSelectedChat(room);
            setShowNewChat(false);
            setNewChatInitialSearch('');
          }}
          onStartDirectCall={(room, partner, callType) => {
            setActiveChatId(room.id);
            setSelectedChat(room);
            setShowNewChat(false);
            setCallSession({
              active: true,
              chatId: room.id,
              role: 'caller',
              type: callType,
              partnerId: partner.userId,
              recipientName: partner.displayName,
              recipientPhoto:
                partner.photoURL || generateInitialAvatarDataUrl(partner.displayName, { seed: partner.userId }),
              status: 'calling',
              isMuted: false,
              isVideoOff: callType === 'audio',
              durationSeconds: 0,
            });
          }}
          onOpenShareQR={() => {
            setShareGroupTarget(null);
            setShowShare(true);
          }}
          onOpenQrScanner={() => setShowQrScanner(true)}
        />
      )}

      {showRequests && features.enableFriendsSystem && (
        <RequestsModal
          currentUser={user}
          friendships={friendships}
          onClose={() => setShowRequests(false)}
          onOpenChatWithFriend={async (friend, callType) => {
            try {
              const room = await getOrCreateDirectChat(user, friend);
              setActiveMainView('chats');
              setActiveChatId(room.id);
              setSelectedChat(room);
              if (callType) {
                setCallSession({
                  active: true,
                  chatId: room.id,
                  role: 'caller',
                  type: callType,
                  partnerId: friend.userId,
                  recipientName: friend.displayName,
                  recipientPhoto:
                    friend.photoURL || generateInitialAvatarDataUrl(friend.displayName, { seed: friend.userId }),
                  status: 'calling',
                  isMuted: false,
                  isVideoOff: callType === 'audio',
                  durationSeconds: 0,
                });
              }
            } catch (err) {
              console.warn('Could not open friend chat:', err);
            }
          }}
          onOpenQrScanner={() => {
            if (features.enableQrScanner) setShowQrScanner(true);
          }}
          onOpenNewChat={() => setShowNewChat(true)}
        />
      )}

      {showQrScanner && features.enableQrScanner && (
        <QrScannerModal
          onClose={() => setShowQrScanner(false)}
          onDetected={(detectedTarget) => {
            setShowQrScanner(false);
            setConnectPreviewTarget(detectedTarget);
          }}
          onDeviceApproveQr={async (payload) => {
            setShowQrScanner(false);
            try {
              const approvedSession = await approveDeviceByQr(payload);
              setQrApproveToast({
                type: 'success',
                message:
                  language === 'bn'
                    ? `"${approvedSession.deviceLabel}" ডিভাইসটি QR স্ক্যানের মাধ্যমে অনুমোদন দেওয়া হয়েছে!`
                    : `Approved "${approvedSession.deviceLabel}" via QR scan!`,
              });
              setTimeout(() => setQrApproveToast(null), 5000);
            } catch (err) {
              setQrApproveToast({
                type: 'error',
                message:
                  err instanceof Error
                    ? err.message
                    : language === 'bn'
                    ? 'QR দিয়ে ডিভাইস অনুমোদন দেওয়া যায়নি।'
                    : 'Failed to approve device via QR.',
              });
              setTimeout(() => setQrApproveToast(null), 5000);
            }
          }}
        />
      )}

      {connectPreviewTarget && (
        <ConnectPreviewModal
          target={connectPreviewTarget}
          currentUser={user}
          existingChats={chats}
          friendships={friendships}
          onClose={() => setConnectPreviewTarget(null)}
          onOpenChat={(room) => {
            setActiveMainView('chats');
            setActiveChatId(room.id);
            setSelectedChat(room);
          }}
          onOpenShareSelf={() => {
            if (features.enableProfileShare) {
              setShareGroupTarget(null);
              setShowShare(true);
            }
          }}
        />
      )}

      {showProfile && (
        <ProfileModal
          key={user.userId}
          initialTab={profileInitialTab}
          onClose={() => setShowProfile(false)}
          onOpenAdmin={() => {
            if (canAccessAdminPanel) setShowAdmin(true);
          }}
          onOpenShareQR={() => {
            if (features.enableProfileShare) {
              setShareGroupTarget(null);
              setShowShare(true);
            }
          }}
        />
      )}

      {showShare && features.enableProfileShare && (
        <ShareLinkModal
          groupChat={shareGroupTarget}
          onClose={() => {
            setShowShare(false);
            setShareGroupTarget(null);
          }}
          onOpenProfileSettings={() => {
            setProfileInitialTab('profile');
            setShowProfile(true);
          }}
          onOpenQrScanner={() => {
            if (features.enableQrScanner) setShowQrScanner(true);
          }}
        />
      )}

      {callSession && (
        <Suspense fallback={null}>
          <CallModal
            session={callSession}
            currentUser={user}
            onEndCall={() => setCallSession(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

function MainContent() {
  const {
    user,
    firebaseUser,
    initializing,
    isAppLocked,
    currentDeviceSession,
    sessionSyncError,
    retryingSession,
    retryDeviceSessionVerification,
    signOutUser,
  } = useAuth();
  const { t, language } = useLanguage();
  const { features } = usePlatform();
  const [pendingRelease, setPendingRelease] = useState<AppReleaseInfo | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [androidAppChooserTarget, setAndroidAppChooserTarget] = useState<DeepLinkTarget | null>(null);
  const isVerifiedAdmin = isSuperAdmin(user?.email) && Boolean(firebaseUser?.emailVerified);
  const isUnderMaintenance = Boolean(user && !isVerifiedAdmin && features.maintenanceMode);
  const isApkTooOld = Boolean(
    user &&
      !isVerifiedAdmin &&
      isNativeApkApp() &&
      features.forceMinimumVersionCode > 0 &&
      APP_VERSION.versionCode < features.forceMinimumVersionCode
  );

  const isDevicePendingOrRejected = Boolean(
    currentDeviceSession &&
      (currentDeviceSession.status === 'pending_approval' ||
        currentDeviceSession.status === 'rejected')
  );
  const isDeviceApproved = currentDeviceSession?.status === 'active';
  const requiresPinSetup = Boolean(user && features.forceAppLockPin && !user.hasAppLockPin);
  const isDashboardActive = Boolean(
    user &&
      !user.isBanned &&
      !isUnderMaintenance &&
      !isApkTooOld &&
      !isAppLocked &&
      isDeviceApproved &&
      user.phoneNumber?.trim() &&
      !requiresPinSetup
  );

  // Capture ?chat= / ?group= deep-link even if user passes through Login / AppLock / PhoneGate first
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const groupParam = params.get('group')?.trim();
    const chatParam = params.get('chat')?.trim();
    const qrFlag = params.get('qr') === '1' || params.get('qr') === 'true';

    let urlTarget: DeepLinkTarget | null = null;
    if (groupParam) {
      urlTarget = { type: 'group', value: groupParam, isQr: qrFlag };
    } else if (chatParam) {
      urlTarget = { type: 'chat', value: chatParam, isQr: qrFlag };
    }

    if (urlTarget) {
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`);
      if (isAndroidMobileBrowser()) {
        setAndroidAppChooserTarget(urlTarget);
      } else {
        setPendingDeepLinkTarget(urlTarget);
        window.dispatchEvent(new CustomEvent('anomah_deep_link', { detail: urlTarget }));
      }
    }
  }, []);

  // Preserve native Android intent deep-links received before login/gates finish
  useEffect(() => {
    const handlePreDashboardDeepLink = (e: CustomEvent<DeepLinkTarget>) => {
      if (!isDashboardActive && e.detail) {
        setPendingDeepLinkTarget(e.detail);
      }
    };
    window.addEventListener('anomah_deep_link', handlePreDashboardDeepLink as EventListener);
    return () => {
      window.removeEventListener('anomah_deep_link', handlePreDashboardDeepLink as EventListener);
    };
  }, [isDashboardActive]);

  // Subscribe to real-time app releases (Option 3 In-App Auto-Updater)
  useEffect(() => {
    if (!isNativeApkApp()) {
      return;
    }

    const unsubscribe = subscribeToLatestRelease((release) => {
      if (release && isUpdateAvailable(release)) {
        setPendingRelease(release);
        const dismissed = sessionStorage.getItem(`dismissed_update_${release.versionCode}`);
        if (!dismissed || release.forceUpdate) {
          setShowUpdateModal(true);
        }
      } else {
        setPendingRelease(null);
        setShowUpdateModal(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Listen to manual update check events (Strictly for Native APK)
  useEffect(() => {
    const handleCheckEvent = (e: CustomEvent<{ release?: AppReleaseInfo }>) => {
      if (!isNativeApkApp()) return;
      if (e.detail?.release) {
        setPendingRelease(e.detail.release);
        setShowUpdateModal(true);
      }
    };
    window.addEventListener('anomah_open_update_modal', handleCheckEvent as EventListener);
    return () => window.removeEventListener('anomah_open_update_modal', handleCheckEvent as EventListener);
  }, []);

  if (initializing) {
    return (
      <>
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-3" />
          <span className="text-xs text-slate-400 tracking-wide">{t('connectingCloud')}</span>
        </div>
        <MagicLinkApprovalModal />
      </>
    );
  }

  return (
    <>
      {!user ? (
        <LoginScreen />
      ) : user.isBanned ? (
        <BannedScreen />
      ) : isUnderMaintenance ? (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 safe-area-container">
          <div className="w-full max-w-md bg-slate-900 border border-amber-500/40 rounded-3xl p-6 sm:p-7 shadow-2xl text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Wrench className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">
                {language === 'bn' ? 'সিস্টেম রক্ষণাবেক্ষণ চলছে' : 'Scheduled Maintenance'}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {language === 'bn'
                  ? features.maintenanceMessageBn
                  : features.maintenanceMessageEn}
              </p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'লগআউট করুন' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      ) : isApkTooOld ? (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 safe-area-container">
          <div className="w-full max-w-md bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 sm:p-7 shadow-2xl text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Download className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">
                {language === 'bn' ? 'অ্যাপ আপডেট প্রয়োজন' : 'App Update Required'}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {language === 'bn'
                  ? `চালিয়ে যেতে অনুগ্রহ করে আপনার Anomah Chat অ্যাপটি কমপক্ষে v${features.forceMinimumVersionCode} ভার্সনে আপডেট করুন।`
                  : `Please update your Anomah Chat app to build v${features.forceMinimumVersionCode} or newer to continue.`}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              {pendingRelease && (
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'এখনই আপডেট করুন' : 'Update Now'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={signOutUser}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : isAppLocked ? (
        <AppLockGate />
      ) : isDevicePendingOrRejected ? (
        <PendingDeviceGate />
      ) : !isDeviceApproved ? (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-center space-y-4">
          <Loader2 className={`w-8 h-8 text-emerald-400 ${retryingSession || !sessionSyncError ? 'animate-spin' : ''}`} />
          <div className="space-y-1.5 max-w-xs">
            <p className="text-xs font-semibold text-white">
              {language === 'bn'
                ? 'ডিভাইস সেশন নিরাপত্তা যাচাই করা হচ্ছে...'
                : 'Verifying device session security...'}
            </p>
            <p className="text-[11px] text-slate-400">
              {sessionSyncError ||
                (language === 'bn'
                  ? 'নেটওয়ার্ক ধীর হলে অনুগ্রহ করে অপেক্ষা করুন অথবা নিচের বাটনে পুনরায় চেষ্টা করুন।'
                  : 'Please wait a moment, or tap Retry below if your connection was interrupted.')}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={retryingSession}
              onClick={retryDeviceSessionVerification}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retryingSession ? 'animate-spin' : ''}`} />
              <span>{language === 'bn' ? 'পুনরায় যাচাই করুন' : 'Retry Verification'}</span>
            </button>
            <button
              type="button"
              onClick={signOutUser}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'লগআউট করুন' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      ) : !user.phoneNumber?.trim() ? (
        <PhoneNumberGate />
      ) : requiresPinSetup ? (
        <ForceAppLockPinGate />
      ) : (
        <ChatDashboard key={user.userId} user={user} />
      )}

      {/* External Android Mobile Browser -> Suggest Installed APK or Continue in Web/PWA */}
      {androidAppChooserTarget && (
        <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-sm p-6 shadow-2xl space-y-4 text-center relative">
            <button
              type="button"
              onClick={() => {
                setPendingDeepLinkTarget(androidAppChooserTarget);
                window.dispatchEvent(new CustomEvent('anomah_deep_link', { detail: androidAppChooserTarget }));
                setAndroidAppChooserTarget(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Smartphone className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-base font-bold text-white">
                {language === 'bn' ? 'কোন অ্যাপে খুলতে চান?' : 'Open in Anomah Chat?'}
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {language === 'bn'
                  ? 'আপনার ফোনে Anomah Chat APK অ্যাপ ইন্সটল করা থাকলে সরাসরি অ্যাপে খুলতে পারেন, অথবা ওয়েব/PWA ভার্সনে চালিয়ে যেতে পারেন।'
                  : 'Open this link directly in your installed Anomah Chat Android app, or continue in the Web / PWA version.'}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <a
                href={buildAndroidAppIntentUrl(androidAppChooserTarget)}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition shadow"
              >
                <Smartphone className="w-4 h-4" />
                <span>{language === 'bn' ? 'Anomah Chat APK অ্যাপে খুলুন' : 'Open in Android APK App'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setPendingDeepLinkTarget(androidAppChooserTarget);
                  window.dispatchEvent(new CustomEvent('anomah_deep_link', { detail: androidAppChooserTarget }));
                  setAndroidAppChooserTarget(null);
                }}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700/80 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Globe className="w-4 h-4 text-emerald-400" />
                <span>{language === 'bn' ? 'ওয়েব / PWA ভার্সনে চালিয়ে যান' : 'Continue in Web / PWA'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Auto Updater Modal (Strictly for Native Mobile APK) */}
      {showUpdateModal && pendingRelease && isNativeApkApp() && (
        <UpdateModal
          release={pendingRelease}
          onClose={() => {
            setShowUpdateModal(false);
            if (!pendingRelease.forceUpdate) {
              sessionStorage.setItem(`dismissed_update_${pendingRelease.versionCode}`, 'true');
            }
          }}
        />
      )}
      {/* Browser Approval Overlay for APK Magic-Link Sign-In */}
      <MagicLinkApprovalModal />
    </>
  );
}

export default function App() {
  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
      if (target instanceof HTMLInputElement) {
        const nonTextTypes = new Set(['checkbox', 'radio', 'range', 'file', 'color', 'button', 'submit']);
        if (nonTextTypes.has(target.type)) return;
      }
      if (!isNativeApkApp() && window.innerWidth >= 768) return;
      window.setTimeout(() => {
        try {
          if (document.activeElement === target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          }
        } catch {
          // ignore scrollIntoView issues on older WebViews
        }
      }, 280);
    };
    document.addEventListener('focusin', handleFocusIn, true);
    return () => document.removeEventListener('focusin', handleFocusIn, true);
  }, []);

  return (
    <LanguageProvider>
      <AuthProvider>
        <PlatformProvider>
          <MainContent />
        </PlatformProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
