import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import { SUPER_ADMIN_EMAIL, logAdminAction } from './adminService';
import type {
  AboutConfig,
  CustomChatTheme,
  CustomMailTemplate,
  PlatformFeatureConfig,
  ThemeMode,
  UserProfile,
} from '../types/chat';

export const DEFAULT_RESERVED_MAIL_HANDLES = [
  'admin',
  'administrator',
  'support',
  'anomah',
  'anomahchat',
  'help',
  'helpdesk',
  'system',
  'noreply',
  'no-reply',
  'official',
  'security',
  'root',
  'staff',
  'mod',
  'moderator',
];

export const DEFAULT_PLATFORM_FEATURE_CONFIG: PlatformFeatureConfig = {
  // 1. Core Modules & Navigation
  enableMailSystem: true,
  enableQrScanner: true,
  enableProfileShare: true,
  enableFriendsSystem: true,
  enableSupportDesk: true,
  enableAboutPage: true,
  enableManualUpdateCheck: true,
  enablePwaInstallPrompt: true,
  showGlobalAnnouncements: true,

  // 2. Anomah Mail (@anomah.me)
  allowUserToUserMail: true,
  allowMailAliases: true,
  maxMailAliasesPerUser: 3,
  allowPrimaryMailChange: false,
  allowMailAttachments: true,
  maxMailAttachmentSizeMb: 2,
  dailyMailSendLimit: 50,
  maxMailBodyLength: 5000,
  allowMailFromNonFriends: true,
  mailTrashAutoPurgeDays: 30,
  reservedMailHandles: DEFAULT_RESERVED_MAIL_HANDLES,

  // 3. Chat & Messaging
  allowImageSharing: true,
  allowVoiceNotes: true,
  maxVoiceNoteSeconds: 120,
  allowMessageEdit: true,
  messageEditWindowMinutes: 0,
  allowMessageDelete: true,
  allowDeleteConversation: true,
  allowMessageReplies: true,
  allowEmojiReactions: true,
  allowCopyMessageText: true,
  allowMessageSeenInfo: true,
  allowInAppSounds: true,
  allowChatFilterTabs: true,
  maxMessageLength: 4000,

  // 4. Audio & Video Calls
  enableAudioCalls: true,
  enableVideoCalls: true,
  maxCallDurationMinutes: 0,

  // 5. Groups & Discovery
  allowGroupCreation: true,
  allowPublicGroups: true,
  allowGroupJoinRequests: true,
  allowGroupInfoEditing: true,
  allowGroupAdminManagement: true,
  maxGroupMembers: 100,
  maxGroupsPerUser: 20,
  allowPhoneDiscovery: true,
  allowUsernameSearch: true,
  requireFriendshipToChat: false,
  allowUserBlocking: true,
  maxFriendRequestsPerDay: 30,

  // 6. Auth, Accounts & Profile
  allowNewSignups: true,
  enableGoogleSignIn: true,
  enableEmailPasswordSignIn: true,
  allowQuickTapSavedAccounts: true,
  maxAccountsPerPhone: 3,
  phoneChangeCooldownDays: 30,
  accountDeleteGraceDays: 15,
  allowProfileNameEdit: true,
  allowAvatarUpload: true,
  allowUsernameChange: true,
  allowAboutBioEdit: true,
  allowSelfAccountDeletion: true,
  allowUserReports: true,
  dailyReportLimit: 10,
  forceAppLockPin: false,
  allowPinDeviceApproval: true,

  // 7. Appearance & Maintenance
  allowThemeSwitching: true,
  defaultTheme: 'deep-slate',
  allowLanguageSwitching: true,
  maintenanceMode: false,
  maintenanceMessageEn:
    'Anomah Chat is currently undergoing scheduled maintenance. Please check back shortly.',
  maintenanceMessageBn:
    'Anomah Chat-এ বর্তমানে রক্ষণাবেক্ষণ কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
  forceMinimumVersionCode: 0,

  updatedAt: '',
  updatedBy: SUPER_ADMIN_EMAIL,
};

