import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { SUPER_ADMIN_EMAIL } from './adminService';
import { normalizeWallpaperMediaInput, isSafeImageMediaUrl } from '../utils/mediaUrl';
import type {
  DecoratableNavButtonId,
  EventBannerConfig,
  EventBannerDismissMode,
  EventBannerLayoutMode,
  EventBannerMediaType,
  EventBannerPlacement,
  EventBannerTextAlign,
  EventUiStudioConfig,
  NavButtonDecoration,
  NavButtonId,
} from '../types/chat';

export const EVENT_STUDIO_DOC_ID = 'event_ui_studio';

export const DEFAULT_NAV_BUTTON_ORDER: NavButtonId[] = [
  'chats',
  'mail',
  'friends',
  'scan',
  'share',
  'admin',
];

export const ALL_DECORATABLE_NAV_BUTTONS: DecoratableNavButtonId[] = [
  ...DEFAULT_NAV_BUTTON_ORDER,
  'settings',
];

export const DEFAULT_EVENT_BANNER_CONFIG: EventBannerConfig = {
  enabled: false,
  campaignId: 'default-campaign',
  mediaType: 'none',
  mediaUrl: '',
  mediaLayoutMode: 'compact',
  bannerHeightPx: 64,
  mobileMediaLayoutMode: 'compact',
  mobileBannerHeightPx: 56,
  mobileMediaUrl: '',
  mediaFocalX: 50,
  mediaFocalY: 50,
  mediaZoom: 1,
  textAlign: 'left',
  overlayOpacity: 55,
  enableVideoPopup: true,
  titleEn: '',
  titleBn: '',
  messageEn: '',
  messageBn: '',
  accentColor: '#10b981',
  ctaLabelEn: '',
  ctaLabelBn: '',
  ctaUrl: '',
  placement: 'top_strip',
  dismissMode: 'session',
  showConfetti: false,
  startAt: '',
  endAt: '',
};

export const DEFAULT_EVENT_UI_STUDIO_CONFIG: EventUiStudioConfig = {
  banner: { ...DEFAULT_EVENT_BANNER_CONFIG },
  navButtonOrder: [...DEFAULT_NAV_BUTTON_ORDER],
  navDecorations: {},
  tieDecorationsToBannerSchedule: false,
  updatedAt: '',
  updatedBy: SUPER_ADMIN_EMAIL,
};

const VALID_NAV_IDS = new Set<string>(DEFAULT_NAV_BUTTON_ORDER);
const VALID_DECORATABLE_IDS = new Set<string>(ALL_DECORATABLE_NAV_BUTTONS);

export function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function getReadableTextColorForHex(hex: string): '#020617' | '#ffffff' {
  const clean = sanitizeHexColor(hex, '#10b981').slice(1);
  let r = 16;
  let g = 185;
  let b = 129;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length >= 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  }
  // Relative luminance heuristic
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#020617' : '#ffffff';
}

export function sanitizeHttpsUrl(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, maxLen);
    }
  } catch {
    // invalid URL
  }
  return '';
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    const isDriveHost =
      host === 'drive.google.com' ||
      host === 'docs.google.com' ||
      host === 'drive.usercontent.google.com';
    if (!isDriveHost) return null;

    const filePathMatch = parsed.pathname.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,80})/);
    if (filePathMatch?.[1]) return filePathMatch[1];

    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,80}$/.test(idParam)) return idParam;
  } catch {
    // ignore invalid URL
  }
  return null;
}

export function normalizeBannerVideoInput(rawUrl: string): {
  directUrl: string;
  streamCandidates: string[];
  previewUrl: string;
  isGoogleDrive: boolean;
  fileId: string | null;
} {
  const trimmed = (rawUrl || '').trim();
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    const userContentUrl = `https://drive.usercontent.google.com/download?id=${driveId}&export=download&confirm=t`;
    const confirmUcUrl = `https://drive.google.com/uc?export=download&id=${driveId}&confirm=t`;
    const classicUcUrl = `https://drive.google.com/uc?export=download&id=${driveId}`;
    return {
      directUrl: userContentUrl,
      streamCandidates: [userContentUrl, confirmUcUrl, classicUcUrl],
      previewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      isGoogleDrive: true,
      fileId: driveId,
    };
  }
  const safeDirect = sanitizeHttpsUrl(trimmed, 2000);
  return {
    directUrl: safeDirect,
    streamCandidates: safeDirect ? [safeDirect] : [],
    previewUrl: '',
    isGoogleDrive: false,
    fileId: null,
  };
}

