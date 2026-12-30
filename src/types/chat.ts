export type ThemeMode = 'deep-slate' | 'minimal-light' | 'telegram-blue';

export interface PhoneChangeHistoryEntry {
  phone: string;
  previousPhone?: string;
  changedAt: string;
}

export interface UserDeviceLimits {
  mobile?: number;
  web?: number;
}

export type NewDeviceApprovalMode = 'off' | 'optional' | 'required';

export interface DeviceSession {
  deviceId: string;
  userId: string;
  platformCategory: 'mobile' | 'web';
  runtimeType: 'apk' | 'pwa' | 'web';
  deviceLabel: string;
  approxLocation?: string | null;
  status: 'active' | 'pending_approval' | 'rejected' | 'logged_out';
  isPrimaryTrusted?: boolean;
  adminAlertPending?: boolean;
  limitBlocked?: boolean;
  approvedByDeviceId?: string | null;
  rejectedByDeviceId?: string | null;
  rejectionNote?: string | null;
  approvalChallenge?: string | null;
  approvalChallengeExpiresAtMs?: number | null;
  approvalMethod?: 'device_tap' | 'qr_scan' | 'app_lock_pin' | 'admin' | null;
  qrApprovedAt?: string | null;
  createdAt: string;
  lastActiveAt: string;
  loginAt?: string;
}