export const DEFAULT_ABOUT_CONFIG: AboutConfig = {
  appName: 'Anomah Chat',
  taglineEn: 'Private Cloud Messenger & Internal Mail',
  taglineBn: 'নিরাপদ ক্লাউড মেসেঞ্জার ও অভ্যন্তরীণ মেইল সিস্টেম',
  descriptionEn:
    'Anomah Chat is a fast, modern messenger and @anomah.me internal mail platform engineered with multi-device 2FA approval, QR friend discovery, and real-time cloud security.',
  descriptionBn:
    'Anomah Chat একটি দ্রুত, আধুনিক মেসেঞ্জার এবং @anomah.me অভ্যন্তরীণ মেইল প্ল্যাটফর্ম—যেখানে রয়েছে মাল্টি-ডিভাইস ২এফএ অনুমোদন, QR কানেকশন এবং রিয়েল-টাইম ক্লাউড সুরক্ষা।',
  developerName: 'Mahi Muhtasim',
  developerCredit: 'Built & Owned by Mahi Muhtasim',
  contactEmail: 'support@anomah.me',
  officialWebsite: '',
  privacySummaryEn:
    'Your personal sign-in email and phone identity remain protected from public directories. Internal @anomah.me mail addresses and aliases operate independently for enhanced privacy.',
  privacySummaryBn:
    'আপনার ব্যক্তিগত লগইন ইমেইল ও ফোন নম্বর সর্বসাধারণের ডিরেক্টরি থেকে সুরক্ষিত থাকে। বাড়তি গোপনীয়তার জন্য @anomah.me মেইল ও অ্যালিয়াস সম্পূর্ণ আলাদাভাবে কাজ করে।',
  highlightsEn: [
    'Real-time cloud messaging, voice notes, audio & video calls',
    'Isolated @anomah.me mail with privacy alias addresses',
    'Trusted device session management & Quick App-Lock PIN',
  ],
  highlightsBn: [
    'রিয়েল-টাইম চ্যাট, ভয়েস নোট এবং অডিও-ভিডিও কল সুবিধা',
    'গোপনীয়তা-সুরক্ষিত @anomah.me মেইল ও অ্যালিয়াস এড্রেস সিস্টেম',
    'নিরাপদ ডিভাইস অনুমোদন ও কুইক অ্যাপ-লক পিন সুরক্ষা',
  ],
  updatedAt: '',
  updatedBy: SUPER_ADMIN_EMAIL,
};

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeSafeMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 250000) return '';
  if (/^https:\/\//i.test(trimmed)) return trimmed.slice(0, 1000);
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function sanitizeSafeHttpUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 500) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function clampBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function isValidThemeMode(val: unknown): val is ThemeMode {
  return val === 'deep-slate' || val === 'minimal-light' || val === 'telegram-blue';
}