export function sanitizeBannerHeightPx(val: unknown, fallback = 64, maxPx = 360): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(maxPx, Math.max(36, Math.round(num)));
}

export function sanitizeFocalPercent(val: unknown, fallback = 50): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(100, Math.max(0, Math.round(num)));
}

export function sanitizeMediaZoom(val: unknown, fallback = 1): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(3, Math.max(1, Math.round(num * 100) / 100));
}

export function sanitizeOverlayOpacity(val: unknown, fallback = 55): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(90, Math.max(0, Math.round(num)));
}

function sanitizeTextAlign(val: unknown): EventBannerTextAlign {
  if (val === 'center' || val === 'right') return val;
  return 'left';
}

function sanitizeMediaLayoutMode(val: unknown): EventBannerLayoutMode {
  return val === 'full_banner' ? 'full_banner' : 'compact';
}

export function sanitizeBannerMediaUrl(
  val: unknown,
  mediaType: EventBannerMediaType
): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (mediaType === 'video') {
    const normalized = normalizeBannerVideoInput(trimmed);
    return normalized.directUrl;
  }
  if (mediaType === 'image') {
    if (isSafeImageMediaUrl(trimmed)) {
      return trimmed.length <= 250000 ? trimmed : '';
    }
    const { url } = normalizeWallpaperMediaInput(trimmed);
    return url && url.length <= 2000 ? url : '';
  }
  return '';
}

function sanitizeIsoDate(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 64) return '';
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toISOString();
}

function sanitizeMediaType(val: unknown): EventBannerMediaType {
  if (val === 'image' || val === 'video' || val === 'none') return val;
  return 'none';
}

function sanitizePlacement(val: unknown): EventBannerPlacement {
  if (val === 'top_strip' || val === 'sidebar_top' || val === 'popup_modal') return val;
  return 'top_strip';
}

function sanitizeDismissMode(val: unknown): EventBannerDismissMode {
  if (val === 'session' || val === 'daily' || val === 'once' || val === 'always') return val;
  return 'session';
}

export function normalizeNavButtonOrder(raw: unknown): NavButtonId[] {
  const result: NavButtonId[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_NAV_IDS.has(item)) {
        const id = item as NavButtonId;
        if (!result.includes(id)) {
          result.push(id);
        }
      }
    }
  }
  for (const id of DEFAULT_NAV_BUTTON_ORDER) {
    if (!result.includes(id)) {
      result.push(id);
    }
  }
  return result.slice(0, DEFAULT_NAV_BUTTON_ORDER.length);
}

function normalizeDecoration(raw: unknown): NavButtonDecoration | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const emoji = typeof obj.emoji === 'string' ? obj.emoji.trim().slice(0, 12) : '';
  const badgeText = typeof obj.badgeText === 'string' ? obj.badgeText.trim().slice(0, 10) : '';
  const badgeBgColor = sanitizeHexColor(obj.badgeBgColor, '#10b981');
  const pulse = Boolean(obj.pulse);
  const tooltipEn = typeof obj.tooltipEn === 'string' ? obj.tooltipEn.trim().slice(0, 80) : '';
  const tooltipBn = typeof obj.tooltipBn === 'string' ? obj.tooltipBn.trim().slice(0, 80) : '';

  if (!emoji && !badgeText && !pulse && !tooltipEn && !tooltipBn) {
    return null;
  }

  return {
    emoji,
    badgeText,
    badgeBgColor,
    pulse,
    tooltipEn,
    tooltipBn,
  };
}

