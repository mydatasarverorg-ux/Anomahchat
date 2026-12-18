import { useState, useEffect, useRef } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlatform } from '../context/PlatformContext';
import { useModalHistory } from '../hooks/useModalHistory';
import { isUsernameAvailable } from '../services/chatService';
import { isSuperAdmin, SUPER_ADMIN_EMAIL, SUPPORT_DESK_ADDRESS } from '../services/adminService';
import { submitSupportTicket, subscribeToMySupportTickets } from '../services/supportService';
import { validateMobileNumber } from '../utils/phoneUtils';
import { getPhoneSlotStatus, type PhoneSlotStatus } from '../services/phoneRegistryService';
import { AppLogo } from './AppLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { QrScannerModal } from './QrScannerModal';
import { ProfileSecuritySection } from './profile/ProfileSecuritySection';
import { ProfileDevicesSection } from './profile/ProfileDevicesSection';
import { buildWallpaperReactStyle } from '../services/platformConfigService';
import { probeWallpaperImage } from '../utils/mediaUrl';
import type {
  SupportTicket,
  SupportTicketCategory,
  ThemeMode,
  WallpaperFitMode,
} from '../types/chat';
import {
  X,
  Check,
  User,
  Shield,
  Palette,
  Trash2,
  AlertCircle,
  Sun,
  Moon,
  Compass,
  ExternalLink,
  ArrowLeft,
  RefreshCw,
  Loader2,
  Bell,
  QrCode,
  Laptop,
  RotateCcw,
  ImagePlus,
  Shuffle,
  AtSign,
  LifeBuoy,
  Info,
  Send,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  Upload,
  HelpCircle,
  Copy,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from 'lucide-react';
import { compressAvatarForProfile, compressWallpaperForTheme } from '../utils/imageCompressor';
import {
  AVATAR_COLOR_PALETTE,
  MAX_AVATAR_URL_LENGTH,
  PRESET_EMOJI_AVATARS,
  generateInitialAvatarDataUrl,
} from '../utils/avatarUtils';
import {
  isDeviceAccountSaved,
  saveDeviceAccount,
  removeSavedDeviceAccount,
} from '../utils/accountShortcut';
import { APP_VERSION, isUpdateAvailable, isNativeApkApp } from '../utils/appVersion';
import { getLatestRelease } from '../services/updateService';
import {
  isAppNotificationSupported,
  getAppNotificationPermission,
  requestAppNotificationPermission,
  type AppNotificationPermission,
} from '../services/notificationService';

export type ProfileTabId =
  | 'profile'
  | 'security'
  | 'devices'
  | 'appearance'
  | 'support'
  | 'about'
  | 'language'
  | 'danger';

export function ProfileModal({
  onClose,
  onOpenAdmin,
  onOpenShareQR,
  initialTab = 'profile',
}: {
  onClose: () => void;
  onOpenAdmin?: () => void;
  onOpenShareQR?: () => void;
  initialTab?: ProfileTabId;
}) {
  const {
    user,
    firebaseUser,
    updateProfile,
    setAppLockPin,
    clearAppLockPin,
    lockAppNow,
    resendVerificationEmail,
    changePassword,
    sendPasswordReset,
    theme,
    setTheme,
    requestAccountDeletion,
    userSessions,
    currentDeviceId,
    deviceLimitsSummary,
    isVerifiedSuperAdmin,
    approvePendingDevice,
    acknowledgeAdminAlert,
    blockDeviceWithVerification,
    trustOrUntrustDevice,
    logoutAllOtherDevices,
    removeDeviceHistoryItem,
    forceLogoutOtherDevice,
    globalSecuritySettings,
    publicAuthFlags,
    updateOptionalDevice2FA,
    approveDeviceByQr,
  } = useAuth();

  const { language, setLanguage, t } = useLanguage();
  const { features, aboutConfig, activeCustomThemes } = usePlatform();
  const activeCustomTheme =
    activeCustomThemes.find((ct) => ct.id === user?.customThemeId) || null;
  const bn = language === 'bn';
  const isUserSuperAdmin = isSuperAdmin(user?.email) && Boolean(firebaseUser?.emailVerified);

  const [activeTab, setActiveTab] = useState<ProfileTabId>(
    initialTab === 'language' ? 'appearance' : initialTab
  );
  const [appearanceSection, setAppearanceSection] = useState<'themes' | 'wallpaper' | 'prefs'>(
    initialTab === 'language' ? 'prefs' : 'themes'
  );
  const [openProfileInfo, setOpenProfileInfo] = useState<string | null>(null);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [personalPreviewExpanded, setPersonalPreviewExpanded] = useState(false);

  // Profile Fields
  const defaultAbout = 'Available | Using Anomah Chat';
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [about, setAbout] = useState(user?.about || defaultAbout);
  const [photoURL, setPhotoURL] = useState(user?.photoURL || '');
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [colorSeedIndex, setColorSeedIndex] = useState(() =>
    Math.floor(Math.random() * AVATAR_COLOR_PALETTE.length)
  );
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [discoverableByPhone, setDiscoverableByPhone] = useState(
    user?.discoverableByPhone === true
  );
  const [phoneSlotStatus, setPhoneSlotStatus] = useState<PhoneSlotStatus | null>(null);

  // Security Fields
  const [username, setUsername] = useState(user?.username || '');
  const [appLockPinInput, setAppLockPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');
  const [savedOnDevice, setSavedOnDevice] = useState(() => isDeviceAccountSaved(user?.userId));

  // Password Change Fields (ephemeral, cleared on tab change)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );

  // Account Deletion Confirmation
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);

  // Devices & QR
  const [blockedWarningBanner, setBlockedWarningBanner] = useState<{
    label: string;
    resetSent: boolean;
  } | null>(null);
  const [showDeviceQrScanner, setShowDeviceQrScanner] = useState(false);
  const [qrApproveBusy, setQrApproveBusy] = useState(false);

  // Status & Messages
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusMessage, setUpdateStatusMessage] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<AppNotificationPermission>(() =>
    getAppNotificationPermission()
  );

  // Support Desk State
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [supportCategory, setSupportCategory] = useState<SupportTicketCategory>('bug');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportBody, setSupportBody] = useState('');
  const [supportBusy, setSupportBusy] = useState(false);

  // Personal Chat Wallpaper State
  const [personalWallpaperDraft, setPersonalWallpaperDraft] = useState(
    user?.customWallpaperUrl || ''
  );
  const [personalWallpaperDim, setPersonalWallpaperDim] = useState(
    typeof user?.customWallpaperDim === 'number' ? user.customWallpaperDim : 0
  );
  const [personalWallpaperOverlayColor, setPersonalWallpaperOverlayColor] = useState(
    user?.customWallpaperOverlayColor || (theme === 'minimal-light' ? '#ffffff' : '#060a14')
  );
  const [personalWallpaperBlur, setPersonalWallpaperBlur] = useState(
    typeof user?.customWallpaperBlur === 'number' ? user.customWallpaperBlur : 0
  );
  const [personalWallpaperFit, setPersonalWallpaperFit] = useState<WallpaperFitMode>(
    user?.customWallpaperFit || 'cover'
  );
  const [personalWallpaperBusy, setPersonalWallpaperBusy] = useState(false);
  const [personalWallpaperMsg, setPersonalWallpaperMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const personalWallpaperFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPersonalWallpaperDraft(user?.customWallpaperUrl || '');
    setPersonalWallpaperDim(
      typeof user?.customWallpaperDim === 'number' ? user.customWallpaperDim : 0
    );
    setPersonalWallpaperOverlayColor(
      user?.customWallpaperOverlayColor || (theme === 'minimal-light' ? '#ffffff' : '#060a14')
    );
    setPersonalWallpaperBlur(
      typeof user?.customWallpaperBlur === 'number' ? user.customWallpaperBlur : 0
    );
    setPersonalWallpaperFit(user?.customWallpaperFit || 'cover');
  }, [
    user?.customWallpaperUrl,
    user?.customWallpaperDim,
    user?.customWallpaperOverlayColor,
    user?.customWallpaperBlur,
    user?.customWallpaperFit,
    theme,
  ]);

  const flashSuccess = (msg: string, ms = 3500) => {
    setErrorMessage(null);
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), ms);
  };

  const toggleProfileInfo = (key: string) =>
    setOpenProfileInfo((prev) => (prev === key ? null : key));

  const renderProfileInfoBtn = (key: string, label: string) => (
    <button
      type="button"
      onClick={() => toggleProfileInfo(key)}
      aria-label={label}
      aria-expanded={openProfileInfo === key}
      className={`p-0.5 rounded-full transition cursor-pointer shrink-0 ${
        openProfileInfo === key
          ? 'text-emerald-400'
          : 'text-slate-500 hover:text-emerald-400'
      }`}
    >
      <HelpCircle className="w-3.5 h-3.5" />
    </button>
  );

  const renderProfileInfoBox = (key: string, textBn: string, textEn: string) =>
    openProfileInfo === key ? (
      <p className="text-[11px] leading-relaxed text-emerald-200/95 bg-emerald-950/35 border border-emerald-500/25 rounded-xl px-3 py-2 mt-1.5">
        {bn ? textBn : textEn}
      </p>
    ) : null;

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab === 'language' ? 'appearance' : initialTab);
      if (initialTab === 'language') {
        setAppearanceSection('prefs');
      }
    }
  }, [initialTab]);

  useEffect(() => {
    setAvatarLoadError(false);
  }, [photoURL]);

  useEffect(() => {
    const syncNotif = () => setNotifPermission(getAppNotificationPermission());
    window.addEventListener('anomah_notification_permission_changed', syncNotif);
    window.addEventListener('focus', syncNotif);
    return () => {
      window.removeEventListener('anomah_notification_permission_changed', syncNotif);
      window.removeEventListener('focus', syncNotif);
    };
  }, []);

  useEffect(() => {
    if (!user?.userId || !features.enableSupportDesk) {
      setSupportTickets([]);
      return;
    }
    return subscribeToMySupportTickets(user.userId, setSupportTickets);
  }, [user?.userId, features.enableSupportDesk]);

  const handleCheckForUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateStatusMessage(null);
    try {
      if (!isNativeApkApp()) {
        if ('serviceWorker' in navigator) {
          try {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (const r of regs) {
              await r.update();
            }
          } catch {
            // Ignore SW update error
          }
        }
        setUpdateStatusMessage(
          bn
            ? 'ওয়েব/পিডব্লিউএ: ব্রাউজারে অ্যাপ সর্বদা লাইভ আপ-টু-ডেট থাকে!'
            : 'Web / PWA: Kept live and up-to-date automatically!'
        );
        return;
      }

      const latest = await getLatestRelease();
      if (latest && isUpdateAvailable(latest)) {
        window.dispatchEvent(
          new CustomEvent('anomah_open_update_modal', { detail: { release: latest } })
        );
        setUpdateStatusMessage(
          bn
            ? `নতুন APK সংস্করণ পাওয়া গেছে (v${latest.versionName})!`
            : `New APK version found (v${latest.versionName})!`
        );
      } else {
        setUpdateStatusMessage(
          bn
            ? `আপনার APK অ্যাপ আপ-টু-ডেট (v${APP_VERSION.versionName})`
            : `Already on latest APK build (v${APP_VERSION.versionName})`
        );
      }
    } catch {
      setUpdateStatusMessage(bn ? 'আপডেট চেক করতে ব্যর্থ হয়েছে' : 'Failed to check updates');
    } finally {
      setCheckingUpdate(false);
    }
  };


  const handleGalleryPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage(
        bn
          ? 'অনুগ্রহ করে একটি বৈধ ছবি ফাইল নির্বাচন করুন।'
          : 'Please choose a valid image file from your gallery.'
      );
      return;
    }

    setUploadingAvatar(true);
    setErrorMessage(null);
    try {
      const compressed = await compressAvatarForProfile(file);
      if (!compressed || compressed.length > MAX_AVATAR_URL_LENGTH) {
        throw new Error(
          bn
            ? 'ছবিটি অনেক বড়। অনুগ্রহ করে তুলনামূলক ছোট বা সাধারণ ছবি বেছে নিন।'
            : 'Image is too large even after optimization. Please select another photo.'
        );
      }
      setAvatarLoadError(false);
      setPhotoURL(compressed);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : bn
          ? 'গ্যালারি থেকে ছবি প্রক্রিয়াকরণ করা যায়নি।'
          : 'Could not process the selected gallery photo.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePickInitialAvatar = (advanceColor = false) => {
    const nextIdx = advanceColor
      ? (colorSeedIndex + 1) % AVATAR_COLOR_PALETTE.length
      : colorSeedIndex;
    setColorSeedIndex(nextIdx);
    const labelName = displayName.trim() || user?.displayName || user?.email || 'A';
    setAvatarLoadError(false);
    setPhotoURL(generateInitialAvatarDataUrl(labelName, { colorIndex: nextIdx }));
  };

  const lastSyncedSnapshotRef = useRef<{
    userId?: string;
    displayName: string;
    about: string;
    photoURL: string;
    phoneNumber: string;
    discoverableByPhone: boolean;
    username: string;
  } | null>(null);

  useEffect(() => {
    const serverDisplayName = user?.displayName || '';
    const serverAbout = user?.about || defaultAbout;
    const serverPhotoURL = user?.photoURL || '';
    const serverPhoneNumber = user?.phoneNumber || '';
    const serverDiscoverable = user?.discoverableByPhone === true;
    const serverUsername = user?.username || '';
    const prev = lastSyncedSnapshotRef.current;

    if (!prev || prev.userId !== user?.userId) {
      setDisplayName(serverDisplayName);
      setAbout(serverAbout);
      setPhotoURL(serverPhotoURL);
      setPhoneNumber(serverPhoneNumber);
      setDiscoverableByPhone(serverDiscoverable);
      setUsername(serverUsername);
      setSavedOnDevice(isDeviceAccountSaved(user?.userId));
      setAppLockPinInput('');
      setShowPin(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setErrorMessage(null);
      setSuccessMessage(null);
    } else {
      if (prev.displayName !== serverDisplayName) setDisplayName(serverDisplayName);
      if (prev.about !== serverAbout) setAbout(serverAbout);
      if (prev.photoURL !== serverPhotoURL) setPhotoURL(serverPhotoURL);
      if (prev.phoneNumber !== serverPhoneNumber) setPhoneNumber(serverPhoneNumber);
      if (prev.discoverableByPhone !== serverDiscoverable) setDiscoverableByPhone(serverDiscoverable);
      if (prev.username !== serverUsername) setUsername(serverUsername);
    }

    lastSyncedSnapshotRef.current = {
      userId: user?.userId,
      displayName: serverDisplayName,
      about: serverAbout,
      photoURL: serverPhotoURL,
      phoneNumber: serverPhoneNumber,
      discoverableByPhone: serverDiscoverable,
      username: serverUsername,
    };
  }, [
    user?.userId,
    user?.username,
    user?.displayName,
    user?.about,
    user?.photoURL,
    user?.phoneNumber,
    user?.discoverableByPhone,
  ]);

  useEffect(() => {
    setAppLockPinInput('');
    setShowPin(false);
  }, [user?.hasAppLockPin]);

  useEffect(() => {
    if (activeTab !== 'security') {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
    }
  }, [activeTab]);

  useModalHistory(true, onClose);

  useEffect(() => {
    const clean = username.trim().toLowerCase().replace(/^@/, '');
    if (!clean || clean === (user?.username || '') || clean.length < 3) {
      setUsernameStatus('idle');
      return;
    }

    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      const avail = await isUsernameAvailable(clean, user?.userId);
      setUsernameStatus(avail ? 'available' : 'taken');
    }, 400);

    return () => clearTimeout(timer);
  }, [username, user]);

  useEffect(() => {
    const check = validateMobileNumber(phoneNumber, language);
    if (!check.valid) {
      setPhoneSlotStatus(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const st = await getPhoneSlotStatus(check.normalized, features.maxAccountsPerPhone);
      if (!cancelled) setPhoneSlotStatus(st);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneNumber, language, features.maxAccountsPerPhone]);

  const cleanUsernameInput = username.trim().toLowerCase().replace(/^@/, '');

  const hasProfileChanges =
    displayName.trim() !== (user?.displayName || '').trim() ||
    about.trim() !== (user?.about || defaultAbout).trim() ||
    photoURL !== (user?.photoURL || '') ||
    cleanUsernameInput !== (user?.username || '');

  const hasPrivacyChanges =
    phoneNumber.trim() !== (user?.phoneNumber || '').trim() ||
    discoverableByPhone !== (user?.discoverableByPhone === true);

  const handleResetProfileDraft = () => {
    setDisplayName(user?.displayName || '');
    setAbout(user?.about || defaultAbout);
    setPhotoURL(user?.photoURL || '');
    setUsername(user?.username || '');
    setErrorMessage(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveName = features.allowProfileNameEdit
      ? displayName.trim()
      : (user?.displayName || displayName).trim();
    if (!effectiveName) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const cleanUsername = features.allowUsernameChange
        ? username.trim().toLowerCase().replace(/^@/, '')
        : (user?.username || '');
      if (features.allowUsernameChange && cleanUsername && cleanUsername !== (user?.username || '')) {
        if (cleanUsername.length < 3) {
          throw new Error(t('usernameMinLength'));
        }
        const avail = await isUsernameAvailable(cleanUsername, user?.userId);
        if (!avail) {
          throw new Error(t('usernameTakenError'));
        }
      }

      const effectiveAbout = features.allowAboutBioEdit ? about.trim() : (user?.about || defaultAbout);
      const effectivePhoto = features.allowAvatarUpload ? photoURL : (user?.photoURL || '');

      await updateProfile(
        effectiveName,
        effectiveAbout,
        effectivePhoto,
        cleanUsername
      );

      flashSuccess(t('profileSavedSuccess'), 3000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t('profileUpdateError'));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrivacySettings = async () => {
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const phoneCheck = validateMobileNumber(phoneNumber, language);
      if (!phoneCheck.valid) {
        throw new Error(
          phoneCheck.error ||
            (bn ? 'দয়া করে সঠিক মোবাইল নম্বর দিন।' : 'Please enter a valid mobile number.')
        );
      }

      await updateProfile(
        user?.displayName || displayName.trim(),
        user?.about || about.trim(),
        user?.photoURL || photoURL,
        undefined,
        phoneCheck.normalized,
        features.allowPhoneDiscovery ? discoverableByPhone : false
      );

      flashSuccess(t('profileSavedSuccess'), 3000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t('profileUpdateError'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitSupportMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSupportBusy(true);
    setErrorMessage(null);
    try {
      await submitSupportTicket(
        user,
        {
          category: supportCategory,
          subject: supportSubject,
          body: supportBody,
        },
        features.dailyReportLimit
      );
      setSupportSubject('');
      setSupportBody('');
      flashSuccess(
        bn
          ? 'আপনার মেইল/রিপোর্ট সফলভাবে Anomah Support Desk-এ পাঠানো হয়েছে!'
          : 'Your message has been delivered to Anomah Support Desk!',
        4000
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to submit support message.');
    } finally {
      setSupportBusy(false);
    }
  };

  const handleSavePin = async () => {
    if (!appLockPinInput.trim()) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      if (appLockPinInput.length < 4 || appLockPinInput.length > 6) {
        throw new Error(t('pinMinLengthError'));
      }
      await setAppLockPin(appLockPinInput.trim());
      setAppLockPinInput('');
      flashSuccess(t('profileSavedSuccess'), 3000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t('profileUpdateError'));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAppLock = async () => {
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await clearAppLockPin();
      setAppLockPinInput('');
      flashSuccess(
        bn ? 'অ্যাপ-লক পিন মুছে ফেলা হয়েছে।' : 'Quick App-Lock PIN removed.',
        3000
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to remove App-Lock PIN.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasPasswordProvider) return;
    if (!currentPassword) {
      setErrorMessage(t('currentPasswordRequiredError'));
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage(t('passwordMinLengthError'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(t('passwordMismatchError'));
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      flashSuccess(t('passwordChangedSuccess'), 4000);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to update password.';
      const lower = rawMsg.toLowerCase();
      if (lower.includes('incorrect')) {
        setErrorMessage(
          bn
            ? 'বর্তমান (পুরনো) পাসওয়ার্ডটি সঠিক নয়। অনুগ্রহ করে যাচাই করে আবার চেষ্টা করুন।'
            : rawMsg
        );
      } else if (lower.includes('too many failed')) {
        setErrorMessage(
          bn
            ? 'অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
            : rawMsg
        );
      } else if (lower.includes('must be different')) {
        setErrorMessage(t('samePasswordError'));
      } else {
        setErrorMessage(rawMsg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!user?.email) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await sendPasswordReset(user.email);
      flashSuccess(t('recoveryEmailSent', { email: user.email }), 4000);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : t('recoveryEmailFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmScheduleDelete = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'DELETE') {
      setErrorMessage(t('confirmDeleteErrorText'));
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      await requestAccountDeletion();
      setConfirmDeleteModal(false);
      onClose();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to schedule deletion.');
    } finally {
      setSaving(false);
    }
  };

  const activeDevicesCount = userSessions.filter((s) => s.status === 'active').length;
  const alertDeviceCount = userSessions.filter(
    (s) =>
      s.status === 'pending_approval' ||
      (s.status === 'active' && s.adminAlertPending)
  ).length;

  type NavItem = {
    id: ProfileTabId;
    label: string;
    icon: typeof User;
    danger?: boolean;
    adminProtected?: boolean;
  };

  const navGroups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: bn ? 'অ্যাকাউন্ট' : 'Account',
      items: [
        { id: 'profile', label: t('tabProfile'), icon: User },
        {
          id: 'security',
          label: bn ? 'প্রাইভেসি ও নিরাপত্তা' : 'Privacy & Security',
          icon: Shield,
        },
        { id: 'devices', label: bn ? 'ডিভাইস ও 2FA' : 'Devices & 2FA', icon: Laptop },
      ],
    },
    {
      title: bn ? 'পছন্দসমূহ' : 'Preferences',
      items: [
        {
          id: 'appearance',
          label: bn ? 'থিম, ভাষা ও অ্যালার্ট' : 'Preferences',
          icon: Palette,
        },
      ],
    },
    ...(features.enableSupportDesk || features.enableAboutPage
      ? [
          {
            title: bn ? 'সহায়তা ও তথ্য' : 'Help & About',
            items: [
              ...(features.enableSupportDesk
                ? [
                    {
                      id: 'support' as ProfileTabId,
                      label: bn ? 'সাপোর্ট ডেস্ক' : 'Support Desk',
                      icon: LifeBuoy,
                    },
                  ]
                : []),
              ...(features.enableAboutPage
                ? [
                    {
                      id: 'about' as ProfileTabId,
                      label: bn ? 'অ্যাপ সম্পর্কে' : 'About Anomah Chat',
                      icon: Info,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(isUserSuperAdmin || features.allowSelfAccountDeletion
      ? [
          {
            title: bn ? 'সুরক্ষা ও নিয়ন্ত্রণ' : 'Account Control',
            items: [
              isUserSuperAdmin
                ? {
                    id: 'danger' as ProfileTabId,
                    label: bn ? 'অ্যাকাউন্ট সুরক্ষা' : 'Account Protection',
                    icon: Shield,
                    adminProtected: true,
                  }
                : {
                    id: 'danger' as ProfileTabId,
                    label: t('tabDanger'),
                    icon: Trash2,
                    danger: true,
                  },
            ],
          },
        ]
      : []),
  ];

  const flatNavItems = navGroups.flatMap((g) => g.items);

  const cooldownInfo = (() => {
    if (!user?.lastPhoneChangedAt || user.phoneChangeCooldownBypass || features.phoneChangeCooldownDays <= 0) {
      return null;
    }
    const lastMs = new Date(user.lastPhoneChangedAt).getTime();
    const cooldownMs = features.phoneChangeCooldownDays * 24 * 60 * 60 * 1000;
    if (!Number.isFinite(lastMs) || Date.now() - lastMs >= cooldownMs) return null;
    return Math.max(
      1,
      Math.ceil((cooldownMs - (Date.now() - lastMs)) / (24 * 60 * 60 * 1000))
    );
  })();

  const effectiveAvatarSrc =
    !avatarLoadError && photoURL
      ? photoURL
      : generateInitialAvatarDataUrl(displayName || user?.displayName || user?.email || 'A', {
          seed: user?.userId,
        });

  const renderAvatar = (sizeClass: string, ringClass = 'border border-slate-700') => {
    if (avatarLoadError && !photoURL) {
      return (
        <div
          className={`${sizeClass} ${ringClass} rounded-full bg-slate-800 flex items-center justify-center text-sm font-bold text-emerald-400 shrink-0`}
        >
          {(displayName || user?.email || 'A').slice(0, 1).toUpperCase()}
        </div>
      );
    }
    return (
      <img
        src={effectiveAvatarSrc}
        alt={displayName || 'Profile avatar'}
        referrerPolicy="no-referrer"
        onError={() => setAvatarLoadError(true)}
        className={`${sizeClass} ${ringClass} rounded-full object-cover bg-slate-800 shrink-0`}
      />
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in select-none safe-area-container">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl h-[93vh] sm:h-[88vh] max-h-[800px] flex flex-col shadow-2xl overflow-hidden relative">
        {/* Clean Single-Row Modal Header */}
        <div className="h-14 px-4 sm:px-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer border border-slate-800 whitespace-nowrap shrink-0"
              title={t('backToMessenger')}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">{t('backToMessenger')}</span>
              <span className="sm:hidden">{t('close')}</span>
            </button>
            <h2 className="text-sm font-bold text-white tracking-tight truncate">
              {t('settingsTitle')}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isUserSuperAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="sm:hidden px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{bn ? 'অ্যাডমিন' : 'Admin'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer shrink-0"
              title={t('close')}
              aria-label={t('close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Standard 2-Pane Settings Layout */}
        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
          {/* Mobile Horizontal Underline Navigation */}
          <div className="sm:hidden bg-slate-950/70 border-b border-slate-800 px-2 flex items-center gap-1 overflow-x-auto scrollbar-none shrink-0">
            {flatNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 min-h-[42px] text-xs font-medium transition cursor-pointer shrink-0 whitespace-nowrap border-b-2 ${
                    isActive
                      ? item.danger
                        ? 'border-rose-500 text-rose-400'
                        : 'border-emerald-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'devices' && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      ({activeDevicesCount})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop Left Navigation Sidebar */}
          <aside className="hidden sm:flex w-60 bg-slate-950/70 border-r border-slate-800 p-3 flex-col justify-between shrink-0 overflow-y-auto">
            <div className="space-y-4">
              {/* Compact Identity Card */}
              <div className="flex items-center gap-3 px-2 py-2 border-b border-slate-800 pb-3">
                {renderAvatar('w-10 h-10')}
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold text-white block truncate">
                    {displayName || t('noName')}
                  </span>
                  <span className="text-[11px] text-slate-400 block truncate mt-0.5">
                    {user?.username ? `@${user.username}` : user?.email}
                  </span>
                </div>
              </div>

              {/* Grouped Sidebar Sections */}
              <nav className="space-y-4" aria-label="Settings navigation">
                {navGroups.map((group) => (
                  <div key={group.title} className="space-y-1">
                    <div className="px-2.5 pb-0.5 text-[11px] font-semibold text-slate-400">
                      {group.title}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveTab(item.id)}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer w-full text-left whitespace-nowrap ${
                              isActive
                                ? item.danger
                                  ? 'bg-rose-500/10 text-rose-300 border border-rose-500/25'
                                  : item.adminProtected
                                  ? 'bg-slate-800 text-emerald-400 border border-emerald-500/25'
                                  : 'bg-slate-800 text-white border border-slate-700/80'
                                : item.danger
                                ? 'text-rose-400 hover:bg-rose-500/10 border border-transparent'
                                : item.adminProtected
                                ? 'text-emerald-400 hover:bg-slate-800/50 border border-transparent'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.id === 'devices' && (
                              <span className="flex items-center gap-1.5 shrink-0">
                                {alertDeviceCount > 0 && (
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                                )}
                                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                                  {activeDevicesCount}
                                </span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>

              {/* Super Admin Console Shortcut */}
              {isUserSuperAdmin && onOpenAdmin && (
                <div className="pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10 border border-slate-800 transition cursor-pointer w-full whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">{t('superAdminBadge')}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
                  </button>
                </div>
              )}
            </div>

            {/* Sidebar Footer (Install / Version) */}
            <div className="space-y-2 pt-3 mt-4 border-t border-slate-800">
              <PWAInstallButton variant="sidebar" />

              {isNativeApkApp() && features.enableManualUpdateCheck && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] text-slate-400">
                      {bn ? 'অ্যাপ সংস্করণ' : 'Version'}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-300">
                      v{APP_VERSION.versionName}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCheckForUpdates}
                    disabled={checkingUpdate}
                    className="w-full py-2 px-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl text-[11px] font-medium border border-slate-800 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {checkingUpdate ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
                        <span>{bn ? 'যাচাই হচ্ছে...' : 'Checking...'}</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3 h-3 text-emerald-400" />
                        <span>{bn ? 'আপডেট চেক করুন' : 'Check Updates'}</span>
                      </>
                    )}
                  </button>

                  {updateStatusMessage && (
                    <p className="text-[11px] text-center text-slate-400 px-1 leading-snug">
                      {updateStatusMessage}
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Right Content Canvas */}
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-900">
            <div className="flex-1 overflow-y-auto p-4 sm:p-7">
              <div className="max-w-3xl mx-auto">
                {successMessage && (
                  <div className="mb-5 px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs rounded-xl flex items-center gap-2.5">
                    <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>{successMessage}</span>
                  </div>
                )}

                {errorMessage && (
                  <div className="mb-5 px-4 py-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs rounded-xl flex items-center gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* TAB 1: Profile Info */}
                {activeTab === 'profile' && (
                  <form id="profile-form" onSubmit={handleSaveProfile} className="space-y-6">
                    {/* Live Friend-View Identity Card Preview */}
                    <div className="p-4 sm:p-5 bg-slate-950/50 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        {renderAvatar(
                          'w-16 h-16',
                          'border-2 border-emerald-500/70'
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-base font-bold text-white tracking-tight truncate">
                              {displayName || t('noName')}
                            </h4>
                            {hasProfileChanges && (
                              <span className="text-[11px] font-medium text-amber-400">
                                · {bn ? 'প্রিভিউ' : 'Preview'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 truncate max-w-md">
                            {about.trim() || defaultAbout}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400 pt-0.5">
                            {cleanUsernameInput && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(`@${cleanUsernameInput}`);
                                    setCopiedUsername(true);
                                    setTimeout(() => setCopiedUsername(false), 1800);
                                  }}
                                  className="font-mono text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                                  title={bn ? 'ইউজারনেম কপি করুন' : 'Copy @username'}
                                >
                                  <span>@{cleanUsernameInput}</span>
                                  {copiedUsername ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-70" />
                                  )}
                                </button>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="truncate">{user?.email}</span>
                          </div>
                        </div>
                      </div>

                      {features.enableProfileShare && onOpenShareQR && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenShareQR();
                          }}
                          className="self-start sm:self-center px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <QrCode className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{bn ? 'আমার QR কোড' : 'My QR Code'}</span>
                        </button>
                      )}
                    </div>

                    {/* Avatar Selection Studio */}
                    {features.allowAvatarUpload && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="flex items-center gap-1.5">
                          <label className="text-xs font-semibold text-slate-400">
                            {t('chooseAvatar')}
                          </label>
                          {renderProfileInfoBtn('avatarHelp', 'অ্যাভাটার পরিবর্তনের নিয়ম জানুন')}
                        </div>
                        {firebaseUser?.photoURL &&
                          photoURL !== firebaseUser.photoURL && (
                            <button
                              type="button"
                              onClick={() => setPhotoURL(firebaseUser.photoURL || '')}
                              className="text-[11px] font-medium text-emerald-400 hover:underline cursor-pointer"
                            >
                              {bn ? 'Google ছবি ব্যবহার করুন' : 'Use Google Photo'}
                            </button>
                          )}
                      </div>
                      {renderProfileInfoBox(
                        'avatarHelp',
                        'গ্যালারি থেকে নিজের যেকোনো ছবি আপলোড করুন, অথবা আপনার নামের প্রথম অক্ষর দিয়ে রঙিন আইকন ও প্রিসেট ইমোজি থেকে বেছে নিন। পরিবর্তন শেষে নিচে "প্রোফাইল সেভ করুন" বাটনে ক্লিক করতে ভুলবেন না।',
                        'Upload a photo from your gallery, generate a colored initial letter avatar, or choose a preset emoji, then click Save below.'
                      )}

                      <div className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl space-y-4">
                        {/* Gallery Upload + Initial Letter Color Picker Row */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            ref={avatarFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleGalleryPhotoSelect}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingAvatar}
                            onClick={() => avatarFileInputRef.current?.click()}
                            className="px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
                          >
                            {uploadingAvatar ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <ImagePlus className="w-4 h-4" />
                            )}
                            <span>
                              {uploadingAvatar
                                ? bn
                                  ? 'প্রসেস হচ্ছে...'
                                  : 'Processing...'
                                : bn
                                ? 'গ্যালারি থেকে ছবি দিন'
                                : 'Upload from Gallery'}
                            </span>
                          </button>

                          <div className="inline-flex items-center rounded-xl border border-slate-700/80 bg-slate-900/90 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handlePickInitialAvatar(false)}
                              className="px-3 py-2.5 hover:bg-slate-800 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
                              title={bn ? 'নামের প্রথম অক্ষরের ছবি' : 'Use Initial Letter Avatar'}
                            >
                              <span className="w-4 h-4 rounded-full bg-gradient-to-br from-emerald-500 to-sky-500 text-white text-[10px] font-bold inline-flex items-center justify-center">
                                {(displayName || user?.displayName || 'A').trim().slice(0, 1).toUpperCase()}
                              </span>
                              <span>{bn ? 'নামের অক্ষর' : 'Letter Avatar'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePickInitialAvatar(true)}
                              className="px-2.5 py-2.5 border-l border-slate-700/80 hover:bg-slate-800 text-sky-400 text-xs font-medium inline-flex items-center gap-1 transition cursor-pointer"
                              title={bn ? 'রঙ বদলান' : 'Shuffle Color'}
                              aria-label={bn ? 'রঙ বদলান' : 'Shuffle Color'}
                            >
                              <Shuffle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Emoji Avatar Presets */}
                        <div className="space-y-2 pt-3 border-t border-slate-800/60">
                          <div className="text-[11px] font-medium text-slate-400">
                            {bn ? 'প্রিসেট ইমোজি অ্যাভাটার' : 'Preset Emoji Avatars'}
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            {PRESET_EMOJI_AVATARS.map((item) => {
                              const isSelected = photoURL === item.url;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setPhotoURL(item.url)}
                                  className={`relative w-10 h-10 rounded-full cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                                    isSelected
                                      ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-900 opacity-100 scale-105'
                                      : 'opacity-85 hover:opacity-100 border border-slate-800'
                                  }`}
                                  aria-label={`Emoji avatar ${item.label}`}
                                  aria-pressed={isSelected}
                                  title={item.label}
                                >
                                  <img
                                    src={item.url}
                                    alt={item.label}
                                    className="w-full h-full rounded-full object-cover bg-slate-800"
                                  />
                                  {isSelected && (
                                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                                      <Check className="w-2.5 h-2.5" />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                    )}

                    {/* Section 1: Public Profile Fields */}
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5 px-0.5">
                        <span className="text-xs font-semibold text-slate-400">
                          {bn ? 'প্রাথমিক পরিচয়' : 'Public Identity'}
                        </span>
                        {renderProfileInfoBtn('identityFields', 'প্রোফাইল তথ্যের কাজ জানুন')}
                      </div>
                      {renderProfileInfoBox(
                        'identityFields',
                        'আপনার প্রদর্শিত নাম ও বায়ো চ্যাটে আপনার পরিচিত বন্ধুরা দেখতে পাবেন। আর ইউজারনেম দিয়ে নতুন কেউ আপনার ইমেইল বা ফোন নম্বর না জেনেই আপনাকে খুঁজে মেসেজ করতে পারবেন।',
                        'Your display name and bio are visible to friends. Your @username lets others find you without sharing your email or phone.'
                      )}

                      <div className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block text-[13px] font-medium text-slate-300">
                            {t('displayNameLabel')}
                          </label>
                          <input
                            type="text"
                            value={displayName}
                            disabled={!features.allowProfileNameEdit}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="w-full min-h-[42px] px-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition disabled:opacity-60"
                            placeholder={t('displayNamePlaceholder')}
                            required
                          />
                        </div>

                        {features.allowAboutBioEdit && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="block text-[13px] font-medium text-slate-300">
                              {t('aboutLabel')}
                            </label>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400">
                              {about.length}/150
                            </span>
                          </div>
                          <input
                            type="text"
                            value={about}
                            onChange={(e) => setAbout(e.target.value)}
                            className="w-full min-h-[42px] px-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition"
                            placeholder={t('aboutPlaceholder')}
                            maxLength={150}
                          />
                        </div>
                        )}

                        {features.allowUsernameChange && (
                        <div className="space-y-1.5 sm:col-span-2 pt-3 border-t border-slate-800/60">
                          <label className="block text-[13px] font-medium text-slate-300">
                            {t('uniqueUsernameLabel')}
                          </label>
                          <div className="relative">
                            <AtSign className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={username}
                              onChange={(e) => setUsername(e.target.value)}
                              placeholder={t('usernamePlaceholder')}
                              className="w-full min-h-[42px] pl-10 pr-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-[13px] text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition"
                            />
                          </div>
                          <div className="text-[11px] min-h-[16px]">
                            {usernameStatus === 'checking' && (
                              <span className="text-slate-400">{t('checkingUsername')}</span>
                            )}
                            {usernameStatus === 'available' && (
                              <span className="text-emerald-400">{t('usernameAvailable')}</span>
                            )}
                            {usernameStatus === 'taken' && (
                              <span className="text-rose-400">{t('usernameTaken')}</span>
                            )}
                            {usernameStatus === 'idle' && (
                              <span className="text-slate-400">
                                {bn
                                  ? 'বন্ধুরা @username দিয়ে আপনাকে সরাসরি খুঁজে পাবে।'
                                  : 'Friends can find you directly via @username.'}
                              </span>
                            )}
                          </div>
                        </div>
                        )}
                      </div>
                    </div>
                  </form>
                )}

                {/* TAB 2: Privacy & Security */}
                {activeTab === 'security' && (
                  <ProfileSecuritySection
                    language={language}
                    t={t}
                    user={user}
                    firebaseUser={firebaseUser}
                    hasPasswordProvider={hasPasswordProvider}
                    saving={saving}
                    phoneNumber={phoneNumber}
                    setPhoneNumber={setPhoneNumber}
                    discoverableByPhone={discoverableByPhone}
                    setDiscoverableByPhone={setDiscoverableByPhone}
                    phoneSlotStatus={phoneSlotStatus}
                    cooldownInfo={cooldownInfo}
                    hasPrivacyChanges={hasPrivacyChanges}
                    onSavePrivacySettings={handleSavePrivacySettings}
                    appLockPinInput={appLockPinInput}
                    setAppLockPinInput={setAppLockPinInput}
                    showPin={showPin}
                    setShowPin={setShowPin}
                    savedOnDevice={savedOnDevice}
                    onToggleSavedOnDevice={() => {
                      if (!user?.userId) return;
                      if (savedOnDevice) {
                        removeSavedDeviceAccount(user.userId);
                        setSavedOnDevice(false);
                        flashSuccess(
                          bn
                            ? 'এই ডিভাইস থেকে শর্টকাট সরানো হয়েছে।'
                            : 'Saved account card removed from this device.',
                          3000
                        );
                      } else if (user.email) {
                        saveDeviceAccount({
                          userId: user.userId,
                          displayName: user.displayName,
                          photoURL: user.photoURL || '',
                          email: user.email,
                          provider: hasPasswordProvider ? 'password' : 'google',
                        });
                        setSavedOnDevice(true);
                        flashSuccess(
                          bn
                            ? 'এই ডিভাইসে অ্যাকাউন্ট মনে রাখা হয়েছে।'
                            : 'Account remembered on this device.',
                          3000
                        );
                      }
                    }}
                    currentPassword={currentPassword}
                    setCurrentPassword={setCurrentPassword}
                    newPassword={newPassword}
                    setNewPassword={setNewPassword}
                    confirmPassword={confirmPassword}
                    setConfirmPassword={setConfirmPassword}
                    showCurrentPassword={showCurrentPassword}
                    setShowCurrentPassword={setShowCurrentPassword}
                    showNewPassword={showNewPassword}
                    setShowNewPassword={setShowNewPassword}
                    onSavePin={handleSavePin}
                    onLockAppNow={() => {
                      onClose();
                      lockAppNow();
                    }}
                    onRemoveAppLock={handleRemoveAppLock}
                    onChangePassword={handleChangePassword}
                    onSendResetEmail={handleSendResetEmail}
                    onResendVerification={async () => {
                      setSaving(true);
                      setErrorMessage(null);
                      try {
                        await resendVerificationEmail();
                        flashSuccess(
                          bn
                            ? 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে! আপনার ইনবক্স দেখুন।'
                            : 'Verification email sent! Please check your inbox.'
                        );
                      } catch (e: unknown) {
                        setErrorMessage(
                          e instanceof Error ? e.message : 'Failed to send verification email.'
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                  />
                )}

                {/* TAB 3: Devices & 2FA */}
                {activeTab === 'devices' && (
                  <ProfileDevicesSection
                    language={language}
                    t={t}
                    user={user}
                    hasPasswordProvider={hasPasswordProvider}
                    isVerifiedSuperAdmin={isVerifiedSuperAdmin}
                    userSessions={userSessions}
                    currentDeviceId={currentDeviceId}
                    deviceLimitsSummary={deviceLimitsSummary}
                    globalSecuritySettings={globalSecuritySettings}
                    publicAuthFlags={publicAuthFlags}
                    approvePendingDevice={approvePendingDevice}
                    acknowledgeAdminAlert={acknowledgeAdminAlert}
                    trustOrUntrustDevice={trustOrUntrustDevice}
                    forceLogoutOtherDevice={forceLogoutOtherDevice}
                    logoutAllOtherDevices={logoutAllOtherDevices}
                    removeDeviceHistoryItem={removeDeviceHistoryItem}
                    blockDeviceWithVerification={blockDeviceWithVerification}
                    updateOptionalDevice2FA={updateOptionalDevice2FA}
                    onOpenQrScanner={() => setShowDeviceQrScanner(true)}
                    qrApproveBusy={qrApproveBusy}
                    blockedWarningBanner={blockedWarningBanner}
                    onDismissBlockedBanner={() => setBlockedWarningBanner(null)}
                    savingReset={saving}
                    onSendResetFromBlocked={async () => {
                      if (!user?.email) return;
                      setSaving(true);
                      setErrorMessage(null);
                      try {
                        await sendPasswordReset(user.email);
                        setBlockedWarningBanner((prev) =>
                          prev ? { ...prev, resetSent: true } : null
                        );
                      } catch (err) {
                        setErrorMessage(
                          err instanceof Error
                            ? err.message
                            : bn
                            ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।'
                            : 'Failed to send password reset email.'
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                    onSuccess={(msg) => flashSuccess(msg)}
                    onError={(msg) => setErrorMessage(msg)}
                    onDeviceBlocked={(label) =>
                      setBlockedWarningBanner({ label, resetSent: false })
                    }
                  />
                )}

                {/* TAB 4: Organized Appearance, Personal Wallpaper & Preferences */}
                {activeTab === 'appearance' && (
                  <div className="space-y-5">
                    {/* Header + Segmented Section Navigation */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                      <div>
                        <h4 className="text-base font-bold text-white tracking-tight">
                          {bn ? 'থিম, ওয়ালপেপার ও পছন্দসমূহ' : 'Themes, Wallpaper & Preferences'}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                          {bn
                            ? 'চ্যাটের থিম, ব্যক্তিগত ওয়ালপেপার এবং ভাষা ও নোটিফিকেশন সাজিয়ে নিন।'
                            : 'Personalize chat themes, custom wallpaper, language, and alerts.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl shrink-0">
                        {(
                          [
                            { id: 'themes' as const, label: bn ? '১. থিম' : '1. Themes', icon: Palette },
                            { id: 'wallpaper' as const, label: bn ? '২. ওয়ালপেপার' : '2. Wallpaper', icon: ImagePlus },
                            { id: 'prefs' as const, label: bn ? '৩. ভাষা ও অ্যালার্ট' : '3. Language', icon: SlidersHorizontal },
                          ] as const
                        ).map((sec) => {
                          const Icon = sec.icon;
                          const active = appearanceSection === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => setAppearanceSection(sec.id)}
                              className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                                active
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{sec.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* SECTION 4A: BUILT-IN & CUSTOM DESIGNER THEMES */}
                    {appearanceSection === 'themes' && (
                      features.allowThemeSwitching ? (
                        <div className="space-y-6">
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 px-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-300">
                                  {bn ? 'মূল চ্যাট থিম' : 'Built-in App Themes'}
                                </span>
                                {renderProfileInfoBtn('builtInThemes', 'থিম সম্পর্কে জানুন')}
                              </div>
                              {user?.customThemeId && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const fallbackTheme = features.defaultTheme || 'deep-slate';
                                    setTheme(fallbackTheme);
                                    if (user?.userId) {
                                      await updateDoc(doc(db, 'users', user.userId), {
                                        customThemeId: '',
                                        themePreference: fallbackTheme,
                                      });
                                      flashSuccess(bn ? 'ডিফল্ট থিমে ফিরে এসেছে।' : 'Switched back to built-in theme.');
                                    }
                                  }}
                                  className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {bn ? 'ডিফল্ট থিমে ফিরুন' : 'Reset to Default'}
                                </button>
                              )}
                            </div>
                            {renderProfileInfoBox(
                              'builtInThemes',
                              'দিনের আলোয় পরিষ্কার সাদা লুক চাইলে "Minimal Light", আর রাতে চোখের আরামের জন্য "Deep Slate" বা "Telegram Blue" বেছে নিতে পারেন।',
                              'Pick Minimal Light for bright daytime clarity, or Deep Slate / Telegram Blue for dark environments.'
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              {[
                                {
                                  id: 'deep-slate' as ThemeMode,
                                  nameKey: 'themeDeepSlateName',
                                  descKey: 'themeDeepSlateDesc',
                                  icon: Moon,
                                  canvasClass: 'bg-[#0b1120] border-[#1e293b]',
                                  sidebarClass: 'bg-[#020617] border-[#1e293b]',
                                  bubbleInClass: 'bg-[#1e293b]',
                                  bubbleOutClass: 'bg-[#059669]',
                                },
                                {
                                  id: 'minimal-light' as ThemeMode,
                                  nameKey: 'themeMinimalLightName',
                                  descKey: 'themeMinimalLightDesc',
                                  icon: Sun,
                                  canvasClass: 'bg-[#f8fafc] border-[#e2e8f0]',
                                  sidebarClass: 'bg-[#ffffff] border-[#e2e8f0]',
                                  bubbleInClass: 'bg-[#e2e8f0]',
                                  bubbleOutClass: 'bg-[#059669]',
                                },
                                {
                                  id: 'telegram-blue' as ThemeMode,
                                  nameKey: 'themeTelegramBlueName',
                                  descKey: 'themeTelegramBlueDesc',
                                  icon: Compass,
                                  canvasClass: 'bg-[#0e1621] border-[#2b394a]',
                                  sidebarClass: 'bg-[#17212b] border-[#2b394a]',
                                  bubbleInClass: 'bg-[#182533]',
                                  bubbleOutClass: 'bg-[#2b5278]',
                                },
                              ].map((item) => {
                                const Icon = item.icon;
                                const isSelected = theme === item.id && !user?.customThemeId;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={async () => {
                                      setTheme(item.id);
                                      if (user?.userId && user.customThemeId) {
                                        try {
                                          await updateDoc(doc(db, 'users', user.userId), {
                                            customThemeId: '',
                                            themePreference: item.id,
                                          });
                                        } catch (err) {
                                          setErrorMessage(
                                            err instanceof Error ? err.message : 'Failed to save theme.'
                                          );
                                        }
                                      }
                                    }}
                                    className={`p-3 rounded-2xl text-left transition cursor-pointer flex flex-col gap-3 border ${
                                      isSelected
                                        ? 'bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-500/15'
                                        : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                                    }`}
                                  >
                                    <div
                                      className={`w-full h-20 rounded-xl border overflow-hidden flex ${item.canvasClass}`}
                                    >
                                      <div
                                        className={`w-8 h-full border-r p-1.5 flex flex-col gap-1.5 ${item.sidebarClass}`}
                                      >
                                        <span className="w-4 h-4 rounded-full bg-[#10b981]/30 block" />
                                        <span className="w-full h-1 rounded-full bg-current opacity-15 block" />
                                        <span className="w-3/4 h-1 rounded-full bg-current opacity-10 block" />
                                      </div>
                                      <div className="flex-1 p-2 flex flex-col justify-between">
                                        <div className="flex flex-col gap-1.5">
                                          <span
                                            className={`w-3/4 h-3 rounded-lg block ${item.bubbleInClass}`}
                                          />
                                          <span
                                            className={`w-2/3 h-3 rounded-lg self-end block ${item.bubbleOutClass}`}
                                          />
                                        </div>
                                        <span
                                          className={`w-full h-2.5 rounded-md block opacity-75 ${item.sidebarClass}`}
                                        />
                                      </div>
                                    </div>

                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <Icon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                          <span className="text-xs font-bold text-white truncate">
                                            {t(item.nameKey as Parameters<typeof t>[0])}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                                          {t(item.descKey as Parameters<typeof t>[0])}
                                        </p>
                                      </div>
                                      {isSelected && (
                                        <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                                          <Check className="w-3.5 h-3.5" />
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {activeCustomThemes.length > 0 && (
                            <div className="space-y-2.5 pt-4 border-t border-slate-800/80">
                              <div className="flex items-center justify-between gap-2 px-0.5">
                                <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{bn ? 'কাস্টম ডিজাইনার থিম' : 'Custom Designer Themes'}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setAppearanceSection('wallpaper')}
                                  className="text-[11px] font-medium text-sky-400 hover:underline cursor-pointer"
                                >
                                  {bn ? 'নিজস্ব ওয়ালপেপার সেট করুন →' : 'Personal Wallpaper →'}
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {activeCustomThemes.map((ct) => {
                                  const isSelected = user?.customThemeId === ct.id;
                                  const cardWallpaperStyle = ct.canvasWallpaperUrl
                                    ? buildWallpaperReactStyle(
                                        ct.canvasWallpaperUrl,
                                        typeof ct.wallpaperOpacity === 'number'
                                          ? ct.wallpaperOpacity
                                          : 0,
                                        ct.wallpaperFit || 'cover',
                                        {
                                          overlayColor: ct.wallpaperOverlayColor,
                                          position: ct.wallpaperPosition,
                                          tileSize: ct.wallpaperTileSize,
                                          blurPx: ct.wallpaperBlur,
                                        }
                                      )
                                    : {};
                                  return (
                                    <button
                                      key={ct.id}
                                      type="button"
                                      onClick={async () => {
                                        setTheme(
                                          ct.baseMode === 'light' ? 'minimal-light' : 'deep-slate'
                                        );
                                        if (user?.userId) {
                                          try {
                                            await updateDoc(doc(db, 'users', user.userId), {
                                              customThemeId: ct.id,
                                            });
                                            flashSuccess(
                                              bn
                                                ? `"${ct.name}" থিম সক্রিয় হয়েছে!`
                                                : `Applied "${ct.name}" theme!`
                                            );
                                          } catch (err) {
                                            setErrorMessage(
                                              err instanceof Error
                                                ? err.message
                                                : 'Failed to apply custom theme.'
                                            );
                                          }
                                        }
                                      }}
                                      className={`p-3 rounded-2xl text-left transition cursor-pointer flex flex-col gap-2.5 border ${
                                        isSelected
                                          ? 'bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-500/15'
                                          : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                                      }`}
                                    >
                                      <div
                                        className="relative w-full h-16 rounded-xl border overflow-hidden"
                                        style={{
                                          backgroundColor: ct.canvasBg,
                                          borderColor: ct.borderColor,
                                        }}
                                      >
                                        {ct.canvasWallpaperUrl && (
                                          <div
                                            aria-hidden="true"
                                            className="absolute inset-0 pointer-events-none"
                                            style={cardWallpaperStyle}
                                          />
                                        )}
                                        <div className="relative z-[1] h-full p-2 flex flex-col justify-between">
                                          <span
                                            className="w-2/3 h-2.5 rounded-lg block"
                                            style={{ backgroundColor: ct.incomingBubbleBg }}
                                          />
                                          <span
                                            className="w-2/3 h-2.5 rounded-lg self-end block"
                                            style={{ backgroundColor: ct.outgoingBubbleBg }}
                                          />
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-white truncate">
                                            {ct.name}
                                          </div>
                                          <p className="text-[10px] text-slate-400 truncate">
                                            {ct.baseMode === 'light'
                                              ? bn ? 'লাইট' : 'Light'
                                              : bn ? 'ডার্ক' : 'Dark'}
                                            {' · '}
                                            {ct.description || (bn ? 'কাস্টম থিম' : 'Custom Theme')}
                                          </p>
                                        </div>
                                        {isSelected && (
                                          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl text-xs text-slate-400">
                          {bn
                            ? 'অ্যাডমিন বর্তমানে থিম পরিবর্তন সীমিত রেখেছেন।'
                            : 'Theme switching is currently managed by the administrator.'}
                        </div>
                      )
                    )}

                    {/* SECTION 4B: PERSONAL WALLPAPER STUDIO WITH PINNED LIVE PREVIEW */}
                    {appearanceSection === 'wallpaper' && (
                      features.allowThemeSwitching ? (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                          {/* STICKY LIVE CHAT PREVIEW (Pinned Top on Mobile, Right on Desktop) */}
                          <div className="order-first lg:order-last lg:col-span-5 sticky top-0 z-20 bg-slate-900 pb-2 lg:pb-0">
                            <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 space-y-2 shadow-lg">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-white">
                                  {bn ? 'লাইভ ওয়ালপেপার প্রিভিউ' : 'Live Wallpaper Preview'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPersonalPreviewExpanded((v) => !v)}
                                  className="lg:hidden px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
                                >
                                  {personalPreviewExpanded ? (
                                    <>
                                      <Minimize2 className="w-3 h-3" />
                                      <span>{bn ? 'ছোট' : 'Compact'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Maximize2 className="w-3 h-3" />
                                      <span>{bn ? 'বড়' : 'Expand'}</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              <div
                                className={`relative rounded-xl border border-slate-800 overflow-hidden flex flex-col transition-all duration-200 ${
                                  personalPreviewExpanded ? 'h-[280px]' : 'h-[175px]'
                                } lg:h-[310px]`}
                                style={{
                                  backgroundColor:
                                    activeCustomTheme?.canvasBg ||
                                    (theme === 'minimal-light'
                                      ? '#f8fafc'
                                      : theme === 'telegram-blue'
                                      ? '#0e1621'
                                      : '#0b1120'),
                                }}
                              >
                                {personalWallpaperDraft.trim() && (
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 pointer-events-none"
                                    style={buildWallpaperReactStyle(
                                      personalWallpaperDraft.trim(),
                                      personalWallpaperDim,
                                      personalWallpaperFit,
                                      {
                                        overlayColor: personalWallpaperOverlayColor,
                                        blurPx: personalWallpaperBlur,
                                      }
                                    )}
                                  />
                                )}

                                {/* Mock Header */}
                                <div
                                  className="relative z-[1] px-3 py-2 border-b flex items-center justify-between text-[11px] font-semibold backdrop-blur-xs"
                                  style={{
                                    backgroundColor:
                                      activeCustomTheme?.panelBg ||
                                      (theme === 'minimal-light'
                                        ? 'rgba(255,255,255,0.88)'
                                        : 'rgba(15,23,42,0.88)'),
                                    borderColor:
                                      activeCustomTheme?.borderColor ||
                                      (theme === 'minimal-light' ? '#e2e8f0' : '#1e293b'),
                                    color:
                                      activeCustomTheme?.textPrimary ||
                                      (theme === 'minimal-light' ? '#0f172a' : '#f8fafc'),
                                  }}
                                >
                                  <span className="truncate">{displayName || 'Anomah Chat'}</span>
                                  <span className="text-[10px] text-emerald-500">
                                    {bn ? 'অনলাইন' : 'Online'}
                                  </span>
                                </div>

                                {/* Mock Chat Bubbles */}
                                <div className="relative z-[1] flex-1 p-3 flex flex-col justify-end gap-2">
                                  <div
                                    className="self-start max-w-[80%] px-2.5 py-1.5 rounded-xl rounded-tl-sm text-[11px] shadow-xs"
                                    style={{
                                      backgroundColor:
                                        activeCustomTheme?.incomingBubbleBg ||
                                        (theme === 'minimal-light' ? '#ffffff' : '#1e293b'),
                                      color:
                                        activeCustomTheme?.incomingTextColor ||
                                        (theme === 'minimal-light' ? '#0f172a' : '#f1f5f9'),
                                    }}
                                  >
                                    {bn ? 'ব্যাকগ্রাউন্ডের সাথে লেখা স্পষ্ট দেখা যাচ্ছে?' : 'Are bubbles easy to read?'}
                                  </div>
                                  <div
                                    className="self-end max-w-[80%] px-2.5 py-1.5 rounded-xl rounded-tr-sm text-[11px] shadow-xs"
                                    style={{
                                      backgroundColor:
                                        activeCustomTheme?.outgoingBubbleBg ||
                                        (theme === 'telegram-blue' ? '#2b5278' : '#059669'),
                                      color: activeCustomTheme?.outgoingTextColor || '#ffffff',
                                    }}
                                  >
                                    {bn ? 'হ্যাঁ, একদম স্পষ্ট ও সুন্দর!' : 'Yes, super crisp and clean!'}
                                  </div>
                                </div>
                              </div>

                              {user?.customThemeId && personalWallpaperDraft.trim() && (
                                <p className="text-[10px] text-sky-300/90 leading-snug">
                                  {bn
                                    ? 'দ্রষ্টব্য: আপনার ব্যক্তিগত ওয়ালপেপার বর্তমান থিমের ছবির উপরে দেখাবে।'
                                    : 'Note: Your personal wallpaper overrides the theme backdrop.'}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* CONTROLS COLUMN */}
                          <div className="lg:col-span-7 bg-slate-950/40 border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-5">
                            {/* Source: Gallery or Google Drive Link */}
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-white">
                                    {bn ? 'ছবি আপলোড বা Drive লিংক' : 'Image Upload or HTTPS URL'}
                                  </span>
                                  {renderProfileInfoBtn('personalWpSource', 'ওয়ালপেপার আপলোডের নিয়ম জানুন')}
                                </div>
                                <input
                                  ref={personalWallpaperFileRef}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!file) return;
                                    setPersonalWallpaperBusy(true);
                                    setPersonalWallpaperMsg(null);
                                    try {
                                      const dataUrl = await compressWallpaperForTheme(file);
                                      setPersonalWallpaperDraft(dataUrl);
                                      setPersonalWallpaperMsg({
                                        type: 'ok',
                                        text: bn
                                          ? 'ছবি প্রস্তুত! নিচে "ওয়ালপেপার সেভ করুন" বাটনে ক্লিক করুন।'
                                          : 'Image ready! Click "Save Wallpaper" to apply.',
                                      });
                                    } catch (err) {
                                      setPersonalWallpaperMsg({
                                        type: 'err',
                                        text: err instanceof Error ? err.message : 'Upload failed.',
                                      });
                                    } finally {
                                      setPersonalWallpaperBusy(false);
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  disabled={personalWallpaperBusy}
                                  onClick={() => personalWallpaperFileRef.current?.click()}
                                  className="px-3 py-1.5 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{bn ? 'গ্যালারি থেকে নিন' : 'Upload File'}</span>
                                </button>
                              </div>

                              {renderProfileInfoBox(
                                'personalWpSource',
                                'Google Drive লিংক পেস্ট করলে ফাইলটি অবশ্যই "Anyone with the link" শেয়ার করতে হবে। অথবা সরাসরি ফোন/কম্পিউটারের গ্যালারি থেকে ছবি আপলোড করুন।',
                                'Google Drive files must be shared as "Anyone with the link", or upload an image file directly from your device.'
                              )}

                              <input
                                type="url"
                                value={personalWallpaperDraft}
                                onChange={(e) => {
                                  setPersonalWallpaperDraft(e.target.value);
                                  setPersonalWallpaperMsg(null);
                                }}
                                placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                                className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            {/* Fit Style */}
                            <div className="pt-4 border-t border-slate-800/80 space-y-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-semibold text-slate-300">
                                  {bn ? 'ওয়ালপেপার ফিট স্টাইল' : 'Wallpaper Fit Style'}
                                </span>
                                {renderProfileInfoBtn('personalWpFit', 'ফিট স্টাইলের কাজ জানুন')}
                              </div>
                              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                                {(
                                  [
                                    { id: 'cover' as const, label: bn ? 'পূর্ণ স্ক্রিন' : 'Cover' },
                                    { id: 'contain' as const, label: bn ? 'পুরো ছবি' : 'Contain' },
                                    { id: 'repeat' as const, label: bn ? 'টাইল প্যাটার্ন' : 'Tile' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setPersonalWallpaperFit(opt.id)}
                                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                                      personalWallpaperFit === opt.id
                                        ? 'bg-slate-800 text-emerald-400'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                              {renderProfileInfoBox(
                                'personalWpFit',
                                '"পূর্ণ স্ক্রিন" পুরো চ্যাট এলাকা ভরে দেখাবে। "পুরো ছবি" ছবি না কেটে দেখাবে। "টাইল প্যাটার্ন" ছোট নকশা বারবার বসাবে।',
                                'Cover fills the whole canvas, Contain preserves the full frame, Tile repeats smaller patterns.'
                              )}
                            </div>

                            {/* Overlay Tint Color + Opacity */}
                            <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-300">
                                    {bn ? 'ওভারলে টিন্ট রঙ ও মাত্রা' : 'Overlay Tint & Opacity'}
                                  </span>
                                  {renderProfileInfoBtn('personalWpTint', 'ওভারলে টিন্টের কাজ জানুন')}
                                </div>
                                <span className="font-mono tabular-nums text-emerald-400 font-bold">
                                  {personalWallpaperDim === 0
                                    ? bn ? '০% (আসল ছবি)' : '0% (Clear)'
                                    : `${personalWallpaperDim}%`}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="color"
                                  value={personalWallpaperOverlayColor}
                                  onChange={(e) =>
                                    setPersonalWallpaperOverlayColor(e.target.value)
                                  }
                                  className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer shrink-0"
                                />
                                <input
                                  type="range"
                                  min={0}
                                  max={85}
                                  value={personalWallpaperDim}
                                  onChange={(e) =>
                                    setPersonalWallpaperDim(Number(e.target.value))
                                  }
                                  className="flex-1 accent-emerald-500 cursor-pointer"
                                />
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setPersonalWallpaperDim(0)}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                    personalWallpaperDim === 0
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                                  }`}
                                >
                                  {bn ? '০% আসল ছবি' : '0% Clear'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPersonalWallpaperOverlayColor('#ffffff');
                                    if (personalWallpaperDim === 0) setPersonalWallpaperDim(20);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                    personalWallpaperOverlayColor.toLowerCase() === '#ffffff' &&
                                    personalWallpaperDim > 0
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                                  }`}
                                >
                                  {bn ? 'সাদা ফ্রস্ট' : 'White Frost'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPersonalWallpaperOverlayColor('#060a14');
                                    if (personalWallpaperDim === 0) setPersonalWallpaperDim(25);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                    personalWallpaperOverlayColor.toLowerCase() === '#060a14' &&
                                    personalWallpaperDim > 0
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                                  }`}
                                >
                                  {bn ? 'ডার্ক শেড' : 'Dark Scrim'}
                                </button>
                              </div>
                              {renderProfileInfoBox(
                                'personalWpTint',
                                'ছবির উজ্জ্বলতা ঠিক রাখতে ০% রাখুন। আর মেসেজ পড়তে সুবিধা করতে চাইলে হালকা সাদা বা ডার্ক টিন্ট বাড়াতে পারেন।',
                                'Keep 0% for the vibrant original photo, or add White Frost / Dark Scrim to boost bubble readability.'
                              )}
                            </div>

                            {/* Blur Slider */}
                            <div className="pt-4 border-t border-slate-800/80 space-y-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-300">
                                    {bn ? 'ব্যাকগ্রাউন্ড সফট ব্লার' : 'Soft Background Blur'}
                                  </span>
                                  {renderProfileInfoBtn('personalWpBlur', 'ব্লারের কাজ জানুন')}
                                </div>
                                <span className="font-mono tabular-nums text-emerald-400 font-bold">
                                  {personalWallpaperBlur}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={16}
                                value={personalWallpaperBlur}
                                onChange={(e) =>
                                  setPersonalWallpaperBlur(Number(e.target.value))
                                }
                                className="w-full accent-emerald-500 cursor-pointer"
                              />
                              {renderProfileInfoBox(
                                'personalWpBlur',
                                'মেসেজ বাবল স্পষ্ট রেখে শুধু পেছনের ছবিটি নরমভাবে ঝাপসা করে, যাতে চোখে আরাম হয়।',
                                'Softens only the wallpaper behind messages so chat text stays sharp.'
                              )}
                            </div>

                            {personalWallpaperMsg && (
                              <p
                                className={`text-[11px] px-3 py-2 rounded-xl border ${
                                  personalWallpaperMsg.type === 'ok'
                                    ? 'bg-emerald-950/35 border-emerald-500/30 text-emerald-300'
                                    : 'bg-rose-950/35 border-rose-500/30 text-rose-300'
                                }`}
                              >
                                {personalWallpaperMsg.text}
                              </p>
                            )}

                            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-end gap-2 flex-wrap">
                              {(user?.customWallpaperUrl || personalWallpaperDraft) && (
                                <button
                                  type="button"
                                  disabled={personalWallpaperBusy}
                                  onClick={async () => {
                                    if (!user?.userId) return;
                                    setPersonalWallpaperBusy(true);
                                    setPersonalWallpaperMsg(null);
                                    try {
                                      setPersonalWallpaperDraft('');
                                      await updateDoc(doc(db, 'users', user.userId), {
                                        customWallpaperUrl: '',
                                      });
                                      setPersonalWallpaperMsg({
                                        type: 'ok',
                                        text: bn ? 'ব্যক্তিগত ওয়ালপেপার সরানো হয়েছে।' : 'Wallpaper cleared.',
                                      });
                                    } catch (err) {
                                      setPersonalWallpaperMsg({
                                        type: 'err',
                                        text:
                                          err instanceof Error ? err.message : 'Failed to clear.',
                                      });
                                    } finally {
                                      setPersonalWallpaperBusy(false);
                                    }
                                  }}
                                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                                >
                                  {bn ? 'রিসেট করুন' : 'Clear Wallpaper'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={personalWallpaperBusy || !personalWallpaperDraft.trim()}
                                onClick={async () => {
                                  if (!user?.userId || !personalWallpaperDraft.trim()) return;
                                  setPersonalWallpaperBusy(true);
                                  setPersonalWallpaperMsg(null);
                                  try {
                                    const res = await probeWallpaperImage(personalWallpaperDraft);
                                    if (!res.ok || !res.resolvedUrl) {
                                      setPersonalWallpaperMsg({
                                        type: 'err',
                                        text: res.isGoogleDrive
                                          ? bn
                                            ? 'Google Drive ছবি লোড হয়নি! Drive ফাইলটি "Anyone with the link" করুন অথবা সরাসরি আপলোড করুন।'
                                            : 'Google Drive image failed to load. Set Drive sharing to "Anyone with the link" or upload file directly.'
                                          : bn
                                          ? 'সঠিক https:// সরাসরি ইমেজ লিংক দিন অথবা ফাইল আপলোড করুন।'
                                          : 'Could not load image from this URL. Use a direct https:// image or upload file.',
                                      });
                                      return;
                                    }
                                    setPersonalWallpaperDraft(res.resolvedUrl);
                                    await updateDoc(doc(db, 'users', user.userId), {
                                      customWallpaperUrl: res.resolvedUrl,
                                      customWallpaperDim: personalWallpaperDim,
                                      customWallpaperOverlayColor: personalWallpaperOverlayColor,
                                      customWallpaperBlur: personalWallpaperBlur,
                                      customWallpaperFit: personalWallpaperFit,
                                    });
                                    setPersonalWallpaperMsg({
                                      type: 'ok',
                                      text: res.wasConverted
                                        ? bn
                                          ? 'Google Drive লিংক রূপান্তর করে চ্যাট ওয়ালপেপার সেট করা হয়েছে!'
                                          : 'Google Drive link converted and chat wallpaper applied!'
                                        : bn
                                        ? 'আপনার চ্যাট ওয়ালপেপার সেভ হয়েছে!'
                                        : 'Personal chat wallpaper saved!',
                                    });
                                  } catch (err) {
                                    setPersonalWallpaperMsg({
                                      type: 'err',
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : 'Failed to save wallpaper.',
                                    });
                                  } finally {
                                    setPersonalWallpaperBusy(false);
                                  }
                                }}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                {personalWallpaperBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                <span>{bn ? 'ওয়ালপেপার সেভ করুন' : 'Save Wallpaper'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl text-xs text-slate-400">
                          {bn
                            ? 'অ্যাডমিন বর্তমানে ওয়ালপেপার পরিবর্তন সীমিত রেখেছেন।'
                            : 'Wallpaper changes are currently managed by the administrator.'}
                        </div>
                      )
                    )}

                    {/* SECTION 4C: LANGUAGE, NOTIFICATIONS & APP UPDATES */}
                    {appearanceSection === 'prefs' && (
                      <div className="space-y-6">
                        {/* Interface Language */}
                        {features.allowLanguageSwitching && (
                        <div className="space-y-2.5">
                          <div className="text-xs font-semibold text-slate-400 px-0.5">
                            {bn ? 'ইন্টারফেসের ভাষা' : 'Interface Language'}
                          </div>

                          <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
                            {[
                              {
                                id: 'en' as const,
                                glyph: 'Aa',
                                nameKey: 'langEnglishName',
                                descKey: 'langEnglishDesc',
                              },
                              {
                                id: 'bn' as const,
                                glyph: 'অআ',
                                nameKey: 'langBengaliName',
                                descKey: 'langBengaliDesc',
                              },
                            ].map((item) => {
                              const isSelected = language === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setLanguage(item.id)}
                                  className={`w-full p-4 sm:px-5 text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                                    isSelected ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'
                                  }`}
                                >
                                  <div className="flex items-center gap-3.5 min-w-0">
                                    <span className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-xs font-bold text-emerald-400 shrink-0">
                                      {item.glyph}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-[13px] font-semibold text-white">
                                        {t(item.nameKey as Parameters<typeof t>[0])}
                                      </div>
                                      <div className="text-[11px] text-slate-400 mt-0.5">
                                        {t(item.descKey as Parameters<typeof t>[0])}
                                      </div>
                                    </div>
                                  </div>
                                  {isSelected && (
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 shrink-0 whitespace-nowrap">
                                      <Check className="w-4 h-4" />
                                      <span>{t('currentLanguageBadge')}</span>
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        )}

                        {/* Message & Call Notifications */}
                        {isAppNotificationSupported() && (
                          <div className="space-y-2.5">
                            <div className="text-xs font-semibold text-slate-400 px-0.5">
                              {bn ? 'নোটিফিকেশন ও অ্যালার্ট' : 'Notifications & Alerts'}
                            </div>

                            <div className="p-4 sm:p-5 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3.5">
                                  <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400 shrink-0">
                                    <Bell className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-semibold text-white">
                                        {bn
                                          ? 'মেসেজ ও কল নোটিফিকেশন'
                                          : 'Message & Call Notifications'}
                                      </span>
                                      <span
                                        className={`text-[11px] font-semibold ${
                                          notifPermission === 'granted'
                                            ? 'text-emerald-400'
                                            : notifPermission === 'denied'
                                            ? 'text-rose-400'
                                            : 'text-amber-400'
                                        }`}
                                      >
                                        ·{' '}
                                        {notifPermission === 'granted'
                                          ? bn
                                            ? 'চালু'
                                            : 'Active'
                                          : notifPermission === 'denied'
                                          ? bn
                                            ? 'ব্লক করা'
                                            : 'Blocked'
                                          : bn
                                          ? 'বন্ধ'
                                          : 'Off'}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                                      {bn
                                        ? 'অ্যাপ মিনিমাইজ অবস্থায় নতুন মেসেজ ও ইনকামিং কলের রিং-অ্যালার্ট পেতে এটি চালু রাখুন।'
                                        : 'Keep alerts enabled for new messages and incoming calls while minimized.'}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {notifPermission !== 'granted' && (
                                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800">
                                  <span className="text-[11px] text-slate-400">
                                    {notifPermission === 'denied'
                                      ? bn
                                        ? 'ফোন/ব্রাউজার সেটিংস থেকে নোটিফিকেশন Allow করে দিন।'
                                        : 'Allow notifications in device or browser site settings.'
                                      : bn
                                      ? '১ ক্লিকেই অনুমতি সক্রিয় করুন।'
                                      : 'Click to grant notification permission.'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const next = await requestAppNotificationPermission();
                                      setNotifPermission(next);
                                    }}
                                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[11px] font-semibold cursor-pointer transition shrink-0 whitespace-nowrap"
                                  >
                                    {bn ? 'চালু করুন' : 'Enable'}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* App & Updates Section */}
                        <div className="space-y-2.5">
                          <div className="text-xs font-semibold text-slate-400 px-0.5">
                            {bn ? 'অ্যাপ ও আপডেট' : 'App & Updates'}
                          </div>
                          <div className="p-4 bg-slate-950/40 border border-slate-800/80 rounded-2xl space-y-3">
                            <PWAInstallButton variant="sidebar" />
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="text-slate-400">
                                {bn ? 'অ্যাপ সংস্করণ' : 'App Version'}
                              </span>
                              <span className="font-mono tabular-nums text-white text-xs">
                                v{APP_VERSION.versionName}
                              </span>
                            </div>
                            {isNativeApkApp() && features.enableManualUpdateCheck && (
                              <div className="space-y-2 pt-2 border-t border-slate-800/60">
                                <button
                                  type="button"
                                  onClick={handleCheckForUpdates}
                                  disabled={checkingUpdate}
                                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-slate-200 rounded-xl text-xs font-medium border border-slate-800 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                                >
                                  {checkingUpdate ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                                  ) : (
                                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                                  )}
                                  <span>
                                    {checkingUpdate
                                      ? bn
                                        ? 'যাচাই হচ্ছে...'
                                        : 'Checking...'
                                      : bn
                                      ? 'আপডেট চেক করুন'
                                      : 'Check Updates'}
                                  </span>
                                </button>
                                {updateStatusMessage && (
                                  <p className="text-[11px] text-center text-slate-400">
                                    {updateStatusMessage}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: Support Desk (To: support@anomah.me) */}
                {activeTab === 'support' && features.enableSupportDesk && (
                  <div className="space-y-6">
                    <div className="pb-4 border-b border-slate-800">
                      <h4 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                        <LifeBuoy className="w-4 h-4 text-emerald-400" />
                        <span>{bn ? 'সাপোর্ট ও কাস্টম মেইল ডেস্ক' : 'Support & Help Desk'}</span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        {bn
                          ? `সরাসরি ${SUPPORT_DESK_ADDRESS} ঠিকানায় সমস্যা বা মতামত পাঠান এবং অ্যাডমিনের উত্তর দেখুন।`
                          : `Send support mail directly to ${SUPPORT_DESK_ADDRESS} and track admin replies here.`}
                      </p>
                    </div>

                    <form
                      onSubmit={handleSubmitSupportMail}
                      className="p-4 sm:p-5 bg-slate-950/50 border border-slate-800 rounded-2xl space-y-3.5"
                    >
                      <div className="flex items-center justify-between text-xs bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
                        <span className="text-slate-400">{bn ? 'প্রাপক:' : 'To:'}</span>
                        <span className="font-mono text-emerald-400 font-semibold">
                          {SUPPORT_DESK_ADDRESS}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">
                            {bn ? 'বিষয়ের ধরন' : 'Category'}
                          </label>
                          <select
                            value={supportCategory}
                            onChange={(e) => setSupportCategory(e.target.value as SupportTicketCategory)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                          >
                            <option value="bug">{bn ? 'বাগ বা টেকনিক্যাল সমস্যা' : 'Bug / Technical Issue'}</option>
                            <option value="account">{bn ? 'অ্যাকাউন্ট ও প্রাইভেসি' : 'Account & Privacy'}</option>
                            <option value="safety">{bn ? 'নিরাপত্তা ও অভিযোগ' : 'Safety & Abuse Report'}</option>
                            <option value="feedback">{bn ? 'নতুন ফিচারের পরামর্শ' : 'Feature Request & Feedback'}</option>
                            <option value="other">{bn ? 'অন্যান্য' : 'Other Inquiry'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-400 block mb-1">
                            {bn ? 'শিরোনাম (Subject)' : 'Subject'}
                          </label>
                          <input
                            type="text"
                            value={supportSubject}
                            onChange={(e) => setSupportSubject(e.target.value)}
                            maxLength={150}
                            placeholder={bn ? 'সংক্ষেপে বিষয় লিখুন' : 'Brief summary of your issue'}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-400 block mb-1">
                          {bn ? 'বিস্তারিত বার্তা' : 'Detailed Message'}
                        </label>
                        <textarea
                          rows={4}
                          value={supportBody}
                          onChange={(e) => setSupportBody(e.target.value)}
                          maxLength={3000}
                          placeholder={
                            bn
                              ? 'আপনার সমস্যা বা মতামত বিস্তারিত লিখুন...'
                              : 'Describe your issue or message clearly...'
                          }
                          className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white resize-none"
                          required
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={supportBusy || !supportSubject.trim() || !supportBody.trim()}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                        >
                          {supportBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>{bn ? 'সাপোর্ট মেইল পাঠান' : 'Send to Support Desk'}</span>
                        </button>
                      </div>
                    </form>

                    {/* Sent Support Tickets History */}
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-slate-400 px-0.5">
                        {bn ? 'আমার পাঠানো সাপোর্ট মেইলসমূহ' : 'My Sent Support Mails'}
                      </div>
                      {supportTickets.length === 0 ? (
                        <div className="p-6 text-center bg-slate-950/40 border border-slate-800 rounded-2xl text-xs text-slate-500">
                          {bn ? 'আপনি এখনো কোনো সাপোর্ট মেইল পাঠাননি।' : 'No support tickets submitted yet.'}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {supportTickets.map((tk) => (
                            <div
                              key={tk.id}
                              className="p-4 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white">{tk.subject}</span>
                                <span
                                  className={`text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                                    tk.status === 'resolved'
                                      ? 'text-emerald-400'
                                      : tk.status === 'in_review'
                                      ? 'text-sky-400'
                                      : 'text-amber-400'
                                  }`}
                                >
                                  {tk.status === 'resolved' ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <Clock className="w-3 h-3" />
                                  )}
                                  <span>
                                    {tk.status === 'resolved'
                                      ? bn ? 'সমাধান হয়েছে' : 'Resolved'
                                      : tk.status === 'in_review'
                                      ? bn ? 'পর্যালোচনাধীন' : 'In Review'
                                      : bn ? 'অপেক্ষমাণ' : 'Pending'}
                                  </span>
                                </span>
                              </div>
                              <p className="text-xs text-slate-300 whitespace-pre-wrap">{tk.body}</p>
                              <div className="text-[10px] text-slate-500 tabular-nums">
                                {new Date(tk.createdAt).toLocaleString()}
                              </div>
                              {tk.adminReply && (
                                <div className="p-3 bg-emerald-950/30 border border-emerald-500/30 rounded-xl space-y-1">
                                  <div className="text-[10px] font-bold text-emerald-400">
                                    {bn ? 'অ্যাডমিন উত্তর:' : 'Admin Reply:'}
                                  </div>
                                  <p className="text-xs text-emerald-100 whitespace-pre-wrap">{tk.adminReply}</p>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 6: Dynamic About Anomah Chat */}
                {activeTab === 'about' && features.enableAboutPage && (
                  <div className="space-y-6">
                    <div className="p-5 sm:p-6 bg-slate-950/60 border border-slate-800 rounded-3xl flex flex-col items-center text-center space-y-2.5">
                      <AppLogo className="w-16 h-16 drop-shadow-md" />
                      <div>
                        <h4 className="text-lg font-bold text-white">{aboutConfig.appName}</h4>
                        <p className="text-xs text-emerald-400 font-medium mt-0.5">
                          {bn ? aboutConfig.taglineBn : aboutConfig.taglineEn}
                        </p>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        v{APP_VERSION.versionName} · Build {APP_VERSION.versionCode}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800 rounded-2xl space-y-3">
                      <div className="text-xs font-bold text-white">
                        {bn ? 'প্ল্যাটফর্ম পরিচিতি' : 'Platform Overview'}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {bn ? aboutConfig.descriptionBn : aboutConfig.descriptionEn}
                      </p>
                      <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                        {(bn ? aboutConfig.highlightsBn : aboutConfig.highlightsEn).map((hl, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{hl}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800 rounded-2xl space-y-2.5 text-xs">
                      <div className="font-bold text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>{bn ? 'গোপনীয়তা ও সুরক্ষা নীতি' : 'Privacy & Isolation Architecture'}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        {bn ? aboutConfig.privacySummaryBn : aboutConfig.privacySummaryEn}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-4 bg-slate-950/50 border border-slate-800 rounded-2xl space-y-1">
                        <span className="text-[11px] text-slate-400 block">
                          {bn ? 'ডেভেলপার ও মালিকানা' : 'Developer & Owner'}
                        </span>
                        <span className="font-bold text-white block">{aboutConfig.developerName}</span>
                        <span className="text-[11px] text-slate-400 block">{aboutConfig.developerCredit}</span>
                      </div>
                      <div className="p-4 bg-slate-950/50 border border-slate-800 rounded-2xl space-y-1">
                        <span className="text-[11px] text-slate-400 block">
                          {bn ? 'যোগাযোগ ও সাপোর্ট' : 'Official Support'}
                        </span>
                        <span className="font-mono font-bold text-emerald-400 block">
                          {aboutConfig.contactEmail}
                        </span>
                        {aboutConfig.officialWebsite && (
                          <span className="text-[11px] text-sky-400 break-all block">
                            {aboutConfig.officialWebsite}
                          </span>
                        )}
                      </div>
                    </div>

                    {isNativeApkApp() && features.enableManualUpdateCheck && (
                      <div className="p-4 bg-slate-950/50 border border-slate-800 rounded-2xl flex items-center justify-between gap-3">
                        <div className="text-xs text-slate-300">
                          {updateStatusMessage || (bn ? 'নতুন APK আপডেট যাচাই করুন' : 'Check for latest APK release')}
                        </div>
                        <button
                          type="button"
                          onClick={handleCheckForUpdates}
                          disabled={checkingUpdate}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {checkingUpdate ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>{bn ? 'চেক আপডেট' : 'Check Updates'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 6: Account Safety / Danger Zone */}
                {activeTab === 'danger' &&
                  (isUserSuperAdmin ? (
                    <div className="space-y-6">
                      <div className="pb-4 border-b border-slate-800">
                        <h4 className="text-base font-bold text-white tracking-tight">
                          {bn ? 'অ্যাকাউন্ট সুরক্ষা' : 'Account Protection'}
                        </h4>
                        <p className="text-xs text-slate-400 mt-1 font-mono">{SUPER_ADMIN_EMAIL}</p>
                      </div>

                      <div className="p-4 sm:p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl space-y-3 text-[13px] text-slate-300 leading-relaxed">
                        <p>
                          {bn
                            ? 'এই অ্যাকাউন্টটি প্ল্যাটফর্মের মূল প্রশাসনিক অ্যাকাউন্ট। নিরাপত্তা ও পরিচালনার ধারাবাহিকতা বজায় রাখতে এই অ্যাকাউন্টটি ডিলিট করার অপশন স্থায়ীভাবে বন্ধ রাখা হয়েছে।'
                            : 'This is the primary administrator account. To safeguard platform continuity, account deletion is permanently disabled.'}
                        </p>
                        <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs pt-2 border-t border-slate-800/70">
                          <Check className="w-4 h-4 shrink-0" />
                          <span>
                            {bn
                              ? 'ভুলবশত ক্লিক করলেও কোনো প্রকার ডিলিট হওয়ার সুযোগ নেই।'
                              : 'Protected against accidental deletion.'}
                          </span>
                        </div>
                      </div>

                      {onOpenAdmin && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenAdmin();
                            }}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold cursor-pointer transition inline-flex items-center gap-2 whitespace-nowrap"
                          >
                            <Shield className="w-4 h-4" />
                            <span>{bn ? 'অ্যাডমিন প্যানেল খুলুন' : 'Open Admin Console'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : features.allowSelfAccountDeletion ? (
                    <div className="space-y-6">
                      <div className="pb-4 border-b border-slate-800">
                        <h4 className="text-base font-bold text-rose-400 tracking-tight flex items-center gap-2">
                          <AlertCircle className="w-4 h-4" />
                          <span>{t('dangerZoneTitle', { days: features.accountDeleteGraceDays })}</span>
                        </h4>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {bn
                            ? `স্থায়ীভাবে অ্যাকাউন্ট মুছে ফেলার সময়সূচী (${features.accountDeleteGraceDays} দিন গ্রেস পিরিয়ড)।`
                            : `Permanent account deletion scheduling and ${features.accountDeleteGraceDays}-day grace policy.`}
                        </p>
                      </div>

                      <div className="p-4 sm:p-5 bg-rose-950/15 border border-rose-900/40 rounded-2xl space-y-4">
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {t('dangerZoneP1', { days: features.accountDeleteGraceDays })}
                        </p>
                        <ul className="text-xs text-slate-400 space-y-1.5 list-disc pl-4 leading-relaxed">
                          <li>{t('dangerZoneL1')}</li>
                          <li>{t('dangerZoneL2', { days: features.accountDeleteGraceDays })}</li>
                          <li>{t('dangerZoneL3', { days: features.accountDeleteGraceDays })}</li>
                        </ul>
                        <div className="pt-3 border-t border-rose-500/20 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteModal(true)}
                            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                          >
                            {t('scheduleDeletionBtn')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null)}
              </div>
            </div>

            {/* Sticky Footer Save Action for Profile Tab */}
            {activeTab === 'profile' && (
              <div className="px-4 sm:px-7 py-3 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <span className="text-[11px] text-slate-400 truncate">
                  {hasProfileChanges
                    ? bn
                      ? 'সংরক্ষিত নয় এমন পরিবর্তন রয়েছে'
                      : 'Unsaved changes'
                    : bn
                    ? 'প্রোফাইল তথ্য হালনাগাদ রয়েছে'
                    : 'All changes saved'}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  {hasProfileChanges && (
                    <button
                      type="button"
                      onClick={handleResetProfileDraft}
                      disabled={saving}
                      className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{bn ? 'রিসেট' : 'Discard'}</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    form="profile-form"
                    disabled={saving || (!displayName.trim() && features.allowProfileNameEdit) || !hasProfileChanges}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{saving ? t('saving') : t('saveProfileBtn')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Account Deletion Confirmation Modal */}
        {confirmDeleteModal && (
          <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
              <div className="text-center space-y-1">
                <h4 className="text-sm font-bold text-white">{t('confirmDeleteModalTitle')}</h4>
                <p className="text-xs text-slate-400">
                  {t('confirmDeleteModalDesc', { days: features.accountDeleteGraceDays })}
                </p>
              </div>
              <input
                type="text"
                value={deleteConfirmationText}
                onChange={(e) => setDeleteConfirmationText(e.target.value)}
                placeholder={t('typeDeletePlaceholder')}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white text-center font-mono font-bold"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteModal(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmScheduleDelete}
                  disabled={saving || deleteConfirmationText.trim().toUpperCase() !== 'DELETE'}
                  className="flex-1 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {t('confirm')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QR Code Device Approval Scanner */}
        {showDeviceQrScanner && (
          <QrScannerModal
            mode="device_approve"
            onClose={() => setShowDeviceQrScanner(false)}
            onDeviceApproveQr={async (payload) => {
              setShowDeviceQrScanner(false);
              setQrApproveBusy(true);
              setErrorMessage(null);
              try {
                const approvedSession = await approveDeviceByQr(payload);
                flashSuccess(
                  bn
                    ? `"${approvedSession.deviceLabel}" ডিভাইসটি QR স্ক্যানের মাধ্যমে অনুমোদন দেওয়া হয়েছে!`
                    : `Approved "${approvedSession.deviceLabel}" via QR scan!`,
                  4000
                );
              } catch (err) {
                setErrorMessage(
                  err instanceof Error
                    ? err.message
                    : bn
                    ? 'QR দিয়ে ডিভাইস অনুমোদন দেওয়া যায়নি।'
                    : 'Failed to approve device via QR.'
                );
              } finally {
                setQrApproveBusy(false);
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