export function normalizePlatformFeatureConfig(
  raw: Partial<PlatformFeatureConfig> | undefined | null
): PlatformFeatureConfig {
  const d = DEFAULT_PLATFORM_FEATURE_CONFIG;
  if (!raw) return d;

  const reserved = Array.isArray(raw.reservedMailHandles)
    ? Array.from(
        new Set(
          raw.reservedMailHandles
            .map((s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, ''))
            .filter((s) => s.length >= 2 && s.length <= 40)
        )
      ).slice(0, 80)
    : d.reservedMailHandles;

  return {
    enableMailSystem: clampBool(raw.enableMailSystem, d.enableMailSystem),
    enableQrScanner: clampBool(raw.enableQrScanner, d.enableQrScanner),
    enableProfileShare: clampBool(raw.enableProfileShare, d.enableProfileShare),
    enableFriendsSystem: clampBool(raw.enableFriendsSystem, d.enableFriendsSystem),
    enableSupportDesk: clampBool(raw.enableSupportDesk, d.enableSupportDesk),
    enableAboutPage: clampBool(raw.enableAboutPage, d.enableAboutPage),
    enableManualUpdateCheck: clampBool(raw.enableManualUpdateCheck, d.enableManualUpdateCheck),
    enablePwaInstallPrompt: clampBool(raw.enablePwaInstallPrompt, d.enablePwaInstallPrompt),
    showGlobalAnnouncements: clampBool(raw.showGlobalAnnouncements, d.showGlobalAnnouncements),

    allowUserToUserMail: clampBool(raw.allowUserToUserMail, d.allowUserToUserMail),
    allowMailAliases: clampBool(raw.allowMailAliases, d.allowMailAliases),
    maxMailAliasesPerUser: clampInt(raw.maxMailAliasesPerUser, 0, 10, d.maxMailAliasesPerUser),
    allowPrimaryMailChange: clampBool(raw.allowPrimaryMailChange, d.allowPrimaryMailChange),
    allowMailAttachments: clampBool(raw.allowMailAttachments, d.allowMailAttachments),
    maxMailAttachmentSizeMb: clampInt(raw.maxMailAttachmentSizeMb, 1, 10, d.maxMailAttachmentSizeMb),
    dailyMailSendLimit: clampInt(raw.dailyMailSendLimit, 0, 500, d.dailyMailSendLimit),
    maxMailBodyLength: clampInt(raw.maxMailBodyLength, 500, 20000, d.maxMailBodyLength),
    allowMailFromNonFriends: clampBool(raw.allowMailFromNonFriends, d.allowMailFromNonFriends),
    mailTrashAutoPurgeDays: clampInt(raw.mailTrashAutoPurgeDays, 1, 90, d.mailTrashAutoPurgeDays),
    reservedMailHandles: reserved.length > 0 ? reserved : d.reservedMailHandles,

    allowImageSharing: clampBool(raw.allowImageSharing, d.allowImageSharing),
    allowVoiceNotes: clampBool(raw.allowVoiceNotes, d.allowVoiceNotes),
    maxVoiceNoteSeconds: clampInt(raw.maxVoiceNoteSeconds, 15, 600, d.maxVoiceNoteSeconds),
    allowMessageEdit: clampBool(raw.allowMessageEdit, d.allowMessageEdit),
    messageEditWindowMinutes: clampInt(raw.messageEditWindowMinutes, 0, 1440, d.messageEditWindowMinutes),
    allowMessageDelete: clampBool(raw.allowMessageDelete, d.allowMessageDelete),
    allowDeleteConversation: clampBool(raw.allowDeleteConversation, d.allowDeleteConversation),
    allowMessageReplies: clampBool(raw.allowMessageReplies, d.allowMessageReplies),
    allowEmojiReactions: clampBool(raw.allowEmojiReactions, d.allowEmojiReactions),
    allowCopyMessageText: clampBool(raw.allowCopyMessageText, d.allowCopyMessageText),
    allowMessageSeenInfo: clampBool(raw.allowMessageSeenInfo, d.allowMessageSeenInfo),
    allowInAppSounds: clampBool(raw.allowInAppSounds, d.allowInAppSounds),
    allowChatFilterTabs: clampBool(raw.allowChatFilterTabs, d.allowChatFilterTabs),
    maxMessageLength: clampInt(raw.maxMessageLength, 200, 10000, d.maxMessageLength),

    enableAudioCalls: clampBool(raw.enableAudioCalls, d.enableAudioCalls),
    enableVideoCalls: clampBool(raw.enableVideoCalls, d.enableVideoCalls),
    maxCallDurationMinutes: clampInt(raw.maxCallDurationMinutes, 0, 240, d.maxCallDurationMinutes),

    allowGroupCreation: clampBool(raw.allowGroupCreation, d.allowGroupCreation),
    allowPublicGroups: clampBool(raw.allowPublicGroups, d.allowPublicGroups),
    allowGroupJoinRequests: clampBool(raw.allowGroupJoinRequests, d.allowGroupJoinRequests),
    allowGroupInfoEditing: clampBool(raw.allowGroupInfoEditing, d.allowGroupInfoEditing),
    allowGroupAdminManagement: clampBool(raw.allowGroupAdminManagement, d.allowGroupAdminManagement),
    maxGroupMembers: clampInt(raw.maxGroupMembers, 5, 500, d.maxGroupMembers),
    maxGroupsPerUser: clampInt(raw.maxGroupsPerUser, 1, 100, d.maxGroupsPerUser),
    allowPhoneDiscovery: clampBool(raw.allowPhoneDiscovery, d.allowPhoneDiscovery),
    allowUsernameSearch: clampBool(raw.allowUsernameSearch, d.allowUsernameSearch),
    requireFriendshipToChat: clampBool(raw.requireFriendshipToChat, d.requireFriendshipToChat),
    allowUserBlocking: clampBool(raw.allowUserBlocking, d.allowUserBlocking),
    maxFriendRequestsPerDay: clampInt(raw.maxFriendRequestsPerDay, 1, 200, d.maxFriendRequestsPerDay),

    allowNewSignups: clampBool(raw.allowNewSignups, d.allowNewSignups),
    enableGoogleSignIn: clampBool(raw.enableGoogleSignIn, d.enableGoogleSignIn),
    enableEmailPasswordSignIn: clampBool(raw.enableEmailPasswordSignIn, d.enableEmailPasswordSignIn),
    allowQuickTapSavedAccounts: clampBool(raw.allowQuickTapSavedAccounts, d.allowQuickTapSavedAccounts),
    maxAccountsPerPhone: clampInt(raw.maxAccountsPerPhone, 1, 10, d.maxAccountsPerPhone),
    phoneChangeCooldownDays: clampInt(raw.phoneChangeCooldownDays, 0, 90, d.phoneChangeCooldownDays),
    accountDeleteGraceDays: clampInt(raw.accountDeleteGraceDays, 0, 30, d.accountDeleteGraceDays),
    allowProfileNameEdit: clampBool(raw.allowProfileNameEdit, d.allowProfileNameEdit),
    allowAvatarUpload: clampBool(raw.allowAvatarUpload, d.allowAvatarUpload),
    allowUsernameChange: clampBool(raw.allowUsernameChange, d.allowUsernameChange),
    allowAboutBioEdit: clampBool(raw.allowAboutBioEdit, d.allowAboutBioEdit),
    allowSelfAccountDeletion: clampBool(raw.allowSelfAccountDeletion, d.allowSelfAccountDeletion),
    allowUserReports: clampBool(raw.allowUserReports, d.allowUserReports),
    dailyReportLimit: clampInt(raw.dailyReportLimit, 1, 50, d.dailyReportLimit),
    forceAppLockPin: clampBool(raw.forceAppLockPin, d.forceAppLockPin),
    allowPinDeviceApproval: clampBool(raw.allowPinDeviceApproval, d.allowPinDeviceApproval),

    allowThemeSwitching: clampBool(raw.allowThemeSwitching, d.allowThemeSwitching),
    defaultTheme: isValidThemeMode(raw.defaultTheme) ? raw.defaultTheme : d.defaultTheme,
    allowLanguageSwitching: clampBool(raw.allowLanguageSwitching, d.allowLanguageSwitching),
    maintenanceMode: clampBool(raw.maintenanceMode, d.maintenanceMode),
    maintenanceMessageEn:
      typeof raw.maintenanceMessageEn === 'string' && raw.maintenanceMessageEn.trim()
        ? raw.maintenanceMessageEn.trim().slice(0, 500)
        : d.maintenanceMessageEn,
    maintenanceMessageBn:
      typeof raw.maintenanceMessageBn === 'string' && raw.maintenanceMessageBn.trim()
        ? raw.maintenanceMessageBn.trim().slice(0, 500)
        : d.maintenanceMessageBn,
    forceMinimumVersionCode: clampInt(raw.forceMinimumVersionCode, 0, 999999, d.forceMinimumVersionCode),

    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : SUPER_ADMIN_EMAIL,
  };
}

