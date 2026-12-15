import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  MailCheck,
  Phone,
  Smartphone,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { UserProfile } from '../../types/chat';
import type { PhoneSlotStatus } from '../../services/phoneRegistryService';
import { usePlatform } from '../../context/PlatformContext';

interface ProfileSecuritySectionProps {
  language: 'en' | 'bn';
  t: (key: any) => string;
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  hasPasswordProvider: boolean;
  saving: boolean;
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  discoverableByPhone: boolean;
  setDiscoverableByPhone: (fn: (prev: boolean) => boolean) => void;
  phoneSlotStatus: PhoneSlotStatus | null;
  cooldownInfo: number | null;
  hasPrivacyChanges: boolean;
  onSavePrivacySettings: () => void;
  appLockPinInput: string;
  setAppLockPinInput: (v: string) => void;
  showPin: boolean;
  setShowPin: (v: boolean) => void;
  savedOnDevice: boolean;
  onToggleSavedOnDevice: () => void;
  currentPassword: string;
  setCurrentPassword: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;
  showCurrentPassword: boolean;
  setShowCurrentPassword: (fn: (prev: boolean) => boolean) => void;
  showNewPassword: boolean;
  setShowNewPassword: (fn: (prev: boolean) => boolean) => void;
  onSavePin: () => void;
  onLockAppNow: () => void;
  onRemoveAppLock: () => void;
  onChangePassword: (e: React.FormEvent) => void;
  onSendResetEmail: () => void;
  onResendVerification: () => Promise<void>;
}