export function normalizeEventUiStudioConfig(
  raw: Partial<EventUiStudioConfig> | undefined | null
): EventUiStudioConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_EVENT_UI_STUDIO_CONFIG,
      banner: { ...DEFAULT_EVENT_BANNER_CONFIG },
      navButtonOrder: [...DEFAULT_NAV_BUTTON_ORDER],
      navDecorations: {},
    };
  }

  const rawBanner = (raw.banner || {}) as Partial<EventBannerConfig>;
  const mediaType = sanitizeMediaType(rawBanner.mediaType);
  const campaignIdRaw =
    typeof rawBanner.campaignId === 'string'
      ? rawBanner.campaignId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';

  const bannerLayoutMode = sanitizeMediaLayoutMode(rawBanner.mediaLayoutMode);
  const bannerHeightPx = sanitizeBannerHeightPx(rawBanner.bannerHeightPx, 64, 360);

  const banner: EventBannerConfig = {
    enabled: Boolean(rawBanner.enabled),
    campaignId: campaignIdRaw || 'default-campaign',
    mediaType,
    mediaUrl: sanitizeBannerMediaUrl(rawBanner.mediaUrl, mediaType),
    mediaLayoutMode: bannerLayoutMode,
    bannerHeightPx,
    mobileMediaLayoutMode: sanitizeMediaLayoutMode(
      rawBanner.mobileMediaLayoutMode ?? bannerLayoutMode
    ),
    mobileBannerHeightPx: sanitizeBannerHeightPx(
      rawBanner.mobileBannerHeightPx ?? Math.min(bannerHeightPx, 80),
      56,
      280
    ),
    mobileMediaUrl: sanitizeBannerMediaUrl(rawBanner.mobileMediaUrl, mediaType),
    mediaFocalX: sanitizeFocalPercent(rawBanner.mediaFocalX, 50),
    mediaFocalY: sanitizeFocalPercent(rawBanner.mediaFocalY, 50),
    mediaZoom: sanitizeMediaZoom(rawBanner.mediaZoom, 1),
    textAlign: sanitizeTextAlign(rawBanner.textAlign),
    overlayOpacity: sanitizeOverlayOpacity(rawBanner.overlayOpacity, 55),
    enableVideoPopup:
      rawBanner.enableVideoPopup === undefined ? true : Boolean(rawBanner.enableVideoPopup),
    titleEn: typeof rawBanner.titleEn === 'string' ? rawBanner.titleEn.trim().slice(0, 120) : '',
    titleBn: typeof rawBanner.titleBn === 'string' ? rawBanner.titleBn.trim().slice(0, 120) : '',
    messageEn: typeof rawBanner.messageEn === 'string' ? rawBanner.messageEn.trim().slice(0, 400) : '',
    messageBn: typeof rawBanner.messageBn === 'string' ? rawBanner.messageBn.trim().slice(0, 400) : '',
    accentColor: sanitizeHexColor(rawBanner.accentColor, '#10b981'),
    ctaLabelEn: typeof rawBanner.ctaLabelEn === 'string' ? rawBanner.ctaLabelEn.trim().slice(0, 40) : '',
    ctaLabelBn: typeof rawBanner.ctaLabelBn === 'string' ? rawBanner.ctaLabelBn.trim().slice(0, 40) : '',
    ctaUrl: sanitizeHttpsUrl(rawBanner.ctaUrl, 500),
    placement: sanitizePlacement(rawBanner.placement),
    dismissMode: sanitizeDismissMode(rawBanner.dismissMode),
    showConfetti: Boolean(rawBanner.showConfetti),
    startAt: sanitizeIsoDate(rawBanner.startAt),
    endAt: sanitizeIsoDate(rawBanner.endAt),
  };

  const navDecorations: Partial<Record<DecoratableNavButtonId, NavButtonDecoration>> = {};
  if (raw.navDecorations && typeof raw.navDecorations === 'object') {
    for (const [key, value] of Object.entries(raw.navDecorations)) {
      if (!VALID_DECORATABLE_IDS.has(key)) continue;
      const cleaned = normalizeDecoration(value);
      if (cleaned) {
        navDecorations[key as DecoratableNavButtonId] = cleaned;
      }
    }
  }

  return {
    banner,
    navButtonOrder: normalizeNavButtonOrder(raw.navButtonOrder),
    navDecorations,
    tieDecorationsToBannerSchedule: Boolean(raw.tieDecorationsToBannerSchedule),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 64) : '',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 150) : SUPER_ADMIN_EMAIL,
  };
}