export function normalizeAboutConfig(raw: Partial<AboutConfig> | undefined | null): AboutConfig {
  const d = DEFAULT_ABOUT_CONFIG;
  if (!raw) return d;
  const cleanHighlights = (arr: unknown, fallback: string[]) =>
    Array.isArray(arr)
      ? arr
          .map((item) => String(item || '').trim().slice(0, 220))
          .filter(Boolean)
          .slice(0, 10)
      : fallback;

  return {
    appName:
      typeof raw.appName === 'string' && raw.appName.trim()
        ? raw.appName.trim().slice(0, 60)
        : d.appName,
    taglineEn:
      typeof raw.taglineEn === 'string' && raw.taglineEn.trim()
        ? raw.taglineEn.trim().slice(0, 140)
        : d.taglineEn,
    taglineBn:
      typeof raw.taglineBn === 'string' && raw.taglineBn.trim()
        ? raw.taglineBn.trim().slice(0, 140)
        : d.taglineBn,
    descriptionEn:
      typeof raw.descriptionEn === 'string' && raw.descriptionEn.trim()
        ? raw.descriptionEn.trim().slice(0, 1200)
        : d.descriptionEn,
    descriptionBn:
      typeof raw.descriptionBn === 'string' && raw.descriptionBn.trim()
        ? raw.descriptionBn.trim().slice(0, 1200)
        : d.descriptionBn,
    developerName:
      typeof raw.developerName === 'string' && raw.developerName.trim()
        ? raw.developerName.trim().slice(0, 100)
        : d.developerName,
    developerCredit:
      typeof raw.developerCredit === 'string' && raw.developerCredit.trim()
        ? raw.developerCredit.trim().slice(0, 140)
        : d.developerCredit,
    contactEmail:
      typeof raw.contactEmail === 'string' && raw.contactEmail.trim()
        ? raw.contactEmail.trim().slice(0, 150)
        : d.contactEmail,
    officialWebsite: sanitizeSafeHttpUrl(raw.officialWebsite),
    privacySummaryEn:
      typeof raw.privacySummaryEn === 'string' && raw.privacySummaryEn.trim()
        ? raw.privacySummaryEn.trim().slice(0, 1000)
        : d.privacySummaryEn,
    privacySummaryBn:
      typeof raw.privacySummaryBn === 'string' && raw.privacySummaryBn.trim()
        ? raw.privacySummaryBn.trim().slice(0, 1000)
        : d.privacySummaryBn,
    highlightsEn: cleanHighlights(raw.highlightsEn, d.highlightsEn),
    highlightsBn: cleanHighlights(raw.highlightsBn, d.highlightsBn),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : SUPER_ADMIN_EMAIL,
  };
}

