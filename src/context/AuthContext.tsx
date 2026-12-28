import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  deleteUser,
  updateProfile as updateFirebaseProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, updateDoc, onSnapshot, deleteField } from 'firebase/firestore';
import { auth, googleProvider, db } from '../firebase/config';
import { getThemeSystemBarHex, syncNativeSystemBars } from '../utils/nativeTheme';
import {
  syncUserProfile,
  syncDirectoryEntry,
  setPresence,
  saveAppLockPin,
  removeAppLockPin,
  verifyAppLockPin,
  scheduleAccountDeletion,
  restoreAccount,
  checkAccountDeletionStatus,
  finalizeExpiredAccountDeletion,
  isUsernameAvailable,
  hashPhoneForDirectory,
} from '../services/chatService';
import {
  consumeRememberDevicePending,
  isDeviceAccountSaved,
  saveDeviceAccount,
  type DeviceApprovalQrPayload,
} from '../utils/accountShortcut';
import { isNativeApkApp } from '../utils/appVersion';
import { generateInitialAvatarDataUrl, sanitizeAvatarUrl } from '../utils/avatarUtils';
import { isSuperAdmin, SUPER_ADMIN_EMAIL } from '../services/adminService';
import { getCanonicalPhoneKey, validateMobileNumber } from '../utils/phoneUtils';
import {
  claimPhoneSlot,
  releasePhoneSlot,
  formatPhoneLimitError,
} from '../services/phoneRegistryService';
import {
  DEFAULT_ADMIN_SECURITY_SETTINGS,
  DEFAULT_PUBLIC_AUTH_FLAGS,
  DEFAULT_SECURITY_SETTINGS,
  acknowledgeAdminLoginSession,
  approveDeviceSession,
  approveDeviceViaQrPayload,
  getOrCreateDeviceId,
  getPublicAuthFlags,
  issuePendingDeviceQrChallenge,
  logoutAllOtherDeviceSessions,
  markDeviceSessionLoggedOut,
  registerOrSyncDeviceSession,
  rejectDeviceSession,
  remoteLogoutDeviceSession,
  removeSessionHistoryRecord,
  resolveEffectiveDeviceLimits,
  retryRejectedDeviceSession,
  subscribeToAdminSecuritySettings,
  subscribeToGlobalSecuritySettings,
  subscribeToPublicAuthFlags,
  subscribeToUserDeviceSessions,
  toggleDeviceTrust,
  updateUserRequireDeviceApproval,
} from '../services/deviceSessionService';
import {
  DEFAULT_PLATFORM_FEATURE_CONFIG,
  normalizePlatformFeatureConfig,
} from '../services/platformConfigService';
import {
  approveMagicLinkRelay,
  clearPendingRelayIdLocal,
  createMagicLinkRelay,
  deleteMagicLinkRelay,
  extractRelayIdFromUrl,
  generateMagicLinkRelayId,
  getPendingRelayIdLocal,
  savePendingRelayIdLocal,
  subscribeToMagicLinkRelay,
} from '../services/magicLinkRelayService';
import type {
  AdminSecuritySettings,
  AppSecuritySettings,
  DeviceSession,
  PhoneChangeHistoryEntry,
  PlatformFeatureConfig,
  PublicAuthFlags,
  ThemeMode,
  UserProfile,
} from '../types/chat';

function getActiveLanguage(): 'en' | 'bn' {
  try {
    return localStorage.getItem('anomah_chat_language') === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

const MAGIC_LINK_EMAIL_KEY = 'anomah_magic_link_email';

function buildMagicLinkActionUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://mydatasarverorg-ux.github.io/Anomahchat/';
  }
  if (
    !isNativeApkApp() &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1')
  ) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return 'https://mydatasarverorg-ux.github.io/Anomahchat/';
}

function cleanMagicLinkUrlParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const keysToRemove = ['apiKey', 'mode', 'oobCode', 'continueUrl', 'lang', 'relayId', 'apk'];
    let changed = false;
    for (const k of keysToRemove) {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    }
    if (changed) {
      const cleanSearch = url.searchParams.toString();
      const nextUrl = `${url.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${url.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  } catch {
    // ignore URL cleanup error
  }
}

export interface OwnerVerificationInput {
  password?: string;
  verifyGoogle?: boolean;
  allowPopupFallback?: boolean;
  appLockPin?: string;
  confirmedEmail?: string;
}

function formatFirebaseAuthError(
  err: unknown,
  context: 'signin' | 'signup' | 'google' | 'reset',
  lang: 'en' | 'bn'
): string {
  const code = ((err as { code?: string })?.code || '').toLowerCase();
  const rawMsg = (err instanceof Error ? err.message : String(err || '')).trim();
  const rawLower = rawMsg.toLowerCase();

  if (rawLower === 'profile-sync-timeout') {
    return lang === 'bn'
      ? 'লগইন হয়েছে কিন্তু প্রোফাইল লোড হতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
      : 'Signed in, but loading your profile timed out. Please check your connection and try again.';
  }

  const effectiveCode =
    code ||
    (rawLower.includes('operation-not-allowed')
      ? 'auth/operation-not-allowed'
      : rawLower.includes('invalid-credential')
      ? 'auth/invalid-credential'
      : rawLower.includes('wrong-password')
      ? 'auth/wrong-password'
      : rawLower.includes('user-not-found')
      ? 'auth/user-not-found'
      : rawLower.includes('email-already-in-use')
      ? 'auth/email-already-in-use'
      : rawLower.includes('weak-password')
      ? 'auth/weak-password'
      : rawLower.includes('invalid-email')
      ? 'auth/invalid-email'
      : rawLower.includes('too-many-requests')
      ? 'auth/too-many-requests'
      : rawLower.includes('network-request-failed')
      ? 'auth/network-request-failed'
      : rawLower.includes('user-disabled')
      ? 'auth/user-disabled'
      : rawLower.includes('account-exists-with-different-credential')
      ? 'auth/account-exists-with-different-credential'
      : rawLower.includes('unauthorized-domain')
      ? 'auth/unauthorized-domain'
      : rawLower.includes('popup-blocked')
      ? 'auth/popup-blocked'
      : rawLower.includes('popup-closed-by-user') || rawLower.includes('cancelled-popup-request')
      ? 'auth/popup-closed-by-user'
      : '');

  switch (effectiveCode) {
    case 'auth/operation-not-allowed':
      if (context === 'google') {
        return lang === 'bn'
          ? 'Firebase Console > Authentication > Sign-in method-এ Google সাইন-ইন চালু করা নেই।'
          : 'Google sign-in is not enabled in Firebase Console > Authentication > Sign-in method yet.';
      }
      return lang === 'bn'
        ? 'Firebase Console > Authentication > Sign-in method-এ Email/Password অপশনটি চালু করা নেই।'
        : 'Email/Password sign-in is not enabled in Firebase Console > Authentication > Sign-in method yet.';

    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      if (context === 'reset') {
        return lang === 'bn'
          ? 'এই ইমেইল দিয়ে কোনো নিবন্ধিত অ্যাকাউন্ট পাওয়া যায়নি।'
          : 'No registered account was found with this email address.';
      }
      return lang === 'bn'
        ? 'ইমেইল বা পাসওয়ার্ড ভুল হয়েছে। আর যদি এই অ্যাকাউন্টটি আগে Google দিয়ে খোলা থাকে, তবে "পাসওয়ার্ড ভুলে গেছেন?" থেকে পাসওয়ার্ড সেট করুন অথবা "Continue with Google" ব্যবহার করুন।'
        : 'Incorrect email or password. If this account was created with Google, tap "Forgot Password?" to set a password or use "Continue with Google".';

    case 'auth/email-already-in-use':
      return lang === 'bn'
        ? 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে Sign In করুন (অথবা পাসওয়ার্ড না থাকলে "Forgot Password?" ব্যবহার করুন)।'
        : 'This email is already registered. Please sign in instead, or use "Forgot Password?" to set/reset your password.';

    case 'auth/weak-password':
      return lang === 'bn'
        ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
        : 'Password should be at least 6 characters long.';

    case 'auth/invalid-email':
      return lang === 'bn'
        ? 'অনুগ্রহ করে সঠিক ফরম্যাটের ইমেইল ঠিকানা লিখুন।'
        : 'Please enter a valid email address.';

    case 'auth/too-many-requests':
      return lang === 'bn'
        ? 'অনেকবার ভুল চেষ্টা করা হয়েছে। নিরাপত্তার স্বার্থে কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'Too many failed attempts. Please wait a few minutes and try again.';

    case 'auth/network-request-failed':
      return lang === 'bn'
        ? 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। নেটওয়ার্ক যাচাই করে আবার চেষ্টা করুন।'
        : 'Network error. Please check your internet connection and try again.';

    case 'auth/user-disabled':
      return lang === 'bn'
        ? 'এই অ্যাকাউন্টটি নিষ্ক্রিয় বা স্থগিত করা হয়েছে। সহায়তার জন্য সাপোর্ট ডেস্কে যোগাযোগ করুন।'
        : 'This account has been disabled. Please contact the Support Desk for help.';

    case 'auth/account-exists-with-different-credential':
      return lang === 'bn'
        ? 'এই ইমেইলে অন্য লগইন পদ্ধতি (ইমেইল/পাসওয়ার্ড বা Google) যুক্ত আছে। সেই পদ্ধতি দিয়ে লগইন করুন।'
        : 'An account already exists with this email using a different sign-in method. Please sign in with that method.';

    case 'auth/unauthorized-domain':
      return lang === 'bn'
        ? 'এই ডোমেইনটি Firebase Console > Authentication > Settings > Authorized domains-এ যুক্ত নেই (যেমন: "mydatasarverorg-ux.github.io")।'
        : 'This domain is not authorized in Firebase Console > Authentication > Settings > Authorized domains yet.';

    case 'auth/popup-blocked':
      return lang === 'bn'
        ? 'লগইন পপআপ ব্লক হয়েছে। ব্রাউজার পপআপ অনুমতি দিন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
        : 'Sign-in popup was blocked. Please allow popups or sign in with Email & Password.';

    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return lang === 'bn'
        ? isNativeApkApp()
          ? 'Google লগইন বাতিল হয়েছে বা ব্রাউজার পপআপ আটকে গেছে। আবার চেষ্টা করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Google সাইন-ইন বাতিল হয়েছে। আবার "Continue with Google" বাটনে চাপুন।'
        : isNativeApkApp()
        ? 'Google sign-in was cancelled or interrupted. Try again, or sign in with Email & Password.'
        : 'Google sign-in was cancelled. Please tap "Continue with Google" to try again.';

    default:
      if (rawMsg) return rawMsg;
      if (context === 'signup') {
        return lang === 'bn'
          ? 'অ্যাকাউন্ট তৈরি করা যায়নি। আপনার তথ্যগুলো যাচাই করে আবার চেষ্টা করুন।'
          : 'Unable to create account. Please check your details and try again.';
      }
      if (context === 'reset') {
        return lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি। ইমেইল ঠিকানাটি যাচাই করুন।'
          : 'Failed to send password reset email. Please check the email address.';
      }
      if (context === 'google') {
        return lang === 'bn'
          ? 'Google দিয়ে লগইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন বা ইমেইল-পাসওয়ার্ড ব্যবহার করুন।'
          : 'Unable to complete Google sign-in. Please try again or use Email & Password.';
      }
      return lang === 'bn'
        ? 'লগইন করা যায়নি। আপনার ইমেইল ও পাসওয়ার্ড যাচাই করে আবার চেষ্টা করুন।'
        : 'Unable to sign in. Please verify your email and password.';
  }
}

interface AuthContextType {
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  initializing: boolean;
  loading: boolean;
  authError: string | null;
  sessionSyncError: string | null;
  retryingSession: boolean;
  retryDeviceSessionVerification: () => Promise<void>;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  deletionNotice: { daysRemaining: number } | null;
  isAppLocked: boolean;
  unlockAppWithPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  setAppLockPin: (pin: string) => Promise<void>;
  clearAppLockPin: () => Promise<void>;
  lockAppNow: () => void;
  resendVerificationEmail: () => Promise<void>;
  recoverAccount: () => Promise<void>;
  requestAccountDeletion: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUpWithEmail: (
    email: string,
    pass: string,
    name: string,
    username?: string,
    phoneNumber?: string
  ) => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  sendMagicSignInLink: (email: string) => Promise<void>;
  completeMagicSignInLink: (overrideEmail?: string) => Promise<void>;
  dismissMagicLinkPrompt: () => void;
  pendingMagicLinkPrompt: boolean;
  apkMagicLinkWaiting: boolean;
  cancelApkMagicLinkWait: () => Promise<void>;
  pendingBrowserApproval: { relayId: string; magicLinkUrl: string } | null;
  approveBrowserMagicLinkRelay: () => Promise<'ok' | 'expired' | 'already_used' | 'not_found' | 'invalid'>;
  dismissBrowserMagicLinkApproval: () => void;
  publicAuthFlags: PublicAuthFlags;
  globalSecuritySettings: AppSecuritySettings;
  sendPasswordReset: (email: string) => Promise<void>;
  changePassword: (currentPass: string, newPass: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  savePhoneNumber: (phoneNumber: string, username?: string, discoverableByPhone?: boolean) => Promise<void>;
  updateProfile: (
    displayName: string,
    about: string,
    photoURL: string,
    username?: string,
    phoneNumber?: string,
    discoverableByPhone?: boolean
  ) => Promise<void>;
  clearAuthError: () => void;
  currentDeviceId: string;
  currentDeviceSession: DeviceSession | null;
  userSessions: DeviceSession[];
  pendingApprovalSessions: DeviceSession[];
  adminAlertSessions: DeviceSession[];
  isVerifiedSuperAdmin: boolean;
  deviceLimitsSummary: { mobile: number; web: number };
  hasPasswordProvider: boolean;
  approvePendingDevice: (targetDeviceId: string) => Promise<void>;
  rejectPendingDevice: (
    targetDeviceId: string,
    verification?: OwnerVerificationInput
  ) => Promise<void>;
  acknowledgeAdminAlert: (targetDeviceId: string, trustDevice: boolean) => Promise<void>;
  blockDeviceWithVerification: (
    targetDeviceId: string,
    verification?: OwnerVerificationInput
  ) => Promise<void>;
  trustOrUntrustDevice: (targetDeviceId: string, trusted: boolean) => Promise<void>;
  logoutAllOtherDevices: () => Promise<number>;
  removeDeviceHistoryItem: (targetDeviceId: string) => Promise<void>;
  retryCurrentDeviceApproval: () => Promise<void>;
  selfApproveCurrentDeviceWithPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  forceLogoutOtherDevice: (targetDeviceId: string) => Promise<void>;
  updateOptionalDevice2FA: (enabled: boolean) => Promise<void>;
  refreshPendingDeviceQr: () => Promise<{ challenge: string; expiresAtMs: number } | null>;
  approveDeviceByQr: (payload: DeviceApprovalQrPayload) => Promise<DeviceSession>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_UNLOCK_PREFIX = 'anomah_pin_unlocked_';

function markPinSessionUnlocked(uid: string) {
  try {
    sessionStorage.setItem(`${SESSION_UNLOCK_PREFIX}${uid}`, '1');
  } catch {
    // ignore storage limits
  }
}

function clearPinSessionUnlocked(uid: string) {
  try {
    sessionStorage.removeItem(`${SESSION_UNLOCK_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

function isPinSessionUnlocked(uid: string): boolean {
  try {
    return sessionStorage.getItem(`${SESSION_UNLOCK_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

const CACHED_PROFILE_PREFIX = 'anomah_cached_profile_';

function saveCachedUserProfile(profile: UserProfile | null | undefined) {
  if (!profile?.userId) return;
  if (profile.isBanned) {
    clearCachedUserProfile(profile.userId);
    return;
  }
  const delStatus = checkAccountDeletionStatus(profile);
  if (delStatus.isScheduled && delStatus.isExpired) {
    clearCachedUserProfile(profile.userId);
    return;
  }
  try {
    localStorage.setItem(`${CACHED_PROFILE_PREFIX}${profile.userId}`, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

function getCachedUserProfile(uid: string): UserProfile | null {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${CACHED_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (!parsed || parsed.userId !== uid) return null;
    if (parsed.isBanned) {
      clearCachedUserProfile(uid);
      return null;
    }
    const delStatus = checkAccountDeletionStatus(parsed);
    if (delStatus.isScheduled && delStatus.isExpired) {
      clearCachedUserProfile(uid);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearCachedUserProfile(uid?: string | null) {
  if (!uid) return;
  try {
    localStorage.removeItem(`${CACHED_PROFILE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionSyncError, setSessionSyncError] = useState<string | null>(null);
  const [retryingSession, setRetryingSession] = useState(false);
  const [deletionNotice, setDeletionNotice] = useState<{ daysRemaining: number } | null>(null);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [currentDeviceId] = useState<string>(() => getOrCreateDeviceId());
  const [userSessions, setUserSessions] = useState<DeviceSession[]>([]);
  const [currentDeviceSession, setCurrentDeviceSession] = useState<DeviceSession | null>(null);
  const [globalSecuritySettings, setGlobalSecuritySettings] =
    useState<AppSecuritySettings>(DEFAULT_SECURITY_SETTINGS);
  const [publicAuthFlags, setPublicAuthFlags] =
    useState<PublicAuthFlags>(DEFAULT_PUBLIC_AUTH_FLAGS);
  const [pendingMagicLinkPrompt, setPendingMagicLinkPrompt] = useState(false);
  const [activeMagicRelayId, setActiveMagicRelayId] = useState<string | null>(() =>
    isNativeApkApp() ? getPendingRelayIdLocal() : null
  );
  const [pendingBrowserApproval, setPendingBrowserApproval] = useState<{
    relayId: string;
    magicLinkUrl: string;
  } | null>(null);
  const [adminSecuritySettings, setAdminSecuritySettings] =
    useState<AdminSecuritySettings>(DEFAULT_ADMIN_SECURITY_SETTINGS);

  // Prevents locking the user out immediately during an explicit login/signup action
  const explicitAuthInProgressRef = useRef(false);
  const signingOutRef = useRef(false);
  const magicLinkCheckedRef = useRef(false);
  const pendingMagicLinkUrlRef = useRef<string | null>(null);
  const knownPendingAlertIdsRef = useRef<Set<string>>(new Set());
  const knownAdminAlertIdsRef = useRef<Set<string>>(new Set());
  const wasSessionActiveRef = useRef(false);

  const publicAuthFlagsRef = useRef<PublicAuthFlags>(DEFAULT_PUBLIC_AUTH_FLAGS);

  const syncUserProfileWithTimeout = (
    input: Parameters<typeof syncUserProfile>[0],
    timeoutMs = 20000
  ): ReturnType<typeof syncUserProfile> => {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('profile-sync-timeout'));
        }
      }, timeoutMs);
      syncUserProfile(input).then(
        (profile) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(profile);
          }
        },
        (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        }
      );
    });
  };

  // Unconditional pre-login subscription to zero-PII public auth feature flags
  useEffect(() => {
    return subscribeToPublicAuthFlags((flags) => {
      publicAuthFlagsRef.current = flags;
      setPublicAuthFlags(flags);
      try {
        if (!localStorage.getItem('anomah_chat_theme') && flags.defaultTheme) {
          setThemeState(flags.defaultTheme);
        }
      } catch {
        // ignore storage
      }
    });
  }, []);

  const fetchLivePlatformControls = async (): Promise<PlatformFeatureConfig> => {
    const flags = publicAuthFlagsRef.current;
    if (!auth.currentUser) {
      return normalizePlatformFeatureConfig({
        ...DEFAULT_PLATFORM_FEATURE_CONFIG,
        allowNewSignups: flags.allowNewSignups,
        enableGoogleSignIn: flags.enableGoogleSignIn,
        enableEmailPasswordSignIn: flags.enableEmailPasswordSignIn,
        enablePwaInstallPrompt: flags.enablePwaInstallPrompt,
        allowQuickTapSavedAccounts: flags.allowQuickTapSavedAccounts,
        maxAccountsPerPhone: flags.maxAccountsPerPhone,
        allowLanguageSwitching: flags.allowLanguageSwitching,
        defaultTheme: flags.defaultTheme,
        allowPinDeviceApproval: flags.allowPinDeviceApproval,
      });
    }
    try {
      const snap = await getDoc(doc(db, 'app_settings', 'platform_controls'));
      if (snap.exists()) {
        return normalizePlatformFeatureConfig(snap.data() as Partial<PlatformFeatureConfig>);
      }
    } catch {
      // fallback to defaults
    }
    return DEFAULT_PLATFORM_FEATURE_CONFIG;
  };

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('anomah_chat_theme') as ThemeMode | null;
    return saved === 'minimal-light' || saved === 'telegram-blue' || saved === 'deep-slate'
      ? saved
      : 'deep-slate';
  });

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    localStorage.setItem('anomah_chat_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    syncNativeSystemBars(getThemeSystemBarHex(newTheme), newTheme === 'minimal-light');
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    syncNativeSystemBars(getThemeSystemBarHex(theme), theme === 'minimal-light');
  }, [theme]);

  // Clean up any legacy insecure localStorage keys from older builds
  useEffect(() => {
    try {
      localStorage.removeItem('anomah_active_pin_user');
    } catch {
      // ignore
    }
  }, []);

  // Presence & Heartbeat tracking (only while unlocked)
  useEffect(() => {
    if (!user?.userId || isAppLocked) return;

    setPresence(user.userId, true);

    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setPresence(user.userId, true, 1);
      }
    }, 60000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setPresence(user.userId, false);
      } else {
        setPresence(user.userId, true);
      }
    };

    const handleTeardown = () => {
      setPresence(user.userId, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleTeardown);
    window.addEventListener('beforeunload', handleTeardown);

    return () => {
      clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleTeardown);
      window.removeEventListener('beforeunload', handleTeardown);
    };
  }, [user?.userId, isAppLocked]);

  // Live synchronization of current user profile (ban status, unban, warnings, app lock)
  useEffect(() => {
    if (!user?.userId) return;

    const userDocRef = doc(db, 'users', user.userId);
    const unsubscribe = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const fresh = snap.data() as UserProfile;
          if (fresh.hasAppLockPin === false) {
            markPinSessionUnlocked(fresh.userId || user.userId);
            setIsAppLocked(false);
          }
          saveCachedUserProfile({ ...fresh, userId: fresh.userId || user.userId });
          setUser((prev) => {
            if (!prev) return fresh;
            if (
              prev.isBanned !== fresh.isBanned ||
              prev.banReason !== fresh.banReason ||
              prev.bannedUntil !== fresh.bannedUntil ||
              prev.bannedUntilMs !== fresh.bannedUntilMs ||
              prev.warningNotice !== fresh.warningNotice ||
              prev.warningDismissed !== fresh.warningDismissed ||
              prev.warningIssuedAt !== fresh.warningIssuedAt ||
              prev.status !== fresh.status ||
              prev.displayName !== fresh.displayName ||
              prev.about !== fresh.about ||
              prev.photoURL !== fresh.photoURL ||
              prev.username !== fresh.username ||
              prev.phoneNumber !== fresh.phoneNumber ||
              prev.initialPhoneNumber !== fresh.initialPhoneNumber ||
              prev.lastPhoneChangedAt !== fresh.lastPhoneChangedAt ||
              prev.phoneChangeCooldownBypass !== fresh.phoneChangeCooldownBypass ||
              JSON.stringify(prev.phoneHistory || []) !== JSON.stringify(fresh.phoneHistory || []) ||
              JSON.stringify(prev.deviceLimits || null) !== JSON.stringify(fresh.deviceLimits || null) ||
              prev.discoverableByPhone !== fresh.discoverableByPhone ||
              prev.hasAppLockPin !== fresh.hasAppLockPin ||
              prev.requireDeviceApproval !== fresh.requireDeviceApproval ||
              prev.primaryMailHandle !== fresh.primaryMailHandle ||
              prev.customThemeId !== fresh.customThemeId ||
              prev.mailInboxThemeId !== fresh.mailInboxThemeId ||
              prev.customWallpaperUrl !== fresh.customWallpaperUrl ||
              prev.customWallpaperDim !== fresh.customWallpaperDim ||
              prev.customWallpaperOverlayColor !== fresh.customWallpaperOverlayColor ||
              prev.customWallpaperBlur !== fresh.customWallpaperBlur ||
              prev.customWallpaperFit !== fresh.customWallpaperFit ||
              JSON.stringify(prev.mailAliases || []) !== JSON.stringify(fresh.mailAliases || []) ||
              JSON.stringify(prev.featureOverrides || null) !== JSON.stringify(fresh.featureOverrides || null)
            ) {
              return { ...prev, ...fresh };
            }
            return prev;
          });
        }
      },
      (error) => {
        console.warn('User profile sync subscription notice:', error);
      }
    );

    return () => unsubscribe();
  }, [user?.userId]);

  const isVerifiedSuperAdmin = Boolean(
    user && firebaseUser?.emailVerified && isSuperAdmin(user.email)
  );

  // Subscribe to Super Admin dedicated security policy only when verified Super Admin is signed in
  useEffect(() => {
    if (!user?.userId || !isVerifiedSuperAdmin) {
      setAdminSecuritySettings(DEFAULT_ADMIN_SECURITY_SETTINGS);
      return;
    }
    return subscribeToAdminSecuritySettings((settings) => {
      setAdminSecuritySettings(settings);
    });
  }, [user?.userId, isVerifiedSuperAdmin]);

  // Global security settings & real-time per-device session listener
  useEffect(() => {
    if (!user?.userId) {
      setUserSessions([]);
      setCurrentDeviceSession(null);
      knownPendingAlertIdsRef.current.clear();
      knownAdminAlertIdsRef.current.clear();
      wasSessionActiveRef.current = false;
      return;
    }

    const unsubSettings = subscribeToGlobalSecuritySettings((settings) => {
      setGlobalSecuritySettings(settings);
    });

    const unsubSessions = subscribeToUserDeviceSessions(user.userId, (sessions) => {
      setUserSessions(sessions);
      const mine = sessions.find((s) => s.deviceId === currentDeviceId) || null;
      if (mine) {
        if (mine.status === 'active') {
          wasSessionActiveRef.current = true;
        } else if (mine.status === 'rejected') {
          wasSessionActiveRef.current = false;
        } else if (
          mine.status === 'logged_out' &&
          !explicitAuthInProgressRef.current &&
          !signingOutRef.current
        ) {
          wasSessionActiveRef.current = false;
          const lang = getActiveLanguage();
          setAuthError(
            lang === 'bn'
              ? 'অন্য ডিভাইস বা অ্যাডমিন থেকে আপনার এই সেশনটি লগ-আউট করা হয়েছে।'
              : 'This device session was signed out from another trusted device or by an administrator.'
          );
          clearPinSessionUnlocked(user.userId);
          setCurrentDeviceSession(mine);
          signOut(auth).catch(() => {});
          return;
        }
        setCurrentDeviceSession(mine);
      } else {
        setCurrentDeviceSession(null);
        if (
          wasSessionActiveRef.current &&
          !explicitAuthInProgressRef.current &&
          !signingOutRef.current
        ) {
          wasSessionActiveRef.current = false;
          const lang = getActiveLanguage();
          setAuthError(
            lang === 'bn'
              ? 'অ্যাডমিন বা অন্য ডিভাইস থেকে এই সেশন রেকর্ডটি সরানো হয়েছে।'
              : 'This device session record was removed by an administrator.'
          );
          clearPinSessionUnlocked(user.userId);
          signOut(auth).catch(() => {});
          return;
        }
      }

      // Desktop/PWA notification when a new unapproved login awaits owner action
      if (mine?.status === 'active') {
        const pendingOthers = sessions.filter(
          (s) => s.status === 'pending_approval' && s.deviceId !== currentDeviceId
        );
        for (const p of pendingOthers) {
          if (!knownPendingAlertIdsRef.current.has(p.deviceId)) {
            knownPendingAlertIdsRef.current.add(p.deviceId);
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                const lang = getActiveLanguage();
                new Notification(
                  lang === 'bn'
                    ? 'নতুন ডিভাইস থেকে লগইন সতর্কতা!'
                    : 'New Device Login Alert!',
                  {
                    body:
                      lang === 'bn'
                        ? `${p.deviceLabel} থেকে লগইনের চেষ্টা হয়েছে। অনুমোদন বা ব্লক করতে অ্যাপ খুলুন।`
                        : `${p.deviceLabel} is requesting access. Open the app to approve or reject.`,
                    tag: `login_alert_${p.deviceId}`,
                  }
                );
              } catch {
                // Ignore Notification errors on unsupported platforms
              }
            }
          }
        }

        // Fast-Alert notification for verified Super Admin new logins
        if (isVerifiedSuperAdmin) {
          const fastAlerts = sessions.filter(
            (s) =>
              s.status === 'active' &&
              s.adminAlertPending === true &&
              s.deviceId !== currentDeviceId
          );
          for (const a of fastAlerts) {
            if (!knownAdminAlertIdsRef.current.has(a.deviceId)) {
              knownAdminAlertIdsRef.current.add(a.deviceId);
              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  const lang = getActiveLanguage();
                  new Notification(
                    lang === 'bn'
                      ? 'সুপার অ্যাডমিন নতুন ডিভাইস লগইন!'
                      : 'Super Admin New Device Login',
                    {
                      body:
                        lang === 'bn'
                          ? `${a.deviceLabel}${a.approxLocation ? ` (${a.approxLocation})` : ''} থেকে লগইন হয়েছে। আপনি না হলে ব্লক করুন।`
                          : `Signed in from ${a.deviceLabel}${a.approxLocation ? ` (${a.approxLocation})` : ''}. Review in app.`,
                      tag: `admin_alert_${a.deviceId}`,
                    }
                  );
                } catch {
                  // Ignore Notification errors on unsupported platforms
                }
              }
            }
          }
        }
      }
    });

    return () => {
      unsubSettings();
      unsubSessions();
    };
  }, [user?.userId, currentDeviceId, isVerifiedSuperAdmin]);

  // Check deletion status on login
  const verifyDeletionStatus = (profile: UserProfile): boolean => {
    const status = checkAccountDeletionStatus(profile);
    if (status.isScheduled) {
      if (status.isExpired) {
        const lang = getActiveLanguage();
        setAuthError(
          lang === 'bn'
            ? 'এই অ্যাকাউন্টটি ডিলিট শিডিউলে ছিল এবং রিকভারির সময়সীমা শেষ হয়ে গেছে।'
            : 'This account was scheduled for deletion and its recovery grace period has expired.'
        );
        return false;
      } else {
        setDeletionNotice({ daysRemaining: status.daysRemaining });
      }
    } else {
      setDeletionNotice(null);
    }
    return true;
  };

  useEffect(() => {
    const hydrateFromOfflineCache = (uid: string): boolean => {
      const cached = getCachedUserProfile(uid);
      if (!cached) return false;
      if (!verifyDeletionStatus(cached)) {
        clearCachedUserProfile(uid);
        return false;
      }
      if (cached.hasAppLockPin && !isPinSessionUnlocked(cached.userId)) {
        setIsAppLocked(true);
      } else {
        setIsAppLocked(false);
      }
      setAuthError(null);
      setSessionSyncError(null);
      setUser(cached);
      return true;
    };

    const unsubscribe = onAuthStateChanged(auth, async (current) => {
      setFirebaseUser(current);
      if (current) {
        if (explicitAuthInProgressRef.current) {
          return;
        }
        // Instant hydration from verified local cache (offline or online) while cloud sync runs
        const hydratedFromCache = hydrateFromOfflineCache(current.uid);
        if (hydratedFromCache) {
          setInitializing(false);
          setLoading(false);
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          if (hydratedFromCache) {
            return;
          }
        }
        try {
          const profile = await syncUserProfileWithTimeout({
            uid: current.uid,
            displayName: current.displayName,
            email: current.email,
            photoURL: current.photoURL,
          });
          if (verifyDeletionStatus(profile)) {
            const devSess = await registerOrSyncDeviceSession(profile);
            if (devSess?.status === 'logged_out') {
              wasSessionActiveRef.current = false;
              setCurrentDeviceSession(null);
              const lang = getActiveLanguage();
              setAuthError(
                lang === 'bn'
                  ? 'অ্যাডমিন থেকে এই ডিভাইস ক্যাটাগরির অনুমতি বন্ধ (লিমিট ০) করা হয়েছে।'
                  : 'Access from this device category has been restricted by an administrator.'
              );
              clearPinSessionUnlocked(profile.userId);
              clearCachedUserProfile(profile.userId);
              await signOut(auth);
              setUser(null);
              setIsAppLocked(false);
              setLoading(false);
              return;
            }
            if (devSess) {
              wasSessionActiveRef.current = devSess.status === 'active';
              setCurrentDeviceSession(devSess);
              setSessionSyncError(null);
            } else {
              wasSessionActiveRef.current = false;
              setCurrentDeviceSession(null);
              const lang = getActiveLanguage();
              setSessionSyncError(
                lang === 'bn'
                  ? 'ডিভাইস সেশন যাচাই সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
                  : 'Could not verify this device session. Please retry.'
              );
            }
            if (profile.hasAppLockPin && !isPinSessionUnlocked(profile.userId)) {
              setIsAppLocked(true);
            } else {
              setIsAppLocked(false);
            }
            saveCachedUserProfile(profile);
            setUser(profile);
            if (
              publicAuthFlagsRef.current.allowQuickTapSavedAccounts !== false &&
              isDeviceAccountSaved(profile.userId) &&
              profile.email
            ) {
              const isGoogleUser = current.providerData.some((p) => p.providerId === 'google.com');
              const isMagicLinkUser =
                current.providerData.some((p) => p.providerId === 'emailLink') &&
                !current.providerData.some((p) => p.providerId === 'password');
              saveDeviceAccount({
                userId: profile.userId,
                displayName: profile.displayName,
                photoURL: profile.photoURL || '',
                email: profile.email,
                provider: isGoogleUser ? 'google' : isMagicLinkUser ? 'magic_link' : 'password',
              });
            }
          } else {
            clearCachedUserProfile(profile.userId);
            if (!profile.isBanned && profile.phoneNumber) {
              await releasePhoneSlot(profile.userId, profile.phoneNumber).catch(() => {});
            }
            await finalizeExpiredAccountDeletion(profile).catch(() => {});
            await markDeviceSessionLoggedOut(profile.userId, currentDeviceId).catch(() => {});
            await signOut(auth);
            setIsAppLocked(false);
          }
        } catch (err) {
          const isTimeout =
            err instanceof Error && err.message.toLowerCase().includes('profile-sync-timeout');
          // Fall back cleanly to cached profile when offline or slow cloud sync fails
          if (hydrateFromOfflineCache(current.uid)) {
            console.warn(
              isTimeout
                ? 'Background profile sync timed out; keeping cached session active.'
                : 'Background profile sync delayed; keeping cached session active.'
            );
          } else {
            console.error('Failed to sync profile on state change:', err);
            const lang = getActiveLanguage();
            setAuthError(
              lang === 'bn'
                ? 'ক্লাউড প্রোফাইল লোড করতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
                : 'Failed to load your cloud profile. Please check your connection and try again.'
            );
          }
        }
      } else {
        setUser(null);
        setCurrentDeviceSession(null);
        setSessionSyncError(null);
        setDeletionNotice(null);
        setIsAppLocked(false);
      }
      setInitializing(false);
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Automatically re-sync profile & device session once connectivity returns
  useEffect(() => {
    const handleOnline = async () => {
      const current = auth.currentUser;
      if (!current || explicitAuthInProgressRef.current || signingOutRef.current) return;
      try {
        const profile = await syncUserProfileWithTimeout({
          uid: current.uid,
          displayName: current.displayName,
          email: current.email,
          photoURL: current.photoURL,
        });
        if (!verifyDeletionStatus(profile)) {
          clearCachedUserProfile(profile.userId);
          if (!profile.isBanned && profile.phoneNumber) {
            await releasePhoneSlot(profile.userId, profile.phoneNumber).catch(() => {});
          }
          await finalizeExpiredAccountDeletion(profile).catch(() => {});
          await markDeviceSessionLoggedOut(profile.userId, currentDeviceId).catch(() => {});
          await signOut(auth);
          setUser(null);
          setIsAppLocked(false);
          return;
        }
        const devSess = await registerOrSyncDeviceSession(profile);
        if (devSess?.status === 'logged_out') {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          clearPinSessionUnlocked(profile.userId);
          clearCachedUserProfile(profile.userId);
          const lang = getActiveLanguage();
          setAuthError(
            lang === 'bn'
              ? 'অ্যাডমিন থেকে এই ডিভাইস ক্যাটাগরির অনুমতি বন্ধ (লিমিট ০) করা হয়েছে।'
              : 'Access from this device category has been restricted by an administrator.'
          );
          await signOut(auth);
          setUser(null);
          setIsAppLocked(false);
          return;
        }
        if (devSess) {
          wasSessionActiveRef.current = devSess.status === 'active';
          setCurrentDeviceSession(devSess);
          setSessionSyncError(null);
        }
        saveCachedUserProfile(profile);
        setAuthError(null);
        setUser(profile);
      } catch {
        // Keep current cached session silently until next successful sync
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [currentDeviceId]);

  const signInWithGoogle = async () => {
    // Check live-synced flags synchronously to preserve the WebView user-gesture needed for onCreateWindow popup
    const flags = publicAuthFlagsRef.current;
    const lang = getActiveLanguage();
    setAuthError(null);
    if (flags.enableGoogleSignIn === false) {
      setLoading(false);
      setAuthError(
        lang === 'bn'
          ? 'অ্যাডমিন বর্তমানে Google সাইন-ইন সাময়িকভাবে বন্ধ রেখেছেন।'
          : 'Google sign-in is currently disabled by the administrator.'
      );
      return;
    }
    setLoading(true);
    explicitAuthInProgressRef.current = true;
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user) {
        markPinSessionUnlocked(res.user.uid);
        setIsAppLocked(false);
        const profile = await syncUserProfileWithTimeout({
          uid: res.user.uid,
          displayName: res.user.displayName,
          email: res.user.email,
          photoURL: res.user.photoURL,
        });
        if (!verifyDeletionStatus(profile)) {
          if (!profile.isBanned && profile.phoneNumber) {
            await releasePhoneSlot(profile.userId, profile.phoneNumber).catch(() => {});
          }
          await finalizeExpiredAccountDeletion(profile).catch(() => {});
          await signOut(auth);
          setIsAppLocked(false);
          return;
        }
        const devSess = await registerOrSyncDeviceSession(profile);
        if (devSess?.status === 'logged_out') {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          const lang = getActiveLanguage();
          setAuthError(
            lang === 'bn'
              ? 'অ্যাডমিন থেকে এই ডিভাইস ক্যাটাগরির অনুমতি বন্ধ (লিমিট ০) করা হয়েছে।'
              : 'Access from this device category has been restricted by an administrator.'
          );
          clearPinSessionUnlocked(profile.userId);
          await signOut(auth);
          setIsAppLocked(false);
          return;
        }
        if (devSess) {
          wasSessionActiveRef.current = devSess.status === 'active';
          setCurrentDeviceSession(devSess);
          setSessionSyncError(null);
        } else {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          const lang = getActiveLanguage();
          setSessionSyncError(
            lang === 'bn'
              ? 'ডিভাইস সেশন যাচাই সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not verify this device session. Please retry.'
          );
        }
        setUser(profile);
        if (devSess?.status === 'active') {
          setPresence(res.user.uid, true);
        }
        if (
          flags.allowQuickTapSavedAccounts !== false &&
          (consumeRememberDevicePending() || isDeviceAccountSaved(profile.userId))
        ) {
          if (profile.email) {
            saveDeviceAccount({
              userId: profile.userId,
              displayName: profile.displayName,
              photoURL: profile.photoURL || '',
              email: profile.email,
              provider: 'google',
            });
          }
        }
      }
    } catch (err: unknown) {
      console.warn('Google sign-in attempt notice:', err);
      const lang = getActiveLanguage();
      setAuthError(formatFirebaseAuthError(err, 'google', lang));
    } finally {
      explicitAuthInProgressRef.current = false;
      setLoading(false);
    }
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    name: string,
    username?: string,
    phoneNumber?: string
  ) => {
    setLoading(true);
    setAuthError(null);
    explicitAuthInProgressRef.current = true;
    const lang = getActiveLanguage();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().slice(0, 100);
    const cleanUsername = username ? username.trim().toLowerCase().replace(/^@/, '') : undefined;
    const phoneCheck = validateMobileNumber(phoneNumber, lang);

    try {
      const flags = publicAuthFlagsRef.current.updatedAt
        ? publicAuthFlagsRef.current
        : await getPublicAuthFlags();
      if (flags.allowNewSignups === false || flags.enableEmailPasswordSignIn === false) {
        throw new Error(
          lang === 'bn'
            ? 'অ্যাডমিন বর্তমানে নতুন অ্যাকাউন্ট রেজিস্ট্রেশন বন্ধ রেখেছেন।'
            : 'New account sign-ups are currently disabled by the administrator.'
        );
      }
      if (!phoneCheck.valid) {
        throw new Error(
          phoneCheck.error ||
            (lang === 'bn' ? 'দয়া করে সঠিক মোবাইল নম্বর দিন।' : 'Please enter a valid mobile number.')
        );
      }
      if (cleanUsername && cleanUsername.length < 3) {
        throw new Error(
          lang === 'bn'
            ? 'ইউজারনেম দিলে কমপক্ষে ৩ অক্ষরের হতে হবে।'
            : 'Username must be at least 3 characters if provided.'
        );
      }
      const cleanPhone = phoneCheck.normalized;

      const res = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      if (res.user) {
        let claimedSlot = false;
        try {
          if (cleanUsername && cleanUsername.length >= 3) {
            const available = await isUsernameAvailable(cleanUsername, res.user.uid);
            if (!available) {
              throw new Error(
                lang === 'bn'
                  ? `@${cleanUsername} ইউজারনেমটি ইতিমধ্যেই অন্য কেউ ব্যবহার করছে। অনুগ্রহ করে অন্য ইউজারনেম দিন অথবা ঘরটি ফাঁকা রাখুন।`
                  : `Username @${cleanUsername} is already taken. Please choose another username or leave it blank.`
              );
            }
          }

          await claimPhoneSlot(res.user.uid, cleanPhone, lang, flags.maxAccountsPerPhone);
          claimedSlot = true;

          markPinSessionUnlocked(res.user.uid);
          setIsAppLocked(false);
          await updateFirebaseProfile(res.user, { displayName: cleanName });
          const profile = await syncUserProfileWithTimeout({
            uid: res.user.uid,
            displayName: cleanName,
            email: cleanEmail,
            photoURL: generateInitialAvatarDataUrl(cleanName, { randomColor: true }),
            phoneNumber: cleanPhone,
            username: cleanUsername,
          });

          // Send verification link non-blockingly so Super Admin / standard accounts can verify email
          sendEmailVerification(res.user).catch(() => {});

          const devSess = await registerOrSyncDeviceSession(profile);
          if (devSess) {
            if (devSess.status === 'active') wasSessionActiveRef.current = true;
            setCurrentDeviceSession(devSess);
            setSessionSyncError(null);
          } else {
            wasSessionActiveRef.current = false;
            setCurrentDeviceSession(null);
            setSessionSyncError(
              lang === 'bn'
                ? 'ডিভাইস সেশন যাচাই সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
                : 'Could not verify this device session. Please retry.'
            );
          }
          setUser(profile);
          if (devSess?.status === 'active') {
            setPresence(res.user.uid, true);
          }
          if (flags.allowQuickTapSavedAccounts !== false && consumeRememberDevicePending()) {
            saveDeviceAccount({
              userId: profile.userId,
              displayName: profile.displayName,
              photoURL: profile.photoURL || '',
              email: cleanEmail,
              provider: 'password',
            });
          }
        } catch (innerErr) {
          if (claimedSlot) {
            await releasePhoneSlot(res.user.uid, cleanPhone).catch(() => {});
          }
          await deleteUser(res.user).catch(() => {});
          await signOut(auth).catch(() => {});
          setUser(null);
          throw innerErr;
        }
      }
    } catch (err: unknown) {
      console.warn('Email sign up error:', err);
      const phoneLimitMsg = formatPhoneLimitError(err, lang);
      if (phoneLimitMsg) {
        setAuthError(phoneLimitMsg);
      } else {
        setAuthError(formatFirebaseAuthError(err, 'signup', lang));
      }
      throw err;
    } finally {
      explicitAuthInProgressRef.current = false;
      setLoading(false);
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    setLoading(true);
    setAuthError(null);
    explicitAuthInProgressRef.current = true;
    const lang = getActiveLanguage();
    const cleanEmail = email.trim().toLowerCase();

    try {
      // Use live-synced flags immediately so email/password auth never hangs waiting on Firestore before signing in
      const flags = publicAuthFlagsRef.current;
      const isSuperAdminEmail = cleanEmail === SUPER_ADMIN_EMAIL.toLowerCase();
      if (flags.enableEmailPasswordSignIn === false && !isSuperAdminEmail) {
        throw new Error(
          lang === 'bn'
            ? 'অ্যাডমিন বর্তমানে ইমেইল ও পাসওয়ার্ড লগইন সাময়িকভাবে বন্ধ রেখেছেন।'
            : 'Email & password sign-in is currently disabled by the administrator.'
        );
      }
      const res = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      if (res.user) {
        markPinSessionUnlocked(res.user.uid);
        setIsAppLocked(false);
        const profile = await syncUserProfileWithTimeout({
          uid: res.user.uid,
          displayName: res.user.displayName,
          email: cleanEmail,
          photoURL: res.user.photoURL,
        });
        if (!verifyDeletionStatus(profile)) {
          if (!profile.isBanned && profile.phoneNumber) {
            await releasePhoneSlot(profile.userId, profile.phoneNumber).catch(() => {});
          }
          await finalizeExpiredAccountDeletion(profile).catch(() => {});
          await signOut(auth);
          setIsAppLocked(false);
          return;
        }
        const devSess = await registerOrSyncDeviceSession(profile);
        if (devSess?.status === 'logged_out') {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          setAuthError(
            lang === 'bn'
              ? 'অ্যাডমিন থেকে এই ডিভাইস ক্যাটাগরির অনুমতি বন্ধ (লিমিট ০) করা হয়েছে।'
              : 'Access from this device category has been restricted by an administrator.'
          );
          clearPinSessionUnlocked(profile.userId);
          await signOut(auth);
          setIsAppLocked(false);
          return;
        }
        if (devSess) {
          wasSessionActiveRef.current = devSess.status === 'active';
          setCurrentDeviceSession(devSess);
          setSessionSyncError(null);
        } else {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          setSessionSyncError(
            lang === 'bn'
              ? 'ডিভাইস সেশন যাচাই সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not verify this device session. Please retry.'
          );
        }
        setUser(profile);
        if (devSess?.status === 'active') {
          setPresence(res.user.uid, true);
        }
        if (
          flags.allowQuickTapSavedAccounts !== false &&
          (consumeRememberDevicePending() || isDeviceAccountSaved(profile.userId))
        ) {
          saveDeviceAccount({
            userId: profile.userId,
            displayName: profile.displayName,
            photoURL: profile.photoURL || '',
            email: cleanEmail,
            provider: 'password',
          });
        }
      }
    } catch (err: unknown) {
      console.warn('Email sign in error:', err);
      if (err instanceof Error && err.message === 'profile-sync-timeout') {
        setAuthError(
          lang === 'bn'
            ? 'লগইন হয়েছে কিন্তু প্রোফাইল লোড হতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'
            : 'Signed in, but loading your profile timed out. Please check your connection and try again.'
        );
      } else {
        setAuthError(formatFirebaseAuthError(err, 'signin', lang));
      }
      throw err;
    } finally {
      explicitAuthInProgressRef.current = false;
      setLoading(false);
    }
  };

  const sendMagicSignInLink = async (rawEmail: string) => {
    setAuthError(null);
    const lang = getActiveLanguage();
    const cleanEmail = rawEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error(
        lang === 'bn' ? 'দয়া করে একটি সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.'
      );
    }

    const flags = publicAuthFlagsRef.current.updatedAt
      ? publicAuthFlagsRef.current
      : await getPublicAuthFlags();
    if (!flags.enableMagicLinkLogin) {
      throw new Error(
        lang === 'bn'
          ? 'অ্যাডমিন বর্তমানে Magic Link লগইন সুবিধাটি বন্ধ রেখেছেন। পাসওয়ার্ড বা Google ব্যবহার করুন।'
          : 'Passwordless Magic Link sign-in is currently disabled by the administrator.'
      );
    }

    try {
      let continueUrl = buildMagicLinkActionUrl();
      let createdRelayId: string | null = null;
      if (isNativeApkApp()) {
        const relayId = generateMagicLinkRelayId();
        try {
          await createMagicLinkRelay(relayId);
          createdRelayId = relayId;
          const u = new URL(continueUrl);
          u.searchParams.set('relayId', relayId);
          u.searchParams.set('apk', '1');
          continueUrl = u.toString();
        } catch (relayErr) {
          console.warn('Relay setup fallback (continuing direct magic link):', relayErr);
        }
      }

      await sendSignInLinkToEmail(auth, cleanEmail, {
        url: continueUrl,
        handleCodeInApp: true,
      });
      try {
        localStorage.setItem(MAGIC_LINK_EMAIL_KEY, cleanEmail);
      } catch {
        // ignore storage limits; cross-device prompt handles missing local email
      }
      if (createdRelayId) {
        savePendingRelayIdLocal(createdRelayId);
        setActiveMagicRelayId(createdRelayId);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      console.warn('Magic link send notice:', code || err);
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          lang === 'bn'
            ? 'Firebase Console-এ Authentication > Sign-in method > Email/Password-এর ভেতর "Email link (passwordless sign-in)" এখনও চালু করা হয়নি।'
            : 'Email link (passwordless sign-in) is not enabled in Firebase Console yet under Authentication > Sign-in method > Email/Password.'
        );
      }
      if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
        throw new Error(
          lang === 'bn'
            ? 'এই ডোমেইনটি Firebase Console > Authentication > Settings > Authorized domains-এ যুক্ত নেই।'
            : 'This domain is not listed under Firebase Console > Authentication > Settings > Authorized domains.'
        );
      }
      if (code === 'auth/too-many-requests') {
        throw new Error(
          lang === 'bn'
            ? 'অনেকবার অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
            : 'Too many requests. Please wait a few minutes before trying again.'
        );
      }
      if (code === 'auth/invalid-email') {
        throw new Error(
          lang === 'bn' ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.'
        );
      }
      throw new Error(
        lang === 'bn'
          ? 'ম্যাজিক লিংক পাঠানো যায়নি। ইন্টারনেট ও ইমেইল ঠিকানা পরীক্ষা করে আবার চেষ্টা করুন।'
          : 'Could not send Magic Sign-In Link right now. Please check your email and connection.'
      );
    }
  };

  const completeMagicSignInLink = async (overrideEmail?: string, overrideLinkUrl?: string) => {
    if (typeof window === 'undefined') return;
    const targetLink = (
      overrideLinkUrl ||
      pendingMagicLinkUrlRef.current ||
      window.location.href
    ).trim();
    if (!isSignInWithEmailLink(auth, targetLink)) return;

    const lang = getActiveLanguage();
    let storedEmail = '';
    try {
      storedEmail = localStorage.getItem(MAGIC_LINK_EMAIL_KEY) || '';
    } catch {
      storedEmail = '';
    }
    const targetEmail = (overrideEmail || storedEmail).trim().toLowerCase();

    const flags = publicAuthFlagsRef.current.updatedAt
      ? publicAuthFlagsRef.current
      : await getPublicAuthFlags();
    if (!flags.enableMagicLinkLogin) {
      pendingMagicLinkUrlRef.current = null;
      cleanMagicLinkUrlParams();
      try {
        localStorage.removeItem(MAGIC_LINK_EMAIL_KEY);
      } catch {
        // ignore
      }
      setPendingMagicLinkPrompt(false);
      setAuthError(
        lang === 'bn'
          ? 'অ্যাডমিন বর্তমানে Magic Link লগইন বন্ধ রেখেছেন। অনুগ্রহ করে পাসওয়ার্ড বা Google দিয়ে লগইন করুন।'
          : 'Magic Link login is currently disabled by the administrator. Please sign in with password or Google.'
      );
      setLoading(false);
      return;
    }

    if (!targetEmail) {
      pendingMagicLinkUrlRef.current = targetLink;
      setPendingMagicLinkPrompt(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setAuthError(null);
    explicitAuthInProgressRef.current = true;
    try {
      const res = await signInWithEmailLink(auth, targetEmail, targetLink);
      pendingMagicLinkUrlRef.current = null;
      try {
        localStorage.removeItem(MAGIC_LINK_EMAIL_KEY);
      } catch {
        // ignore
      }
      setPendingMagicLinkPrompt(false);
      cleanMagicLinkUrlParams();

      if (res.user) {
        markPinSessionUnlocked(res.user.uid);
        setIsAppLocked(false);
        const profile = await syncUserProfileWithTimeout({
          uid: res.user.uid,
          displayName: res.user.displayName,
          email: targetEmail,
          photoURL: res.user.photoURL,
        });
        if (!verifyDeletionStatus(profile)) {
          if (!profile.isBanned && profile.phoneNumber) {
            await releasePhoneSlot(profile.userId, profile.phoneNumber).catch(() => {});
          }
          await finalizeExpiredAccountDeletion(profile).catch(() => {});
          await signOut(auth);
          setIsAppLocked(false);
          return;
        }
        const devSess = await registerOrSyncDeviceSession(profile);
        if (devSess?.status === 'logged_out') {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          setAuthError(
            lang === 'bn'
              ? 'অ্যাডমিন থেকে এই ডিভাইস ক্যাটাগরির অনুমতি বন্ধ (লিমিট ০) করা হয়েছে।'
              : 'Access from this device category has been restricted by an administrator.'
          );
          clearPinSessionUnlocked(profile.userId);
          await signOut(auth);
          setIsAppLocked(false);
          return;
        }
        if (devSess) {
          wasSessionActiveRef.current = devSess.status === 'active';
          setCurrentDeviceSession(devSess);
          setSessionSyncError(null);
        } else {
          wasSessionActiveRef.current = false;
          setCurrentDeviceSession(null);
          setSessionSyncError(
            lang === 'bn'
              ? 'ডিভাইস সেশন যাচাই সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not verify this device session. Please retry.'
          );
        }
        setUser(profile);
        if (devSess?.status === 'active') {
          setPresence(res.user.uid, true);
        }
        if (
          flags.allowQuickTapSavedAccounts !== false &&
          (consumeRememberDevicePending() || isDeviceAccountSaved(profile.userId))
        ) {
          saveDeviceAccount({
            userId: profile.userId,
            displayName: profile.displayName,
            photoURL: profile.photoURL || '',
            email: targetEmail,
            provider: 'magic_link',
          });
        }
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      console.warn('Magic link sign-in error:', code || err);
      if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
        cleanMagicLinkUrlParams();
        try {
          localStorage.removeItem(MAGIC_LINK_EMAIL_KEY);
        } catch {
          // ignore
        }
        setPendingMagicLinkPrompt(false);
        setAuthError(
          lang === 'bn'
            ? 'এই ম্যাজিক লিংকটির মেয়াদ শেষ বা ইতিমধ্যেই ব্যবহৃত হয়ে গেছে। নতুন ম্যাজিক লিংক পাঠিয়ে আবার চেষ্টা করুন।'
            : 'This Magic Link has expired or was already used. Please request a new Magic Link.'
        );
      } else if (code === 'auth/invalid-email') {
        setPendingMagicLinkPrompt(true);
        setAuthError(
          lang === 'bn'
            ? 'এই ইমেইলটি ম্যাজিক লিংকের ইমেইলের সাথে মেলেনি। যে ইমেইলে লিংক পাঠিয়েছিলেন সেটি দিন।'
            : 'The email entered does not match the Magic Link request. Enter the email that received the link.'
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
            ? 'ম্যাজিক লিংক দিয়ে লগইন সম্পন্ন করা যায়নি।'
            : 'Unable to complete Magic Link sign-in.'
        );
      }
    } finally {
      explicitAuthInProgressRef.current = false;
      setLoading(false);
    }
  };

  const dismissMagicLinkPrompt = () => {
    pendingMagicLinkUrlRef.current = null;
    setPendingMagicLinkPrompt(false);
    cleanMagicLinkUrlParams();
  };

  const cancelApkMagicLinkWait = async () => {
    const id = activeMagicRelayId || getPendingRelayIdLocal();
    setActiveMagicRelayId(null);
    clearPendingRelayIdLocal();
    if (id) {
      await deleteMagicLinkRelay(id);
    }
  };

  const approveBrowserMagicLinkRelay = async () => {
    if (!pendingBrowserApproval) return 'invalid' as const;
    return approveMagicLinkRelay(
      pendingBrowserApproval.relayId,
      pendingBrowserApproval.magicLinkUrl
    );
  };

  const dismissBrowserMagicLinkApproval = () => {
    setPendingBrowserApproval(null);
    cleanMagicLinkUrlParams();
  };

  // APK listener: auto-completes magic-link login the moment user taps Approve in browser
  useEffect(() => {
    if (!isNativeApkApp() || !activeMagicRelayId) return;
    let handled = false;
    const unsubscribe = subscribeToMagicLinkRelay(activeMagicRelayId, {
      onApproved: (approvedMagicLinkUrl) => {
        if (handled) return;
        handled = true;
        const relayIdToClean = activeMagicRelayId;
        setActiveMagicRelayId(null);
        clearPendingRelayIdLocal();
        void deleteMagicLinkRelay(relayIdToClean);
        void completeMagicSignInLink(undefined, approvedMagicLinkUrl);
      },
      onExpired: () => {
        if (handled) return;
        handled = true;
        const relayIdToClean = activeMagicRelayId;
        setActiveMagicRelayId(null);
        clearPendingRelayIdLocal();
        void deleteMagicLinkRelay(relayIdToClean);
      },
    });
    return () => unsubscribe();
  }, [activeMagicRelayId]);

  // Clear relay listener if user signs in via another method
  useEffect(() => {
    if (user && activeMagicRelayId) {
      const idToClean = activeMagicRelayId;
      setActiveMagicRelayId(null);
      clearPendingRelayIdLocal();
      void deleteMagicLinkRelay(idToClean);
    }
  }, [user, activeMagicRelayId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as { __pendingMagicLinkUrl?: string };
    if (!magicLinkCheckedRef.current) {
      const initialLink = win.__pendingMagicLinkUrl || window.location.href;
      if (win.__pendingMagicLinkUrl) {
        delete win.__pendingMagicLinkUrl;
      }
      if (isSignInWithEmailLink(auth, initialLink)) {
        magicLinkCheckedRef.current = true;
        const relayId = extractRelayIdFromUrl(initialLink);
        if (!isNativeApkApp() && relayId) {
          // Do NOT consume the one-time oobCode inside the browser; show Approve APK screen instead
          setPendingBrowserApproval({ relayId, magicLinkUrl: initialLink });
        } else {
          void completeMagicSignInLink(undefined, initialLink);
        }
      }
    }

    const handleNativeMagicLink = (e: CustomEvent<{ url?: string }>) => {
      const incomingUrl = e.detail?.url;
      if (incomingUrl && isSignInWithEmailLink(auth, incomingUrl)) {
        magicLinkCheckedRef.current = true;
        if (isNativeApkApp()) {
          const relayId = activeMagicRelayId || getPendingRelayIdLocal();
          if (relayId) {
            setActiveMagicRelayId(null);
            clearPendingRelayIdLocal();
            void deleteMagicLinkRelay(relayId);
          }
        }
        void completeMagicSignInLink(undefined, incomingUrl);
      }
    };
    window.addEventListener('anomah_magic_link', handleNativeMagicLink as EventListener);
    return () => {
      window.removeEventListener('anomah_magic_link', handleNativeMagicLink as EventListener);
    };
  }, []);

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) {
      throw new Error('No active signed-in session.');
    }
    await auth.currentUser.reload().catch(() => {});
    setFirebaseUser(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      return;
    }
    await sendEmailVerification(auth.currentUser);
  };

  const unlockAppWithPin = async (pin: string) => {
    if (!user) return { success: false, error: 'No active session.' };
    const result = await verifyAppLockPin(user.userId, pin);
    if (result.success) {
      markPinSessionUnlocked(user.userId);
      setIsAppLocked(false);
    }
    return result;
  };

  const setAppLockPin = async (pin: string) => {
    if (!user) throw new Error('Not signed in.');
    await saveAppLockPin(user.userId, pin);
    markPinSessionUnlocked(user.userId);
    setUser((prev) => (prev ? { ...prev, hasAppLockPin: true } : prev));
  };

  const clearAppLockPin = async () => {
    if (!user) throw new Error('Not signed in.');
    await removeAppLockPin(user.userId);
    markPinSessionUnlocked(user.userId);
    setIsAppLocked(false);
    setUser((prev) => (prev ? { ...prev, hasAppLockPin: false } : prev));
  };

  const lockAppNow = () => {
    if (!user?.hasAppLockPin) return;
    clearPinSessionUnlocked(user.userId);
    setIsAppLocked(true);
  };

  const sendPasswordReset = async (email: string) => {
    setAuthError(null);
    const lang = getActiveLanguage();
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      console.warn('Password reset error:', code || 'unknown');
      throw new Error(formatFirebaseAuthError(err, 'reset', lang));
    }
  };

  const changePassword = async (currentPass: string, newPass: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('You must be signed in with an email account to update your password.');
    }
    const hasPasswordProvider = currentUser.providerData.some((p) => p.providerId === 'password');
    if (!hasPasswordProvider) {
      throw new Error(
        'This account uses Google Sign-In and does not have a password yet. Use "Send Set-Password Email" to create one.'
      );
    }
    if (!currentPass) {
      throw new Error('Please enter your current password.');
    }
    if (!newPass || newPass.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }

    try {
      // Strictly verify the old/current password directly against Firebase Auth servers first
      const credential = EmailAuthProvider.credential(currentUser.email, currentPass);
      await reauthenticateWithCredential(currentUser, credential);

      if (currentPass === newPass) {
        throw new Error('SAME_PASSWORD_NOT_ALLOWED');
      }

      await updatePassword(currentUser, newPass);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const rawMsg = err instanceof Error ? err.message : '';
      console.warn('Change password notice:', code || (rawMsg === 'SAME_PASSWORD_NOT_ALLOWED' ? 'same-password' : 'validation'));

      if (rawMsg === 'SAME_PASSWORD_NOT_ALLOWED') {
        throw new Error('New password must be different from your current password.');
      }
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        throw new Error('Current password is incorrect. Please verify and try again.');
      }
      if (code === 'auth/too-many-requests') {
        throw new Error('Too many failed password attempts. Please wait a few minutes and try again.');
      }
      if (code === 'auth/weak-password') {
        throw new Error('New password should be at least 6 characters long.');
      }
      if (code === 'auth/requires-recent-login') {
        throw new Error('Session verification expired. Please re-enter your current password or sign in again.');
      }
      if (code === 'auth/network-request-failed') {
        throw new Error('Network error. Please check your internet connection and try again.');
      }
      throw new Error('Unable to update password right now. Please check your inputs and try again.');
    }
  };

  const signOutUser = async () => {
    signingOutRef.current = true;
    wasSessionActiveRef.current = false;
    try {
      if (user) {
        clearPinSessionUnlocked(user.userId);
        clearCachedUserProfile(user.userId);
        // Never let slow/offline Firestore cleanup block signing out and switching accounts
        await Promise.race([
          Promise.allSettled([
            setPresence(user.userId, false),
            markDeviceSessionLoggedOut(user.userId, currentDeviceId),
          ]),
          new Promise<void>((resolve) => setTimeout(resolve, 2500)),
        ]);
      } else if (firebaseUser?.uid) {
        clearCachedUserProfile(firebaseUser.uid);
      }
    } finally {
      await signOut(auth).catch(() => {});
      setUser(null);
      setFirebaseUser(null);
      setUserSessions([]);
      setCurrentDeviceSession(null);
      setAuthError(null);
      setSessionSyncError(null);
      setDeletionNotice(null);
      setIsAppLocked(false);
      signingOutRef.current = false;
    }
  };

  const requestAccountDeletion = async () => {
    if (!user) return;
    if (user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      console.warn('Super Admin root account deletion prevented.');
      return;
    }
    const liveFeatures = await fetchLivePlatformControls();
    if (!liveFeatures.allowSelfAccountDeletion) {
      throw new Error(
        getActiveLanguage() === 'bn'
          ? 'অ্যাডমিন বর্তমানে নিজে অ্যাকাউন্ট ডিলিট করার অপশন বন্ধ রেখেছেন।'
          : 'Self account deletion is currently disabled by administrator.'
      );
    }
    await scheduleAccountDeletion(user.userId, liveFeatures.accountDeleteGraceDays);
    await signOutUser();
  };

  const recoverAccount = async () => {
    if (!user) return;
    await restoreAccount(user.userId);
    const updated = {
      ...user,
      status: 'active' as const,
      deleteRequestedAt: undefined,
      deleteScheduledAt: undefined,
      deleteScheduledAtMs: undefined,
    };
    setUser(updated);
    setDeletionNotice(null);
  };

  const savePhoneNumber = async (phoneNumber: string, username?: string, discoverableByPhone = false) => {
    if (!user) return;
    const lang = getActiveLanguage();
    const validation = validateMobileNumber(phoneNumber, lang);
    if (!validation.valid) {
      throw new Error(
        validation.error ||
          (lang === 'bn' ? 'দয়া করে সঠিক মোবাইল নম্বর দিন।' : 'Please enter a valid mobile number.')
      );
    }
    const cleanPhone = validation.normalized;

    const cleanUsername = username?.trim().toLowerCase().replace(/^@/, '');
    if (cleanUsername) {
      if (cleanUsername.length < 3) {
        throw new Error('Username must be at least 3 characters.');
      }
      if (cleanUsername !== user.username) {
        const isAvail = await isUsernameAvailable(cleanUsername, user.userId);
        if (!isAvail) {
          throw new Error('This username is already taken. Please choose another username.');
        }
      }
    }

    const oldKey = getCanonicalPhoneKey(user.phoneNumber);
    const isCanonicalChange = Boolean(oldKey && oldKey !== validation.canonicalKey);
    const shouldReleaseOld = Boolean(user.phoneNumber && isCanonicalChange);

    const liveFeatures = await fetchLivePlatformControls();

    try {
      await claimPhoneSlot(user.userId, cleanPhone, lang, liveFeatures.maxAccountsPerPhone);
    } catch (err) {
      const formatted = formatPhoneLimitError(err, lang);
      throw new Error(formatted || (err instanceof Error ? err.message : 'Unable to save mobile number.'));
    }

    const nowIso = new Date().toISOString();
    const docUpdates: Record<string, unknown> = {
      phoneNumber: cleanPhone,
      discoverableByPhone,
    };
    if (!user.initialPhoneNumber) {
      docUpdates.initialPhoneNumber = cleanPhone;
      docUpdates.initialPhoneSetAt = nowIso;
    }
    if (cleanUsername && cleanUsername !== user.username) {
      docUpdates.username = cleanUsername;
    }

    try {
      await updateDoc(doc(db, 'users', user.userId), docUpdates);
    } catch (err) {
      if (shouldReleaseOld || !user.phoneNumber) {
        await releasePhoneSlot(user.userId, cleanPhone).catch(() => {});
      }
      throw err;
    }

    if (shouldReleaseOld) {
      await releasePhoneSlot(user.userId, user.phoneNumber);
    }

    const phoneLookupHash = discoverableByPhone ? await hashPhoneForDirectory(cleanPhone) : null;
    await syncDirectoryEntry(user.userId, {
      userId: user.userId,
      displayName: user.displayName || 'User',
      photoURL: sanitizeAvatarUrl(user.photoURL, user.displayName, user.userId),
      about: user.about || 'Available | Using Anomah Chat',
      status: user.status || 'active',
      ...(cleanUsername && cleanUsername !== user.username ? { username: cleanUsername } : {}),
      phoneLookupHash,
    });

    setUser((prev) =>
      prev
        ? {
            ...prev,
            phoneNumber: cleanPhone,
            ...(!prev.initialPhoneNumber ? { initialPhoneNumber: cleanPhone, initialPhoneSetAt: nowIso } : {}),
            discoverableByPhone,
            ...(cleanUsername ? { username: cleanUsername } : {}),
          }
        : prev
    );
  };

  const updateProfile = async (
    displayName: string,
    about: string,
    photoURL: string,
    username?: string,
    phoneNumber?: string,
    discoverableByPhone?: boolean
  ) => {
    if (!user) return;
    const lang = getActiveLanguage();
    const userRef = doc(db, 'users', user.userId);
    const nowIso = new Date().toISOString();

    const resolvedUsername =
      username !== undefined
        ? username.trim()
          ? username.trim().toLowerCase().replace(/^@/, '')
          : deleteField()
        : user.username || undefined;

    if (typeof resolvedUsername === 'string' && resolvedUsername !== user.username) {
      if (resolvedUsername.length < 3) {
        throw new Error('Username must be at least 3 characters.');
      }
      const isAvail = await isUsernameAvailable(resolvedUsername, user.userId);
      if (!isAvail) {
        throw new Error('This username is already taken. Please choose another username.');
      }
    }

    const liveFeatures = await fetchLivePlatformControls();

    let resolvedPhone: string | undefined = user.phoneNumber;
    let isCanonicalPhoneChange = false;
    let claimedNewSlotPhone: string | null = null;
    const previousPhone = user.phoneNumber;
    if (phoneNumber !== undefined && phoneNumber.trim()) {
      const validation = validateMobileNumber(phoneNumber, lang);
      if (!validation.valid) {
        throw new Error(
          validation.error ||
            (lang === 'bn' ? 'দয়া করে সঠিক মোবাইল নম্বর দিন।' : 'Please enter a valid mobile number.')
        );
      }
      const oldKey = getCanonicalPhoneKey(user.phoneNumber);
      isCanonicalPhoneChange = Boolean(oldKey && oldKey !== validation.canonicalKey);
      resolvedPhone =
        oldKey && validation.canonicalKey === oldKey && user.phoneNumber
          ? user.phoneNumber
          : validation.normalized;

      if (isCanonicalPhoneChange) {
        if (user.isBanned || (user.warningNotice && !user.warningDismissed)) {
          throw new Error(
            lang === 'bn'
              ? 'অ্যাকাউন্টে সতর্কবার্তা বা নিষেধাজ্ঞা থাকা অবস্থায় মোবাইল নম্বর পরিবর্তন করা যাবে না।'
              : 'Mobile number cannot be changed while an active warning or suspension is unresolved.'
          );
        }

        const cooldownDays = liveFeatures.phoneChangeCooldownDays;
        const COOLDOWN_MS = cooldownDays * 24 * 60 * 60 * 1000;
        if (cooldownDays > 0 && user.lastPhoneChangedAt && !user.phoneChangeCooldownBypass) {
          const lastChangeMs = new Date(user.lastPhoneChangedAt).getTime();
          if (Number.isFinite(lastChangeMs) && Date.now() - lastChangeMs < COOLDOWN_MS) {
            const daysLeft = Math.max(
              1,
              Math.ceil((COOLDOWN_MS - (Date.now() - lastChangeMs)) / (24 * 60 * 60 * 1000))
            );
            throw new Error(
              lang === 'bn'
                ? `নিরাপত্তার স্বার্থে প্রতি ${cooldownDays} দিনে একবারের বেশি মোবাইল নম্বর বদলানো যাবে না (আরও ${daysLeft} দিন বাকি)। জরুরি হলে সাপোর্ট অ্যাডমিনের সাথে যোগাযোগ করুন।`
                : `For security, mobile number can only be changed once every ${cooldownDays} days (${daysLeft} days remaining). Contact support admin if urgent.`
            );
          }
        }
      }

      try {
        await claimPhoneSlot(user.userId, resolvedPhone, lang, liveFeatures.maxAccountsPerPhone);
        if (isCanonicalPhoneChange || !previousPhone) {
          claimedNewSlotPhone = resolvedPhone;
        }
      } catch (err) {
        const formatted = formatPhoneLimitError(err, lang);
        throw new Error(formatted || (err instanceof Error ? err.message : 'Unable to update mobile number.'));
      }
    }

    const resolvedDiscoverable =
      discoverableByPhone !== undefined ? discoverableByPhone : user.discoverableByPhone === true;

    const cleanDisplayName = displayName.trim().slice(0, 100);
    const cleanAbout = about.trim().slice(0, 200);
    const cleanPhoto = sanitizeAvatarUrl(photoURL, cleanDisplayName, user.userId);

    const docUpdates: Record<string, unknown> = {
      displayName: cleanDisplayName,
      about: cleanAbout,
      photoURL: cleanPhoto,
      discoverableByPhone: resolvedDiscoverable,
    };
    if (resolvedUsername !== undefined) {
      docUpdates.username = resolvedUsername;
    }

    let nextHistory: PhoneChangeHistoryEntry[] | undefined = user.phoneHistory;
    let nextInitialPhone = user.initialPhoneNumber;
    let nextInitialPhoneSetAt = user.initialPhoneSetAt;
    let nextLastChangedAt = user.lastPhoneChangedAt;

    if (resolvedPhone && resolvedPhone !== user.phoneNumber) {
      docUpdates.phoneNumber = resolvedPhone;
      if (!nextInitialPhone) {
        nextInitialPhone = user.phoneNumber || resolvedPhone;
        nextInitialPhoneSetAt = user.createdAt || nowIso;
        docUpdates.initialPhoneNumber = nextInitialPhone;
        docUpdates.initialPhoneSetAt = nextInitialPhoneSetAt;
      }
      if (isCanonicalPhoneChange) {
        const existingHistory = Array.isArray(user.phoneHistory) ? user.phoneHistory : [];
        const entry: PhoneChangeHistoryEntry = {
          phone: resolvedPhone,
          ...(user.phoneNumber ? { previousPhone: user.phoneNumber } : {}),
          changedAt: nowIso,
        };
        nextHistory = [...existingHistory, entry].slice(-20);
        nextLastChangedAt = nowIso;
        docUpdates.phoneHistory = nextHistory;
        docUpdates.lastPhoneChangedAt = nowIso;
        docUpdates.lastPhoneChangedAtMs = Date.now();
        if (user.phoneChangeCooldownBypass) {
          docUpdates.phoneChangeCooldownBypass = false;
        }
      }
    }

    try {
      await updateDoc(userRef, docUpdates);
    } catch (err) {
      if (claimedNewSlotPhone) {
        await releasePhoneSlot(user.userId, claimedNewSlotPhone).catch(() => {});
      }
      throw err;
    }

    if (isCanonicalPhoneChange && previousPhone) {
      await releasePhoneSlot(user.userId, previousPhone);
    }

    if (auth.currentUser) {
      updateFirebaseProfile(auth.currentUser, {
        displayName: cleanDisplayName,
        ...(cleanPhoto.startsWith('http') ? { photoURL: cleanPhoto } : {}),
      }).catch(() => {});
    }

    const phoneLookupHash =
      resolvedDiscoverable && resolvedPhone ? await hashPhoneForDirectory(resolvedPhone) : null;

    const dirUpdates: Record<string, unknown> = {
      userId: user.userId,
      displayName: cleanDisplayName,
      about: cleanAbout,
      photoURL: cleanPhoto,
      phoneLookupHash,
      status: user.status || 'active',
    };
    if (resolvedUsername !== undefined) {
      dirUpdates.username = resolvedUsername;
    }
    await syncDirectoryEntry(user.userId, dirUpdates);

    const merged: UserProfile = {
      ...user,
      displayName: cleanDisplayName,
      about: cleanAbout,
      photoURL: cleanPhoto,
      phoneNumber: resolvedPhone,
      initialPhoneNumber: nextInitialPhone,
      initialPhoneSetAt: nextInitialPhoneSetAt,
      phoneHistory: nextHistory,
      lastPhoneChangedAt: nextLastChangedAt,
      ...(isCanonicalPhoneChange ? { phoneChangeCooldownBypass: false } : {}),
      discoverableByPhone: resolvedDiscoverable,
      username: typeof resolvedUsername === 'string' ? resolvedUsername : undefined,
    };
    setUser(merged);
    if (
      liveFeatures.allowQuickTapSavedAccounts &&
      isDeviceAccountSaved(user.userId) &&
      user.email
    ) {
      const isGoogleUser = auth.currentUser?.providerData.some((p) => p.providerId === 'google.com');
      const isMagicLinkUser =
        auth.currentUser?.providerData.some((p) => p.providerId === 'emailLink') &&
        !auth.currentUser?.providerData.some((p) => p.providerId === 'password');
      saveDeviceAccount({
        userId: user.userId,
        displayName: cleanDisplayName,
        photoURL: cleanPhoto,
        email: user.email,
        provider: isGoogleUser ? 'google' : isMagicLinkUser ? 'magic_link' : 'password',
      });
    }
  };

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );

  const pendingApprovalSessions =
    currentDeviceSession?.status === 'active'
      ? userSessions.filter(
          (s) => s.status === 'pending_approval' && s.deviceId !== currentDeviceId
        )
      : [];

  const adminAlertSessions =
    isVerifiedSuperAdmin && currentDeviceSession?.status === 'active'
      ? userSessions.filter(
          (s) =>
            s.adminAlertPending === true &&
            s.deviceId !== currentDeviceId &&
            s.status === 'active'
        )
      : [];

  const deviceLimitsSummary = resolveEffectiveDeviceLimits(user, globalSecuritySettings, {
    isVerifiedAdmin: isVerifiedSuperAdmin,
    adminSettings: adminSecuritySettings,
  });

  const verifyOwnerIdentity = async (
    verification?: OwnerVerificationInput
  ): Promise<void> => {
    if (!user || !auth.currentUser) {
      throw new Error('No active signed-in session.');
    }
    const lang = getActiveLanguage();
    const isPasswordAcct = auth.currentUser.providerData.some((p) => p.providerId === 'password');

    if (isPasswordAcct) {
      if (!user.email) {
        throw new Error(lang === 'bn' ? 'অ্যাকাউন্টের ইমেইল পাওয়া যায়নি।' : 'Account email missing.');
      }
      if (!verification?.password || !verification.password.trim()) {
        throw new Error(
          lang === 'bn'
            ? 'মালিকানা যাচাই করতে আপনার অ্যাকাউন্টের পাসওয়ার্ড দিন।'
            : 'Please enter your account password to verify ownership.'
        );
      }
      try {
        const cred = EmailAuthProvider.credential(user.email, verification.password);
        await reauthenticateWithCredential(auth.currentUser, cred);
        return;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error(
            lang === 'bn'
              ? 'পাসওয়ার্ড ভুল হয়েছে। ভুলে গেলে নিচের ইমেইল রিসেট বাটন ব্যবহার করুন।'
              : 'Incorrect password. Use the Email Reset option if you forgot it.'
          );
        }
        throw new Error(
          lang === 'bn'
            ? 'পাসওয়ার্ড যাচাই করা যায়নি। পুনরায় চেষ্টা করুন।'
            : 'Could not verify password. Please try again.'
        );
      }
    }

    if (verification?.verifyGoogle) {
      try {
        await reauthenticateWithPopup(auth.currentUser, googleProvider);
        return;
      } catch {
        throw new Error(
          lang === 'bn'
            ? 'Google যাচাই সম্পন্ন হয়নি। দয়া করে আবার চেষ্টা করুন।'
            : 'Google verification was cancelled or failed. Please try again.'
        );
      }
    }

    if (verification?.allowPopupFallback) {
      if (user.hasAppLockPin) {
        if (!verification.appLockPin || verification.appLockPin.trim().length < 4) {
          throw new Error(
            lang === 'bn'
              ? 'পপআপ না খুললে আপনার ৪-৬ ডিজিটের অ্যাপ-লক পিন দিয়ে যাচাই করুন।'
              : 'Enter your 4-6 digit App-Lock PIN to verify ownership.'
          );
        }
        const pinResult = await verifyAppLockPin(user.userId, verification.appLockPin.trim());
        if (!pinResult.success) {
          throw new Error(
            pinResult.error ||
              (lang === 'bn' ? 'অ্যাপ-লক পিন সঠিক নয়।' : 'Incorrect App-Lock PIN.')
          );
        }
        return;
      }

      const expectedEmail = (user.email || auth.currentUser.email || '').trim().toLowerCase();
      const providedEmail = (verification.confirmedEmail || '').trim().toLowerCase();
      if (!expectedEmail || providedEmail !== expectedEmail) {
        throw new Error(
          lang === 'bn'
            ? 'যাচাই করতে আপনার অ্যাকাউন্টের সঠিক ইমেইল ঠিকানা লিখে নিশ্চিত করুন।'
            : 'Please type your registered account email address to confirm ownership.'
        );
      }
      return;
    }

    throw new Error(
      lang === 'bn'
        ? 'এই কাজের জন্য মালিকানা যাচাইকরণ আবশ্যক।'
        : 'Owner identity verification is required for this action.'
    );
  };

  const approvePendingDevice = async (targetDeviceId: string) => {
    if (!user) return;
    await approveDeviceSession(user.userId, targetDeviceId, currentDeviceId, user);
  };

  const rejectPendingDevice = async (
    targetDeviceId: string,
    verification?: OwnerVerificationInput
  ) => {
    if (!user || !auth.currentUser) return;
    await verifyOwnerIdentity(verification);
    await rejectDeviceSession(
      user.userId,
      targetDeviceId,
      currentDeviceId,
      'Rejected by trusted owner device'
    );
  };

  const acknowledgeAdminAlert = async (targetDeviceId: string, trustDevice: boolean) => {
    if (!user) return;
    await acknowledgeAdminLoginSession(user.userId, targetDeviceId, trustDevice);
  };

  const blockDeviceWithVerification = async (
    targetDeviceId: string,
    verification?: OwnerVerificationInput
  ) => {
    if (!user || !auth.currentUser || targetDeviceId === currentDeviceId) return;
    await verifyOwnerIdentity(verification);
    await rejectDeviceSession(
      user.userId,
      targetDeviceId,
      currentDeviceId,
      'Blocked by account owner from device controls'
    );
  };

  const trustOrUntrustDevice = async (targetDeviceId: string, trusted: boolean) => {
    if (!user) return;
    await toggleDeviceTrust(user.userId, targetDeviceId, trusted);
  };

  const logoutAllOtherDevices = async (): Promise<number> => {
    if (!user) return 0;
    return logoutAllOtherDeviceSessions(user.userId, currentDeviceId);
  };

  const removeDeviceHistoryItem = async (targetDeviceId: string) => {
    if (!user) return;
    await removeSessionHistoryRecord(user.userId, targetDeviceId, currentDeviceId);
  };

  const retryCurrentDeviceApproval = async () => {
    if (!user) return;
    await retryRejectedDeviceSession(user.userId, currentDeviceId);
  };

  const selfApproveCurrentDeviceWithPin = async (
    pin: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: 'Not signed in.' };
    const lang = getActiveLanguage();
    const liveFeatures = await fetchLivePlatformControls();
    if (!liveFeatures.allowPinDeviceApproval) {
      return {
        success: false,
        error:
          lang === 'bn'
            ? 'অ্যাডমিন পিনের মাধ্যমে ডিভাইস অনুমোদন বন্ধ রেখেছেন।'
            : 'Device approval via App-Lock PIN is disabled by administrator.',
      };
    }
    const result = await verifyAppLockPin(user.userId, pin);
    if (!result.success) return result;
    await approveDeviceSession(
      user.userId,
      currentDeviceId,
      `${currentDeviceId}_pin_verified`,
      user,
      'app_lock_pin'
    );
    markPinSessionUnlocked(user.userId);
    wasSessionActiveRef.current = true;
    return { success: true };
  };

  const forceLogoutOtherDevice = async (targetDeviceId: string) => {
    if (!user || targetDeviceId === currentDeviceId) return;
    await remoteLogoutDeviceSession(user.userId, targetDeviceId);
  };

  const updateOptionalDevice2FA = async (enabled: boolean) => {
    if (!user) return;
    await updateUserRequireDeviceApproval(user.userId, enabled);
    setUser((prev) => (prev ? { ...prev, requireDeviceApproval: enabled } : prev));
  };

  const refreshPendingDeviceQr = async (): Promise<{
    challenge: string;
    expiresAtMs: number;
  } | null> => {
    if (!user) return null;
    return issuePendingDeviceQrChallenge(user.userId, currentDeviceId);
  };

  const approveDeviceByQr = async (
    payload: DeviceApprovalQrPayload
  ): Promise<DeviceSession> => {
    if (!user) {
      throw new Error('Not signed in.');
    }
    return approveDeviceViaQrPayload(user, currentDeviceId, payload, getActiveLanguage());
  };

  const retryDeviceSessionVerification = async () => {
    if (!user) return;
    setRetryingSession(true);
    setSessionSyncError(null);
    const lang = getActiveLanguage();
    try {
      const devSess = await registerOrSyncDeviceSession(user);
      if (devSess?.status === 'logged_out') {
        wasSessionActiveRef.current = false;
        setCurrentDeviceSession(null);
        setAuthError(
          lang === 'bn'
            ? 'অ্যাডমিন থেকে এই ডিভাইস ক্যাটাগরির অনুমতি বন্ধ (লিমিট ০) করা হয়েছে।'
            : 'Access from this device category has been restricted by an administrator.'
        );
        clearPinSessionUnlocked(user.userId);
        await signOut(auth);
        setIsAppLocked(false);
        return;
      }
      if (devSess) {
        wasSessionActiveRef.current = devSess.status === 'active';
        setCurrentDeviceSession(devSess);
        setSessionSyncError(null);
        if (devSess.status === 'active') {
          setPresence(user.userId, true);
        }
      } else {
        setSessionSyncError(
          lang === 'bn'
            ? 'এখনো ডিভাইস সেশন যাচাই করা যায়নি। নেটওয়ার্ক সংযোগ দেখে আবার চেষ্টা করুন।'
            : 'Still unable to verify device session. Please check your internet and retry.'
        );
      }
    } catch {
      setSessionSyncError(
        lang === 'bn'
          ? 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : 'Connection to server failed. Please try again in a moment.'
      );
    } finally {
      setRetryingSession(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        initializing,
        loading,
        authError,
        sessionSyncError,
        retryingSession,
        retryDeviceSessionVerification,
        theme,
        setTheme,
        deletionNotice,
        isAppLocked,
        unlockAppWithPin,
        setAppLockPin,
        clearAppLockPin,
        lockAppNow,
        resendVerificationEmail,
        recoverAccount,
        requestAccountDeletion,
        signInWithGoogle,
        signUpWithEmail,
        signInWithEmail,
        sendMagicSignInLink,
        completeMagicSignInLink,
        dismissMagicLinkPrompt,
        pendingMagicLinkPrompt,
        apkMagicLinkWaiting: Boolean(activeMagicRelayId),
        cancelApkMagicLinkWait,
        pendingBrowserApproval,
        approveBrowserMagicLinkRelay,
        dismissBrowserMagicLinkApproval,
        publicAuthFlags,
        globalSecuritySettings,
        sendPasswordReset,
        changePassword,
        signOutUser,
        savePhoneNumber,
        updateProfile,
        clearAuthError: () => setAuthError(null),
        currentDeviceId,
        currentDeviceSession,
        userSessions,
        pendingApprovalSessions,
        adminAlertSessions,
        isVerifiedSuperAdmin,
        deviceLimitsSummary,
        hasPasswordProvider,
        approvePendingDevice,
        rejectPendingDevice,
        acknowledgeAdminAlert,
        blockDeviceWithVerification,
        trustOrUntrustDevice,
        logoutAllOtherDevices,
        removeDeviceHistoryItem,
        retryCurrentDeviceApproval,
        selfApproveCurrentDeviceWithPin,
        forceLogoutOtherDevice,
        updateOptionalDevice2FA,
        refreshPendingDeviceQr,
        approveDeviceByQr,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