export function isWithinEventSchedule(
  startAt?: string,
  endAt?: string,
  nowMs = Date.now()
): boolean {
  if (startAt) {
    const startMs = Date.parse(startAt);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (endAt) {
    const endMs = Date.parse(endAt);
    if (Number.isFinite(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function isEventBannerActiveNow(
  banner: EventBannerConfig,
  nowMs = Date.now()
): boolean {
  if (!banner.enabled) return false;
  const hasContent =
    Boolean(banner.titleEn || banner.titleBn || banner.messageEn || banner.messageBn) ||
    (banner.mediaType !== 'none' && Boolean(banner.mediaUrl));
  if (!hasContent) return false;
  return isWithinEventSchedule(banner.startAt, banner.endAt, nowMs);
}

export function getActiveDecoration(
  config: EventUiStudioConfig,
  buttonId: DecoratableNavButtonId,
  nowMs = Date.now()
): NavButtonDecoration | null {
  if (config.tieDecorationsToBannerSchedule) {
    if (!config.banner.enabled || !isWithinEventSchedule(config.banner.startAt, config.banner.endAt, nowMs)) {
      return null;
    }
  }
  const deco = config.navDecorations?.[buttonId];
  if (!deco) return null;
  if (!deco.emoji && !deco.badgeText && !deco.pulse && !deco.tooltipEn && !deco.tooltipBn) {
    return null;
  }
  return deco;
}

export function subscribeToEventUiStudioConfig(
  callback: (config: EventUiStudioConfig) => void
): () => void {
  const ref = doc(db, 'app_settings', EVENT_STUDIO_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        callback({
          ...DEFAULT_EVENT_UI_STUDIO_CONFIG,
          banner: { ...DEFAULT_EVENT_BANNER_CONFIG },
          navButtonOrder: [...DEFAULT_NAV_BUTTON_ORDER],
          navDecorations: {},
        });
        return;
      }
      callback(normalizeEventUiStudioConfig(snap.data() as Partial<EventUiStudioConfig>));
    },
    (error) => {
      console.warn('Event UI Studio listener warning:', error);
      callback({
        ...DEFAULT_EVENT_UI_STUDIO_CONFIG,
        banner: { ...DEFAULT_EVENT_BANNER_CONFIG },
        navButtonOrder: [...DEFAULT_NAV_BUTTON_ORDER],
        navDecorations: {},
      });
    }
  );
}

export async function saveEventUiStudioConfig(
  config: EventUiStudioConfig,
  adminEmail: string
): Promise<EventUiStudioConfig> {
  const normalized = normalizeEventUiStudioConfig({
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy: (adminEmail || SUPER_ADMIN_EMAIL).slice(0, 150),
  });

  // Strip undefined keys cleanly for Firestore rules compatibility
  const cleanDecorations: Record<string, {
    emoji: string;
    badgeText: string;
    badgeBgColor: string;
    pulse: boolean;
    tooltipEn: string;
    tooltipBn: string;
  }> = {};

  for (const [k, v] of Object.entries(normalized.navDecorations)) {
    if (!v) continue;
    cleanDecorations[k] = {
      emoji: v.emoji || '',
      badgeText: v.badgeText || '',
      badgeBgColor: sanitizeHexColor(v.badgeBgColor, '#10b981'),
      pulse: Boolean(v.pulse),
      tooltipEn: v.tooltipEn || '',
      tooltipBn: v.tooltipBn || '',
    };
  }

  const payload: EventUiStudioConfig = {
    banner: {
      enabled: Boolean(normalized.banner.enabled),
      campaignId: normalized.banner.campaignId || 'default-campaign',
      mediaType: normalized.banner.mediaType,
      mediaUrl: normalized.banner.mediaUrl,
      mediaLayoutMode: sanitizeMediaLayoutMode(normalized.banner.mediaLayoutMode),
      bannerHeightPx: sanitizeBannerHeightPx(normalized.banner.bannerHeightPx, 64, 360),
      mobileMediaLayoutMode: sanitizeMediaLayoutMode(
        normalized.banner.mobileMediaLayoutMode ?? normalized.banner.mediaLayoutMode
      ),
      mobileBannerHeightPx: sanitizeBannerHeightPx(
        normalized.banner.mobileBannerHeightPx ?? 56,
        56,
        280
      ),
      mobileMediaUrl: sanitizeBannerMediaUrl(
        normalized.banner.mobileMediaUrl,
        normalized.banner.mediaType
      ),
      mediaFocalX: sanitizeFocalPercent(normalized.banner.mediaFocalX, 50),
      mediaFocalY: sanitizeFocalPercent(normalized.banner.mediaFocalY, 50),
      mediaZoom: sanitizeMediaZoom(normalized.banner.mediaZoom, 1),
      textAlign: sanitizeTextAlign(normalized.banner.textAlign),
      overlayOpacity: sanitizeOverlayOpacity(normalized.banner.overlayOpacity, 55),
      enableVideoPopup:
        normalized.banner.enableVideoPopup === undefined
          ? true
          : Boolean(normalized.banner.enableVideoPopup),
      titleEn: normalized.banner.titleEn,
      titleBn: normalized.banner.titleBn,
      messageEn: normalized.banner.messageEn,
      messageBn: normalized.banner.messageBn,
      accentColor: normalized.banner.accentColor,
      ctaLabelEn: normalized.banner.ctaLabelEn,
      ctaLabelBn: normalized.banner.ctaLabelBn,
      ctaUrl: normalized.banner.ctaUrl,
      placement: normalized.banner.placement,
      dismissMode: normalized.banner.dismissMode,
      showConfetti: Boolean(normalized.banner.showConfetti),
      startAt: normalized.banner.startAt,
      endAt: normalized.banner.endAt,
    },
    navButtonOrder: normalized.navButtonOrder,
    navDecorations: cleanDecorations,
    tieDecorationsToBannerSchedule: Boolean(normalized.tieDecorationsToBannerSchedule),
    updatedAt: normalized.updatedAt,
    updatedBy: normalized.updatedBy,
  };

  await setDoc(doc(db, 'app_settings', EVENT_STUDIO_DOC_ID), payload);
  return payload;
}

export async function resetEventUiStudioConfig(adminEmail: string): Promise<EventUiStudioConfig> {
  return saveEventUiStudioConfig(
    {
      banner: { ...DEFAULT_EVENT_BANNER_CONFIG },
      navButtonOrder: [...DEFAULT_NAV_BUTTON_ORDER],
      navDecorations: {},
      tieDecorationsToBannerSchedule: false,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail || SUPER_ADMIN_EMAIL,
    },
    adminEmail
  );
}

/**
 * Compresses an uploaded image file to a lightweight base64 data URL (<= 220 KB)
 * so it can safely live inside the Firestore event_ui_studio document.
 */
export async function compressBannerImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are supported.');
  }
  // Preserve animated GIFs directly if small enough
  if (file.type === 'image/gif') {
    if (file.size > 170 * 1024) {
      throw new Error('GIF must be under 170 KB for direct upload. For larger GIFs, paste an HTTPS link.');
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        if (!isSafeImageMediaUrl(res)) {
          reject(new Error('Unsupported image format.'));
          return;
        }
        resolve(res);
      };
      reader.onerror = () => reject(new Error('Failed to read GIF file.'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1080;
        const maxHeight = 540;
        let { width, height } = img;
        const ratio = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not available.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        while (dataUrl.length > 220000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 240000 || !isSafeImageMediaUrl(dataUrl)) {
          reject(new Error('Image is still too large after compression. Use a smaller image or paste an HTTPS link.'));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

const DISMISS_STORAGE_PREFIX = 'anomah_event_banner_dismissed_';

export function isBannerDismissedByUser(banner: EventBannerConfig): boolean {
  if (banner.dismissMode === 'always') return false;
  const key = `${DISMISS_STORAGE_PREFIX}${banner.campaignId || 'default'}`;
  try {
    if (banner.dismissMode === 'session') {
      return sessionStorage.getItem(key) === '1';
    }
    const stored = localStorage.getItem(key);
    if (!stored) return false;
    if (banner.dismissMode === 'once') {
      return stored === 'once';
    }
    if (banner.dismissMode === 'daily') {
      const today = new Date().toISOString().slice(0, 10);
      return stored === today;
    }
  } catch {
    return false;
  }
  return false;
}

export function markBannerDismissedByUser(banner: EventBannerConfig): void {
  if (banner.dismissMode === 'always') return;
  const key = `${DISMISS_STORAGE_PREFIX}${banner.campaignId || 'default'}`;
  try {
    if (banner.dismissMode === 'session') {
      sessionStorage.setItem(key, '1');
      return;
    }
    if (banner.dismissMode === 'once') {
      localStorage.setItem(key, 'once');
      return;
    }
    if (banner.dismissMode === 'daily') {
      localStorage.setItem(key, new Date().toISOString().slice(0, 10));
    }
  } catch {
    // ignore storage errors
  }
}