export function resolveEffectiveFeatures(
  config: PlatformFeatureConfig,
  user: UserProfile | null | undefined
): PlatformFeatureConfig {
  if (!user) return config;
  const ov = user.featureOverrides;
  if (!ov) return config;

  const isAdminUser = user.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
  return {
    ...config,
    enableMailSystem: isAdminUser
      ? config.enableMailSystem
      : ov.mailDisabled
      ? false
      : config.enableMailSystem,
    enableAudioCalls: isAdminUser
      ? config.enableAudioCalls
      : ov.callsDisabled
      ? false
      : config.enableAudioCalls,
    enableVideoCalls: isAdminUser
      ? config.enableVideoCalls
      : ov.callsDisabled
      ? false
      : config.enableVideoCalls,
    maxMailAliasesPerUser:
      typeof ov.maxAliasesOverride === 'number' && ov.maxAliasesOverride >= 0
        ? Math.min(10, ov.maxAliasesOverride)
        : config.maxMailAliasesPerUser,
    maintenanceMode: isAdminUser ? false : config.maintenanceMode,
  };
}

function assertVerifiedAdmin(): string {
  const cur = auth.currentUser;
  if (!cur || !cur.emailVerified || cur.email?.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
    throw new Error('Verified Super Admin authentication required.');
  }
  return cur.email.trim().toLowerCase();
}

export function subscribeToPlatformFeatureConfig(
  callback: (cfg: PlatformFeatureConfig) => void
): Unsubscribe {
  const path = 'app_settings/platform_controls';
  return onSnapshot(
    doc(db, 'app_settings', 'platform_controls'),
    (snap) => {
      if (!snap.exists()) {
        callback(DEFAULT_PLATFORM_FEATURE_CONFIG);
        return;
      }
      callback(normalizePlatformFeatureConfig(snap.data() as Partial<PlatformFeatureConfig>));
    },
    (err) => {
      console.warn('Platform controls subscription notice:', err);
      callback(DEFAULT_PLATFORM_FEATURE_CONFIG);
    }
  );
}