export interface AppSecuritySettings {
  defaultMobileLimit: number;
  defaultWebLimit: number;
  requireApprovalForNewDevice: boolean;
  newDeviceApprovalMode?: NewDeviceApprovalMode;
  defaultOptionalApproval?: boolean;
  enableMagicLinkLogin?: boolean;
  enableQrDeviceApproval?: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface PublicAuthFlags {
  enableMagicLinkLogin: boolean;
  enableQrDeviceApproval: boolean;
  allowNewSignups?: boolean;
  enableGoogleSignIn?: boolean;
  enableEmailPasswordSignIn?: boolean;
  enablePwaInstallPrompt?: boolean;
  allowQuickTapSavedAccounts?: boolean;
  maxAccountsPerPhone?: number;
  allowLanguageSwitching?: boolean;
  defaultTheme?: ThemeMode;
  allowPinDeviceApproval?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessageEn?: string;
  maintenanceMessageBn?: string;
  updatedAt: string;
}

export interface UserFeatureOverrides {
  mailDisabled?: boolean;
  callsDisabled?: boolean;
  maxAliasesOverride?: number | null;
}

export interface UserMailAlias {
  handle: string;
  active: boolean;
  createdAt: string;
}

export interface AdminSecuritySettings {
  adminMobileLimit: number;
  adminWebLimit: number;
  adminLoginMode: 'fast_alert' | 'strict_approval';
  updatedAt: string;
  updatedBy: string;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  phoneNumber?: string;
  initialPhoneNumber?: string;
  initialPhoneSetAt?: string;
  phoneHistory?: PhoneChangeHistoryEntry[];
  lastPhoneChangedAt?: string;
  lastPhoneChangedAtMs?: number;
  phoneChangeCooldownBypass?: boolean;
  deviceLimits?: UserDeviceLimits | null;
  requireDeviceApproval?: boolean | null;
  discoverableByPhone?: boolean;
  photoURL: string;
  about?: string;
  username?: string;
  hasAppLockPin?: boolean;
  isOnline?: boolean;
  lastSeen?: string;
  lastLoginAt?: string;
  lastExitAt?: string;
  totalActiveMinutes?: number;
  dailyActivity?: Record<string, number>; // date "YYYY-MM-DD" -> active minutes
  createdAt: string;
  // Account Deletion & 15-Day Grace Period
  status?: 'active' | 'scheduled_for_deletion' | 'deleted';
  deleteRequestedAt?: string;
  deleteScheduledAt?: string;
  deleteScheduledAtMs?: number | null;
  // Theme Preference
  themePreference?: ThemeMode;
  customThemeId?: string | null;
  mailInboxThemeId?: string | null;
  customWallpaperUrl?: string | null;
  customWallpaperDim?: number | null;
  customWallpaperOverlayColor?: string | null;
  customWallpaperBlur?: number | null;
  customWallpaperFit?: WallpaperFitMode | null;
  // @anomah.me Internal Mail Identity (isolated from login email & chat username)
  primaryMailHandle?: string;
  mailAliases?: UserMailAlias[];
  // Per-User Admin Feature Overrides
  featureOverrides?: UserFeatureOverrides | null;
  // Super Admin & Moderation Controls
  role?: 'admin' | 'user';
  isBanned?: boolean;
  banReason?: string;
  bannedAt?: string;
  bannedBy?: string;
  bannedUntil?: string; // ISO timestamp when temporary suspension expires
  bannedUntilMs?: number | null; // Epoch ms used for server-time expiry enforcement in Firestore Rules
  warningNotice?: string;
  warningIssuedAt?: string;
  warningDismissed?: boolean;
}

export interface DirectoryUser {
  userId: string;
  displayName: string;
  photoURL: string;
  about?: string;
  username?: string;
  phoneLookupHash?: string;
  isOnline?: boolean;
  lastSeen?: string;
  status: 'active' | 'scheduled_for_deletion' | 'deleted';
  isBanned?: boolean;
}

export interface UserSecurityLock {
  pinHash: string;
  salt: string;
  updatedAt: string;
}

export interface PhoneRegistryEntry {
  phoneHash: string;
  accountUids: string[];
  maxLimit: number;
  isBlocked: boolean;
  manualBlock?: boolean;
  blockedReason?: string | null;
  bannedUids?: string[];
  manuallyReleasedUids?: string[];
  createdAt: string;
  updatedAt: string;
}

export type RecoveryTopic = 'app_lock' | 'lost_email' | 'suspended' | 'other';

export interface PasswordRecoveryRequest {
  id: string;
  email: string;
  name?: string;
  username?: string;
  contactPhone?: string;
  topic?: RecoveryTopic;
  requesterUid?: string;
  details?: string;
  status: 'pending' | 'resolved' | 'dismissed';
  adminNotes?: string;
  resetEmailSentAt?: string;
  resetEmailSentTo?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  createdAt: string;
}

export type ReportReason =
  | 'harassment'
  | 'hate_speech'
  | 'spam'
  | 'scam'
  | 'inappropriate'
  | 'impersonation'
  | 'other';

export interface UserReport {
  id: string;
  reporterId: string;
  reporterName: string;
  reporterEmail: string;
  reporterPhoneNumber?: string;
  reporterInitialPhoneNumber?: string;
  targetUserId: string;
  targetUserName: string;
  targetUserEmail?: string;
  targetPhoneNumber?: string;
  targetInitialPhoneNumber?: string;
  targetAccountCreatedAt?: string;
  targetPhoneChangeCount?: number;
  chatId?: string;
  messageId?: string;
  messageText?: string;
  reportedMessageType?: 'text' | 'image' | 'audio' | 'file';
  targetMessageDeleted?: boolean;
  reason: ReportReason;
  details: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNotes?: string;
}

export type AnnouncementType = 'info' | 'warning' | 'alert' | 'update';

export interface SystemAnnouncement {
  id: string;
  title: string;
  content: string;
  type: AnnouncementType;
  active: boolean;
  createdAt: string;
  createdBy: string;
  authorName: string;
  expiresAt?: string;
}

export interface AdminAuditLog {
  id: string;
  adminEmail: string;
  action:
    | 'ban_user'
    | 'unban_user'
    | 'issue_warning'
    | 'clear_warning'
    | 'delete_message'
    | 'delete_chat'
    | 'resolve_report'
    | 'dismiss_report'
    | 'reopen_report'
    | 'delete_report'
    | 'resolve_recovery'
    | 'dismiss_recovery'
    | 'reopen_recovery'
    | 'delete_recovery'
    | 'send_password_reset'
    | 'reset_pin'
    | 'clear_app_lock'
    | 'create_announcement'
    | 'toggle_announcement'
    | 'delete_announcement'
    | 'backup_chats'
    | 'cleanup_storage'
    | 'restore_chats'
    | 'block_phone_number'
    | 'unblock_phone_number'
    | 'manage_phone_slots'
    | 'update_device_policy'
    | 'force_logout_device'
    | 'approve_device_session'
    | 'admin_device_login'
    | 'unlock_phone_cooldown'
    | 'publish_release'
    | 'update_feature_controls'
    | 'update_about_info'
    | 'manage_custom_theme'
    | 'manage_mail_template'
    | 'resolve_support_ticket'
    | 'update_user_overrides'
    | 'revoke_mail_handle'
    | 'delete_mail'
    | 'delete_mail_reply'
    | 'manage_game_catalog'
    | 'moderate_game_room';
  targetId?: string;
  targetName?: string;
  details: string;
  timestamp: string;
}

export interface PlatformFeatureConfig {
  // 1. Core Modules & Navigation (Auto-Reflow when disabled)
  enableMailSystem: boolean;
  enableQrScanner: boolean;
  enableProfileShare: boolean;
  allowQrDownload: boolean;
  enableFriendsSystem: boolean;
  enableSupportDesk: boolean;
  enableAboutPage: boolean;
  enableManualUpdateCheck: boolean;
  enablePwaInstallPrompt: boolean;
  showGlobalAnnouncements: boolean;
  enableGamingZone: boolean;