export function ProfileSecuritySection({
  language,
  t,
  user,
  firebaseUser,
  hasPasswordProvider,
  saving,
  phoneNumber,
  setPhoneNumber,
  discoverableByPhone,
  setDiscoverableByPhone,
  phoneSlotStatus,
  cooldownInfo,
  hasPrivacyChanges,
  onSavePrivacySettings,
  appLockPinInput,
  setAppLockPinInput,
  showPin,
  setShowPin,
  savedOnDevice,
  onToggleSavedOnDevice,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
  showCurrentPassword,
  setShowCurrentPassword,
  showNewPassword,
  setShowNewPassword,
  onSavePin,
  onLockAppNow,
  onRemoveAppLock,
  onChangePassword,
  onSendResetEmail,
  onResendVerification,
}: ProfileSecuritySectionProps) {
  const { features } = usePlatform();
  const bn = language === 'bn';
  const [openSecInfo, setOpenSecInfo] = useState<string | null>(null);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;
  const pinDirty = appLockPinInput.trim().length >= 4;

  const toggleSecInfo = (key: string) =>
    setOpenSecInfo((prev) => (prev === key ? null : key));

  const renderSecInfoBtn = (key: string, label: string) => (
    <button
      type="button"
      onClick={() => toggleSecInfo(key)}
      aria-label={label}
      aria-expanded={openSecInfo === key}
      className={`p-0.5 rounded-full transition cursor-pointer shrink-0 ${
        openSecInfo === key
          ? 'text-emerald-400'
          : 'text-slate-500 hover:text-emerald-400'
      }`}
    >
      <HelpCircle className="w-3.5 h-3.5" />
    </button>
  );

  const renderSecInfoBox = (key: string, textBn: string, textEn: string) =>
    openSecInfo === key ? (
      <p className="text-[11px] leading-relaxed text-emerald-200/95 bg-emerald-950/35 border border-emerald-500/25 rounded-xl px-3 py-2">
        {bn ? textBn : textEn}
      </p>
    ) : null;

  return (
    <div className="space-y-6">
      {/* Page Title & Live Security Snapshot */}
      <div className="pb-4 border-b border-slate-800 space-y-2.5">
        <div>
          <h4 className="text-base font-bold text-white tracking-tight">
            {bn ? 'প্রাইভেসি ও নিরাপত্তা' : 'Privacy & Security'}
          </h4>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            {bn
              ? 'নম্বর প্রাইভেসি, ইমেইল ভেরিফিকেশন, অ্যাপ-লক পিন এবং পাসওয়ার্ড নিরাপত্তা নিয়ন্ত্রণ করুন।'
              : 'Manage phone discovery privacy, email verification, App-Lock PIN, and account password.'}
          </p>
        </div>

        {/* Clean Unboxed Status Line (Zero-Pill Rule) */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] pt-1">
          <span className={firebaseUser?.emailVerified ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
            {firebaseUser?.emailVerified
              ? bn ? '✓ ইমেইল ভেরিফায়েড' : '✓ Email Verified'
              : bn ? '! ইমেইল অভেরিফায়েড' : '! Email Unverified'}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className={user?.hasAppLockPin ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
            {user?.hasAppLockPin
              ? bn ? '✓ অ্যাপ-লক পিন চালু' : '✓ App-Lock PIN Active'
              : bn ? 'অ্যাপ-লক পিন বন্ধ' : 'App-Lock PIN Off'}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className={discoverableByPhone ? 'text-sky-400 font-medium' : 'text-slate-400'}>
            {discoverableByPhone
              ? bn ? 'নম্বর দিয়ে খোঁজা চালু' : 'Phone Discovery On'
              : bn ? 'নম্বর গোপন রাখা আছে' : 'Phone Hidden'}
          </span>
        </div>
      </div>

      {/* Group 1: Phone & Discovery Privacy */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 px-0.5">
          <span className="text-xs font-semibold text-slate-400">
            {bn ? 'মোবাইল নম্বর ও প্রাইভেসি' : 'Contact & Discovery Privacy'}
          </span>
          {renderSecInfoBtn('phonePrivacy', 'নম্বর প্রাইভেসি সম্পর্কে জানুন')}
        </div>
        {renderSecInfoBox(
          'phonePrivacy',
          'আপনার মোবাইল নম্বর কোনো প্রোফাইলে প্রকাশ্যে দেখানো হয় না। কেবল আপনি নিচের সুইচ চালু রাখলে, যাদের কাছে আগে থেকেই আপনার সম্পূর্ণ নম্বর আছে তারা নম্বর দিয়ে আপনাকে চ্যাটে খুঁজতে পারবেন।',
          'Your mobile number is never shown publicly. Only enable discovery if you want contacts with your exact number to find you.'
        )}

        <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
          <div className="p-4 sm:p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[13px] font-semibold text-white">
                {bn ? 'মোবাইল নম্বর' : 'Mobile Number'}
              </label>
              {phoneSlotStatus &&
                ((phoneSlotStatus.isBlocked &&
                  !phoneSlotStatus.containsUid(user?.userId)) ||
                  (phoneSlotStatus.usedSlots >= phoneSlotStatus.maxLimit &&
                    !phoneSlotStatus.containsUid(user?.userId))) && (
                  <span
                    className={`text-[11px] font-medium ${
                      phoneSlotStatus.isBlocked ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {phoneSlotStatus.isBlocked
                      ? bn
                        ? 'নম্বর সীমাবদ্ধ'
                        : 'Restricted'
                      : bn
                      ? 'সর্বোচ্চ অ্যাকাউন্ট সীমা পূর্ণ'
                      : 'Account limit reached'}
                  </span>
                )}
            </div>

            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 font-mono transition"
                placeholder="+880 1XXX-XXXXXX"
                maxLength={50}
              />
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              {bn
                ? `ব্যক্তিগত ও প্রোফাইলে অপ্রদর্শিত · প্রতি নম্বরে সর্বোচ্চ ${features.maxAccountsPerPhone}টি অ্যাকাউন্ট।`
                : `Private & hidden from your profile · Maximum ${features.maxAccountsPerPhone} accounts per number.`}
            </p>

            {user?.initialPhoneNumber &&
              user.initialPhoneNumber !== user.phoneNumber && (
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                  <span>
                    {bn ? 'প্রথম রেজিস্ট্রিকৃত নম্বর:' : 'First Registered Number:'}
                  </span>
                  <span className="font-mono text-amber-300">
                    {user.initialPhoneNumber}
                  </span>
                </div>
              )}

            {cooldownInfo && (
              <div className="px-3 py-2 bg-amber-950/25 border border-amber-500/30 rounded-xl text-[11px] text-amber-200 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {bn
                    ? `নম্বর পরিবর্তনের ${features.phoneChangeCooldownDays}-দিনের নিরাপত্তা কুলডাউন সক্রিয় (${cooldownInfo} দিন বাকি)।`
                    : `${features.phoneChangeCooldownDays}-day number change cooldown active (${cooldownInfo} day(s) left).`}
                </span>
              </div>
            )}
          </div>

          {features.allowPhoneDiscovery && (
            <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-white">
                  {bn
                    ? 'সঠিক মোবাইল নম্বর দিয়ে বন্ধুদের খুঁজতে দিন'
                    : 'Allow friends to find me by exact mobile number'}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  {bn
                    ? 'শুধুমাত্র যাদের কাছে আপনার সম্পূর্ণ নম্বর আছে, তারাই আপনাকে খুঁজে পাবেন।'
                    : 'Only friends who already have your exact number can search for you.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={discoverableByPhone}
                onClick={() => setDiscoverableByPhone((prev) => !prev)}
                className={`w-11 h-6 rounded-full transition relative shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                  discoverableByPhone ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 bg-white rounded-full shadow transition-transform ${
                    discoverableByPhone ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              {hasPrivacyChanges
                ? bn
                  ? 'অসংরক্ষিত প্রাইভেসি পরিবর্তন রয়েছে'
                  : 'Unsaved privacy changes'
                : bn
                ? 'প্রাইভেসি সেটিংস সংরক্ষিত'
                : 'Privacy settings saved'}
            </span>
            <button
              type="button"
              onClick={onSavePrivacySettings}
              disabled={saving || !hasPrivacyChanges}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              {saving ? t('saving') : bn ? 'প্রাইভেসি সংরক্ষণ' : 'Save Privacy'}
            </button>
          </div>
        </div>
      </div>

      {/* Group 2: Verification & Device Access */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 px-0.5">
          <span className="text-xs font-semibold text-slate-400">
            {bn ? 'অ্যাকাউন্ট ভেরিফিকেশন ও দ্রুত প্রবেশ' : 'Account Verification & Quick Access'}
          </span>
          {renderSecInfoBtn('quickAccess', 'ভেরিফিকেশন ও দ্রুত প্রবেশ সম্পর্কে জানুন')}
        </div>
        {renderSecInfoBox(
          'quickAccess',
          'ইমেইল ভেরিফায়েড থাকলে পাসওয়ার্ড ভুলে গেলে সহজে রিকভার করতে পারবেন। আর "মনে রাখুন" চালু থাকলে লগ-আউটের পরও এই ব্রাউজার/ডিভাইস থেকে পাসওয়ার্ড ছাড়াই কেবল প্রোফাইল কার্ডে ক্লিক করে ঢোকার সুবিধা (অথবা লক পিন থাকলে পিন দিয়ে) পাওয়া যায়।',
          'Email verification protects recovery. Remembering this device keeps a quick sign-in card on this browser without storing your password.'
        )}

        <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
          <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                <MailCheck
                  className={`w-4 h-4 ${
                    firebaseUser?.emailVerified ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] font-semibold text-white">
                    {firebaseUser?.emailVerified
                      ? bn
                        ? 'ইমেইল ভেরিফায়েড'
                        : 'Email Verified'
                      : bn
                      ? 'ইমেইল ভেরিফায়েড নয়'
                      : 'Email Not Verified'}
                  </span>
                  {firebaseUser?.emailVerified && (
                    <span className="text-[11px] font-medium text-emerald-400">
                      · {bn ? 'সক্রিয়' : 'Confirmed'}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {user?.email}
                </div>
              </div>
            </div>

            {!firebaseUser?.emailVerified && (
              <button
                type="button"
                onClick={onResendVerification}
                disabled={saving}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-[11px] font-semibold shrink-0 cursor-pointer whitespace-nowrap transition disabled:opacity-50"
              >
                {bn ? 'ভেরিফাই লিংক পাঠান' : 'Send Link'}
              </button>
            )}
          </div>

          {features.allowQuickTapSavedAccounts && (
            <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-white">
                    {bn ? 'এই ডিভাইসে আমার অ্যাকাউন্ট মনে রাখুন' : 'Remember me on this device'}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                    {bn
                      ? 'সাইন-আউটের পর লগইন স্ক্রিনে দ্রুত প্রবেশের জন্য আপনার প্রোফাইল কার্ড দেখাবে (পাসওয়ার্ড কখনো সংরক্ষণ হয় না)।'
                      : 'Keep a quick sign-in profile card on the login screen after signing out. Passwords are never saved.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={savedOnDevice}
                onClick={onToggleSavedOnDevice}
                className={`w-11 h-6 rounded-full transition relative shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                  savedOnDevice ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 bg-white rounded-full shadow transition-transform ${
                    savedOnDevice ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Group 3: Quick App-Lock PIN */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">
              {bn ? 'অ্যাপ-লক পিন' : 'App-Lock PIN'}
            </span>
            {renderSecInfoBtn('appLockPin', 'অ্যাপ-লক পিনের কাজ জানুন')}
          </div>
          {user?.hasAppLockPin && (
            <span className="text-[11px] font-medium text-emerald-400 inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{bn ? 'অ্যাপ-লক পিন চালু' : 'App-Lock PIN Active'}</span>
            </span>
          )}
        </div>
        {renderSecInfoBox(
          'appLockPin',
          'এটি আপনার ফোনের বা ব্রাউজারের লোকাল সেফটি লক। চালু করলে প্রতিবার চ্যাটে ঢোকার সময় ৪-৬ ডিজিটের গোপন পিন চাইবে, যাতে অন্য কেউ আপনার ফোন হাতে পেলেও চ্যাট পড়তে না পারে।',
          'Adds a 4-6 digit lock screen whenever you open the app so nobody using your phone can read your chats.'
        )}

        <div className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[13px] font-medium text-slate-300">
                {t('secretPinLabel')}
              </label>
              {appLockPinInput.length > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {appLockPinInput.length}/6
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                value={appLockPinInput}
                onChange={(e) =>
                  setAppLockPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder={
                  user?.hasAppLockPin
                    ? bn
                      ? 'নতুন ৪-৬ ডিজিট পিন'
                      : 'New 4-6 digit PIN'
                    : t('secretPinPlaceholder')
                }
                className="w-full min-h-[40px] pl-3 pr-9 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 font-mono tracking-widest transition"
                maxLength={6}
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Toggle PIN visibility"
              >
                {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {bn
                ? 'অ্যাপ খুললে ৪-৬ ডিজিটের পিন দিয়ে ১ ক্লিকে আনলক হবে।'
                : 'Unlock app in 1 tap with a 4-6 digit PIN.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2">
              {user?.hasAppLockPin && (
                <>
                  <button
                    type="button"
                    onClick={onLockAppNow}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-medium cursor-pointer transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{bn ? 'এখনই লক করুন' : 'Lock Now'}</span>
                  </button>

                  {!features.forceAppLockPin && (
                    <button
                      type="button"
                      onClick={onRemoveAppLock}
                      disabled={saving}
                      className="px-3.5 py-2 bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {bn ? 'পিন বন্ধ করুন' : 'Remove PIN'}
                    </button>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onSavePin}
              disabled={saving || !pinDirty}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer transition whitespace-nowrap shrink-0 ml-auto"
            >
              {saving ? t('saving') : bn ? 'পিন সেট করুন' : 'Set App-Lock PIN'}
            </button>
          </div>
        </div>
      </div>

      {/* Group 4: Password Change / Recovery */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-semibold text-slate-400">
            {t('passwordChangeTitle')}
          </span>
          {hasPasswordProvider && (
            <span className="text-[11px] text-emerald-400 font-medium inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{bn ? 'সুরক্ষিত যাচাইকরণ' : 'Verified Update'}</span>
            </span>
          )}
        </div>

        <form
          onSubmit={onChangePassword}
          className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl space-y-4"
        >
          {hasPasswordProvider ? (
            <>
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-slate-300">
                    {t('currentPasswordLabel')} <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPassword ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder={t('currentPasswordPlaceholder')}
                      autoComplete="current-password"
                      required
                      className="w-full min-h-[40px] px-3 pr-9 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Toggle current password visibility"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-slate-300">
                      {t('newPasswordLabel')} <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={t('newPasswordPlaceholder')}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        className="w-full min-h-[40px] px-3 pr-9 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Toggle new password visibility"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {bn ? 'সর্বনিম্ন ৬ অক্ষরের হতে হবে।' : 'At least 6 characters.'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-slate-300">
                      {t('confirmPasswordLabel')} <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t('confirmPasswordPlaceholder')}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      className={`w-full min-h-[40px] px-3 py-2 bg-slate-900 border rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none transition ${
                        passwordsMismatch
                          ? 'border-rose-500/60 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                          : 'border-slate-700 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15'
                      }`}
                    />
                    <div className="text-[11px] min-h-[16px]">
                      {passwordsMatch && (
                        <span className="text-emerald-400">
                          {bn ? 'পাসওয়ার্ড মিলেছে' : 'Passwords match'}
                        </span>
                      )}
                      {passwordsMismatch && (
                        <span className="text-rose-400">
                          {bn ? 'পাসওয়ার্ড মিলছে না' : 'Passwords do not match'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={onSendResetEmail}
                  disabled={saving}
                  className="text-xs font-medium text-emerald-400 hover:underline disabled:opacity-50 cursor-pointer text-left"
                >
                  {t('forgotCurrentPasswordBtn')}
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    !currentPassword ||
                    newPassword.length < 6 ||
                    newPassword !== confirmPassword
                  }
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  {saving ? t('saving') : t('changePasswordBtn')}
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                {t('googleOnlyPasswordNotice')}
              </p>
              <div className="flex justify-end pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={onSendResetEmail}
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer transition whitespace-nowrap"
                >
                  {saving ? t('saving') : t('sendSetPasswordEmailBtn')}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