export async function savePlatformFeatureConfig(
  next: Omit<PlatformFeatureConfig, 'updatedAt' | 'updatedBy'>
): Promise<PlatformFeatureConfig> {
  const adminEmail = assertVerifiedAdmin();
  const nowIso = new Date().toISOString();
  const normalized = normalizePlatformFeatureConfig({
    ...next,
    updatedAt: nowIso,
    updatedBy: adminEmail,
  });

  try {
    await setDoc(doc(db, 'app_settings', 'platform_controls'), normalized);

    // Sync safe pre-login subset to app_settings/public_flags without clobbering existing fields
    const pubSnap = await getDoc(doc(db, 'app_settings', 'public_flags'));
    const existingPub = pubSnap.exists() ? pubSnap.data() : {};
    await setDoc(doc(db, 'app_settings', 'public_flags'), {
      enableMagicLinkLogin: existingPub.enableMagicLinkLogin === true,
      enableQrDeviceApproval: existingPub.enableQrDeviceApproval !== false,
      allowNewSignups: normalized.allowNewSignups,
      enableGoogleSignIn: normalized.enableGoogleSignIn,
      enableEmailPasswordSignIn: normalized.enableEmailPasswordSignIn,
      enablePwaInstallPrompt: normalized.enablePwaInstallPrompt,
      maintenanceMode: normalized.maintenanceMode,
      maintenanceMessageEn: normalized.maintenanceMessageEn,
      maintenanceMessageBn: normalized.maintenanceMessageBn,
      updatedAt: nowIso,
    });

    await logAdminAction(
      'update_feature_controls',
      `Updated global platform feature controls & limits (Mail=${normalized.enableMailSystem}, Calls=${normalized.enableAudioCalls}/${normalized.enableVideoCalls}, Maintenance=${normalized.maintenanceMode})`,
      adminEmail,
      'platform_controls',
      'Global Feature Controls'
    );
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_settings/platform_controls');
    throw err;
  }
}

export async function resetPlatformFeatureConfig(): Promise<PlatformFeatureConfig> {
  return savePlatformFeatureConfig(DEFAULT_PLATFORM_FEATURE_CONFIG);
}

export function subscribeToAboutConfig(callback: (cfg: AboutConfig) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'app_settings', 'about_info'),
    (snap) => {
      if (!snap.exists()) {
        callback(DEFAULT_ABOUT_CONFIG);
        return;
      }
      callback(normalizeAboutConfig(snap.data() as Partial<AboutConfig>));
    },
    (err) => {
      console.warn('About config subscription notice:', err);
      callback(DEFAULT_ABOUT_CONFIG);
    }
  );
}

export async function saveAboutConfig(
  next: Omit<AboutConfig, 'updatedAt' | 'updatedBy'>
): Promise<AboutConfig> {
  const adminEmail = assertVerifiedAdmin();
  const nowIso = new Date().toISOString();
  const normalized = normalizeAboutConfig({
    ...next,
    updatedAt: nowIso,
    updatedBy: adminEmail,
  });
  try {
    await setDoc(doc(db, 'app_settings', 'about_info'), normalized);
    await logAdminAction(
      'update_about_info',
      `Updated dynamic About Anomah Chat information (${normalized.appName})`,
      adminEmail,
      'about_info',
      normalized.appName
    );
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_settings/about_info');
    throw err;
  }
}

// ====================================================
// Custom Chat Themes (Admin Create / JSON Upload)
// ====================================================