  // 2. Anomah Mail (@anomah.me) Micro-Controls
  allowUserToUserMail: boolean;
  allowMailAliases: boolean;
  maxMailAliasesPerUser: number;
  allowPrimaryMailChange: boolean;
  allowMailAttachments: boolean;
  maxMailAttachmentSizeMb: number;
  dailyMailSendLimit: number;
  maxMailBodyLength: number;
  allowMailFromNonFriends: boolean;
  mailTrashAutoPurgeDays: number;
  reservedMailHandles: string[];

  // 3. Chat & Messaging Micro-Controls
  allowImageSharing: boolean;
  allowImageDownload: boolean;
  allowVoiceNotes: boolean;
  maxVoiceNoteSeconds: number;
  allowMessageEdit: boolean;
  messageEditWindowMinutes: number;
  allowMessageDelete: boolean;
  allowDeleteConversation: boolean;
  allowMessageReplies: boolean;
  allowEmojiReactions: boolean;
  allowCopyMessageText: boolean;
  allowMessageSeenInfo: boolean;
  allowInAppSounds: boolean;
  allowChatFilterTabs: boolean;
  maxMessageLength: number;

  // 4. Audio & Video Calls
  enableAudioCalls: boolean;
  enableVideoCalls: boolean;
  maxCallDurationMinutes: number;

  // 5. Groups & Discovery
  allowGroupCreation: boolean;
  allowPublicGroups: boolean;
  allowGroupJoinRequests: boolean;
  allowGroupInfoEditing: boolean;
  allowGroupAdminManagement: boolean;
  maxGroupMembers: number;
  maxGroupsPerUser: number;
  allowPhoneDiscovery: boolean;
  allowUsernameSearch: boolean;
  directorySearchScanLimit: number;
  requireFriendshipToChat: boolean;
  allowUserBlocking: boolean;
  maxFriendRequestsPerDay: number;

  // 6. Auth, Accounts & Profile
  allowNewSignups: boolean;
  enableGoogleSignIn: boolean;
  enableEmailPasswordSignIn: boolean;
  allowQuickTapSavedAccounts: boolean;
  maxAccountsPerPhone: number;
  phoneChangeCooldownDays: number;
  accountDeleteGraceDays: number;
  allowProfileNameEdit: boolean;
  allowAvatarUpload: boolean;
  allowUsernameChange: boolean;
  allowAboutBioEdit: boolean;
  allowSelfAccountDeletion: boolean;
  allowUserReports: boolean;
  dailyReportLimit: number;
  forceAppLockPin: boolean;
  allowPinDeviceApproval: boolean;

  // 7. Appearance & Maintenance
  allowThemeSwitching: boolean;
  defaultTheme: ThemeMode;
  allowLanguageSwitching: boolean;
  maintenanceMode: boolean;
  maintenanceMessageEn: string;
  maintenanceMessageBn: string;
  forceMinimumVersionCode: number;