export function normalizeCustomChatTheme(
  raw: Partial<CustomChatTheme> & { id?: string }
): CustomChatTheme {
  const nowIso = new Date().toISOString();
  const id =
    (raw.id || `theme_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 64) || `theme_${Date.now()}`;

  return {
    id,
    name: (typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Custom Theme').slice(0, 60),
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 160) : '',
    isActive: raw.isActive !== false,
    canvasBg: sanitizeHexColor(raw.canvasBg, '#0b1120'),
    canvasWallpaperUrl: sanitizeSafeMediaUrl(raw.canvasWallpaperUrl),
    panelBg: sanitizeHexColor(raw.panelBg, '#0f172a'),
    cardBg: sanitizeHexColor(raw.cardBg, '#1e293b'),
    borderColor: sanitizeHexColor(raw.borderColor, '#334155'),
    accentColor: sanitizeHexColor(raw.accentColor, '#10b981'),
    outgoingBubbleBg: sanitizeHexColor(raw.outgoingBubbleBg, '#059669'),
    outgoingTextColor: sanitizeHexColor(raw.outgoingTextColor, '#ffffff'),
    incomingBubbleBg: sanitizeHexColor(raw.incomingBubbleBg, '#1e293b'),
    incomingTextColor: sanitizeHexColor(raw.incomingTextColor, '#f8fafc'),
    textPrimary: sanitizeHexColor(raw.textPrimary, '#f8fafc'),
    textMuted: sanitizeHexColor(raw.textMuted, '#94a3b8'),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso,
    updatedAt: nowIso,
    createdBy: typeof raw.createdBy === 'string' && raw.createdBy ? raw.createdBy : SUPER_ADMIN_EMAIL,
  };
}

export function subscribeToCustomThemes(
  callback: (themes: CustomChatTheme[]) => void,
  activeOnly = false
): Unsubscribe {
  const q = activeOnly
    ? query(collection(db, 'custom_themes'), where('isActive', '==', true), limit(40))
    : query(collection(db, 'custom_themes'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => normalizeCustomChatTheme({ ...d.data(), id: d.id }));
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callback(items);
    },
    (err) => {
      console.warn('Custom themes subscription notice:', err);
      callback([]);
    }
  );
}

export async function saveCustomChatTheme(
  input: Partial<CustomChatTheme> & { id?: string; name: string }
): Promise<CustomChatTheme> {
  const adminEmail = assertVerifiedAdmin();
  const normalized = normalizeCustomChatTheme({ ...input, createdBy: adminEmail });
  try {
    await setDoc(doc(db, 'custom_themes', normalized.id), normalized);
    await logAdminAction(
      'manage_custom_theme',
      `Saved custom chat theme "${normalized.name}" (active=${normalized.isActive})`,
      adminEmail,
      normalized.id,
      normalized.name
    );
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `custom_themes/${normalized.id}`);
    throw err;
  }
}

export async function deleteCustomChatTheme(themeId: string, themeName?: string): Promise<void> {
  const adminEmail = assertVerifiedAdmin();
  try {
    await deleteDoc(doc(db, 'custom_themes', themeId));
    await logAdminAction(
      'manage_custom_theme',
      `Deleted custom chat theme "${themeName || themeId}"`,
      adminEmail,
      themeId,
      themeName || themeId
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `custom_themes/${themeId}`);
    throw err;
  }
}

// ====================================================
// Custom Mail Inbox & Compose Templates
// ====================================================

export function normalizeCustomMailTemplate(
  raw: Partial<CustomMailTemplate> & { id?: string }
): CustomMailTemplate {
  const nowIso = new Date().toISOString();
  const id =
    (raw.id || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 64) || `tpl_${Date.now()}`;

  return {
    id,
    name: (typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Mail Template').slice(0, 60),
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 160) : '',
    kind: raw.kind === 'inbox_theme' ? 'inbox_theme' : 'compose_template',
    isActive: raw.isActive !== false,
    headerBg: sanitizeHexColor(raw.headerBg, '#065f46'),
    headerTextColor: sanitizeHexColor(raw.headerTextColor, '#ffffff'),
    canvasBg: sanitizeHexColor(raw.canvasBg, '#0b1120'),
    cardBg: sanitizeHexColor(raw.cardBg, '#0f172a'),
    accentColor: sanitizeHexColor(raw.accentColor, '#10b981'),
    bannerImageUrl: sanitizeSafeMediaUrl(raw.bannerImageUrl),
    badgeText: typeof raw.badgeText === 'string' ? raw.badgeText.trim().slice(0, 40) : '',
    headerTitle: typeof raw.headerTitle === 'string' ? raw.headerTitle.trim().slice(0, 100) : '',
    defaultSubject: typeof raw.defaultSubject === 'string' ? raw.defaultSubject.trim().slice(0, 160) : '',
    bodyTemplate: typeof raw.bodyTemplate === 'string' ? raw.bodyTemplate.trim().slice(0, 3000) : '',
    footerNote: typeof raw.footerNote === 'string' ? raw.footerNote.trim().slice(0, 220) : '',
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso,
    updatedAt: nowIso,
    createdBy: typeof raw.createdBy === 'string' && raw.createdBy ? raw.createdBy : SUPER_ADMIN_EMAIL,
  };
}

export function subscribeToMailTemplates(
  callback: (templates: CustomMailTemplate[]) => void,
  activeOnly = false
): Unsubscribe {
  const q = activeOnly
    ? query(collection(db, 'mail_templates'), where('isActive', '==', true), limit(60))
    : query(collection(db, 'mail_templates'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => normalizeCustomMailTemplate({ ...d.data(), id: d.id }));
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callback(items);
    },
    (err) => {
      console.warn('Mail templates subscription notice:', err);
      callback([]);
    }
  );
}

export async function saveCustomMailTemplate(
  input: Partial<CustomMailTemplate> & { id?: string; name: string }
): Promise<CustomMailTemplate> {
  const adminEmail = assertVerifiedAdmin();
  const normalized = normalizeCustomMailTemplate({ ...input, createdBy: adminEmail });
  try {
    await setDoc(doc(db, 'mail_templates', normalized.id), normalized);
    await logAdminAction(
      'manage_mail_template',
      `Saved mail ${normalized.kind} "${normalized.name}" (active=${normalized.isActive})`,
      adminEmail,
      normalized.id,
      normalized.name
    );
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `mail_templates/${normalized.id}`);
    throw err;
  }
}

export async function deleteCustomMailTemplate(templateId: string, templateName?: string): Promise<void> {
  const adminEmail = assertVerifiedAdmin();
  try {
    await deleteDoc(doc(db, 'mail_templates', templateId));
    await logAdminAction(
      'manage_mail_template',
      `Deleted mail template "${templateName || templateId}"`,
      adminEmail,
      templateId,
      templateName || templateId
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `mail_templates/${templateId}`);
    throw err;
  }
}

// ====================================================
// Live Safe CSS Custom Theme Style Injector
// ====================================================

const CUSTOM_THEME_STYLE_ID = 'anomah-custom-chat-theme-css';

export function applyCustomChatThemeOverlay(theme: CustomChatTheme | null | undefined): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(CUSTOM_THEME_STYLE_ID) as HTMLStyleElement | null;
  if (!theme || !theme.isActive) {
    if (el) el.remove();
    return;
  }

  if (!el) {
    el = document.createElement('style');
    el.id = CUSTOM_THEME_STYLE_ID;
    document.head.appendChild(el);
  }

  const wallpaperCss = theme.canvasWallpaperUrl
    ? `background-image: linear-gradient(rgba(0,0,0,0.28), rgba(0,0,0,0.28)), url("${theme.canvasWallpaperUrl}"); background-size: cover; background-position: center;`
    : '';

  // Safely build rules from strictly hex-validated palette tokens only
  el.textContent = `
    html, body, #root, .chat-canvas-pattern {
      background-color: ${theme.canvasBg} !important;
      color: ${theme.textPrimary} !important;
      ${wallpaperCss}
    }
    .bg-slate-950, .bg-slate-950\\/95, .bg-slate-950\\/90, .bg-slate-950\\/80, .bg-slate-950\\/70, .bg-slate-950\\/60 {
      background-color: ${theme.panelBg} !important;
    }
    .bg-slate-900, .bg-slate-900\\/95, .bg-slate-900\\/90, .bg-slate-900\\/80, .bg-slate-900\\/60 {
      background-color: ${theme.cardBg} !important;
    }
    .bg-slate-800\\/90, .bg-slate-800\\/95 {
      background-color: ${theme.incomingBubbleBg} !important;
      color: ${theme.incomingTextColor} !important;
      border-color: ${theme.borderColor} !important;
    }
    .border-slate-800, .border-slate-700 {
      border-color: ${theme.borderColor} !important;
    }
    .bg-emerald-600 {
      background-color: ${theme.outgoingBubbleBg} !important;
      color: ${theme.outgoingTextColor} !important;
    }
    .text-emerald-400 {
      color: ${theme.accentColor} !important;
    }
    .text-slate-400 {
      color: ${theme.textMuted} !important;
    }
    .chat-list-item-active {
      background-color: ${theme.cardBg} !important;
      box-shadow: inset 3px 0 0 ${theme.accentColor};
    }
  `;
}