  updatedAt: string;
  updatedBy: string;
}

export interface AboutConfig {
  appName: string;
  taglineEn: string;
  taglineBn: string;
  descriptionEn: string;
  descriptionBn: string;
  developerName: string;
  developerCredit: string;
  contactEmail: string;
  officialWebsite: string;
  privacySummaryEn: string;
  privacySummaryBn: string;
  highlightsEn: string[];
  highlightsBn: string[];
  updatedAt: string;
  updatedBy: string;
}

export type WallpaperFitMode = 'cover' | 'contain' | 'repeat';
export type WallpaperPositionMode = 'center' | 'top' | 'bottom';
export type ThemeBaseMode = 'dark' | 'light';

export interface CustomChatTheme {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  baseMode?: ThemeBaseMode;
  canvasBg: string;
  canvasWallpaperUrl?: string;
  wallpaperOpacity?: number;
  wallpaperOverlayColor?: string;
  wallpaperBlur?: number;
  wallpaperFit?: WallpaperFitMode;
  wallpaperPosition?: WallpaperPositionMode;
  wallpaperTileSize?: number;
  panelOpacity?: number;
  panelBg: string;
  cardBg: string;
  borderColor: string;
  accentColor: string;
  outgoingBubbleBg: string;
  outgoingTextColor: string;
  incomingBubbleBg: string;
  incomingTextColor: string;
  textPrimary: string;
  textMuted: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type MailTemplateKind = 'inbox_theme' | 'compose_template';

export interface CustomMailTemplate {
  id: string;
  name: string;
  description?: string;
  kind: MailTemplateKind;
  isActive: boolean;
  headerBg: string;
  headerTextColor: string;
  canvasBg: string;
  cardBg: string;
  accentColor: string;
  bannerImageUrl?: string;
  badgeText?: string;
  headerTitle?: string;
  defaultSubject?: string;
  bodyTemplate?: string;
  footerNote?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type SupportTicketCategory = 'bug' | 'account' | 'safety' | 'feedback' | 'other';
export type SupportTicketStatus = 'pending' | 'in_review' | 'resolved' | 'dismissed';

export interface SupportTicket {
  id: string;
  senderUid: string;
  senderName: string;
  senderEmail: string;
  senderMailHandle?: string;
  senderUsername?: string;
  recipientAddress: string;
  category: SupportTicketCategory;
  subject: string;
  body: string;
  status: SupportTicketStatus;
  adminReply?: string;
  repliedAt?: string;
  repliedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type MailCategory = 'personal' | 'official' | 'work' | 'important';
export type MailFolder = 'inbox' | 'sent' | 'starred' | 'trash';

export interface MailHandleRecord {
  handle: string;
  address: string;
  ownerUid: string;
  ownerName: string;
  ownerPhoto?: string;
  isPrimary: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AnomahMail {
  id: string;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  senderHandle: string;
  senderAddress: string;
  recipientUid: string;
  recipientName: string;
  recipientPhoto?: string;
  recipientHandle: string;
  recipientAddress: string;
  participantIds: string[];
  subject: string;
  body: string;
  category: MailCategory;
  templateId?: string;
  templateSnapshot?: {
    name: string;
    headerBg: string;
    headerTextColor: string;
    cardBg: string;
    accentColor: string;
    badgeText?: string;
    headerTitle?: string;
    footerNote?: string;
  };
  attachmentUrl?: string;
  attachmentName?: string;
  readByRecipient: boolean;
  readAt?: string;
  starredBy: string[];
  trashedBy: string[];
  deletedBy: string[];
  replyCount: number;
  lastReplyAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MailReply {
  id: string;
  mailId: string;
  senderUid: string;
  senderName: string;
  senderPhoto?: string;
  senderAddress: string;
  body: string;
  attachmentUrl?: string;
  attachmentName?: string;
  createdAt: string;
}

export type MessageType = 'text' | 'image' | 'audio' | 'file' | 'call';

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  text: string;
  type: MessageType;
  mediaUrl?: string;
  audioDuration?: number;
  callId?: string;
  callerId?: string;
  callType?: 'audio' | 'video';
  callStatus?: 'completed' | 'missed' | 'declined' | 'cancelled';
  callDuration?: number;
  readBy: string[];
  seenByDetails?: Record<string, {
    displayName: string;
    photoURL?: string;
    seenAt: string;
  }>;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  replyToType?: MessageType;
  reactions?: Record<string, string[]>; // emoji -> array of userIds
  isEdited?: boolean;
  editedAt?: string;
  createdAt: string;
}

export type FriendshipStatus = 'pending' | 'accepted' | 'declined' | 'blocked';

export interface FriendshipPartyPreview {
  displayName: string;
  photoURL?: string;
  username?: string;
}

export interface Friendship {
  id: string; // canonical sorted: pair_${minUid}_${maxUid}
  userIds: string[]; // [minUid, maxUid]
  requesterId: string;
  receiverId: string;
  status: FriendshipStatus;
  blockedBy?: string | null;
  source?: 'search' | 'qr' | 'link';
  requesterProfile?: FriendshipPartyPreview;
  receiverProfile?: FriendshipPartyPreview;
  lastRequestedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type GroupVisibility = 'private' | 'public';
export type GroupJoinPolicy = 'invite_only' | 'direct' | 'approval';

export interface PublicGroupSummary {
  groupId: string;
  name: string;
  description?: string;
  groupPhoto?: string;
  creatorId: string;
  adminIds: string[];
  joinPolicy: 'direct' | 'approval';
  memberCount: number;
  status: 'active' | 'deleted';
  createdAt: string;
  updatedAt: string;
}

export interface GroupJoinRequest {
  userId: string;
  chatId: string;
  displayName: string;
  photoURL?: string;
  username?: string;
  message?: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
  updatedAt: string;
}

export interface ChatRoom {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  description?: string;
  creatorId?: string;
  adminIds?: string[];
  groupPhoto?: string;
  visibility?: GroupVisibility;
  joinPolicy?: GroupJoinPolicy;
  bannedUserIds?: string[];
  participantIds: string[];
  participantDetails?: Record<string, {
    displayName: string;
    photoURL?: string;
    email?: string;
    isBanned?: boolean;
    status?: 'active' | 'scheduled_for_deletion' | 'deleted';
  }>;
  isSuspended?: boolean;
  suspendedUserId?: string | null;
  suspendedUserName?: string | null;
  lastMessageId?: string;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageTime?: string;
  lastMessageReadBy?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CallSignalData {
  id: string;
  chatId: string;
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  calleeId: string;
  calleeName: string;
  calleePhoto?: string;
  type: 'audio' | 'video';
  status: 'ringing' | 'answered' | 'declined' | 'ended' | 'missed';
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  createdAt: string;
  updatedAt: string;
}

export interface CallSession {
  active: boolean;
  callId?: string;
  chatId: string;
  role: 'caller' | 'callee';
  type: 'audio' | 'video';
  partnerId: string;
  recipientName: string;
  recipientPhoto?: string;
  status: 'calling' | 'ringing' | 'connecting' | 'connected' | 'declined' | 'missed' | 'ended' | 'error';
  isMuted: boolean;
  isVideoOff: boolean;
  durationSeconds: number;
  signalData?: CallSignalData;
}

export type EventBannerMediaType = 'none' | 'image' | 'video';
export type EventBannerPlacement = 'top_strip' | 'sidebar_top' | 'popup_modal';
export type EventBannerDismissMode = 'session' | 'daily' | 'once' | 'always';
export type NavButtonId = 'chats' | 'mail' | 'friends' | 'scan' | 'share' | 'admin';
export type DecoratableNavButtonId = NavButtonId | 'settings';

export interface NavButtonDecoration {
  emoji?: string;
  badgeText?: string;
  badgeBgColor?: string;
  pulse?: boolean;
  tooltipEn?: string;
  tooltipBn?: string;
}

export type EventBannerLayoutMode = 'compact' | 'full_banner';
export type EventBannerTextAlign = 'left' | 'center' | 'right';

export interface EventBannerConfig {
  enabled: boolean;
  campaignId: string;
  mediaType: EventBannerMediaType;
  mediaUrl: string;
  mediaLayoutMode?: EventBannerLayoutMode;
  bannerHeightPx?: number;
  mobileMediaLayoutMode?: EventBannerLayoutMode;
  mobileBannerHeightPx?: number;
  mobileMediaUrl?: string;
  mediaFocalX?: number;
  mediaFocalY?: number;
  mediaZoom?: number;
  textAlign?: EventBannerTextAlign;
  overlayOpacity?: number;
  enableVideoPopup?: boolean;
  titleEn: string;
  titleBn: string;
  messageEn: string;
  messageBn: string;
  accentColor: string;
  ctaLabelEn: string;
  ctaLabelBn: string;
  ctaUrl: string;
  placement: EventBannerPlacement;
  dismissMode: EventBannerDismissMode;
  showConfetti: boolean;
  startAt: string;
  endAt: string;
}

export interface EventUiStudioConfig {
  banner: EventBannerConfig;
  navButtonOrder: NavButtonId[];
  navDecorations: Partial<Record<DecoratableNavButtonId, NavButtonDecoration>>;
  tieDecorationsToBannerSchedule: boolean;
  updatedAt: string;
  updatedBy: string;
}

