import type { UserProfile } from '../types/chat';

export const AVATAR_COLOR_PALETTE: ReadonlyArray<[string, string]> = [
  ['#10b981', '#059669'], // Emerald
  ['#0ea5e9', '#0284c7'], // Sky
  ['#6366f1', '#4f46e5'], // Indigo
  ['#8b5cf6', '#7c3aed'], // Violet
  ['#ec4899', '#db2777'], // Pink
  ['#f43f5e', '#e11d48'], // Rose
  ['#f59e0b', '#d97706'], // Amber
  ['#14b8a6', '#0d9488'], // Teal
  ['#3b82f6', '#2563eb'], // Blue
  ['#a855f7', '#9333ea'], // Purple
  ['#ef4444', '#dc2626'], // Red
  ['#06b6d4', '#0891b2'], // Cyan
];

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getAvatarInitial(name?: string | null, fallback = 'A'): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return fallback;
  const chars = Array.from(trimmed);
  const first = chars.find((ch) => /\p{L}|\p{N}/u.test(ch)) || chars[0] || fallback;
  return first.toUpperCase();
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates a compact, offline-ready SVG data URL (~460 chars) displaying the
 * first letter of the user's name on a colorful gradient background.
 */
export function generateInitialAvatarDataUrl(
  name?: string | null,
  options?: {
    seed?: string;
    randomColor?: boolean;
    colorIndex?: number;
  }
): string {
  const initial = escapeXmlText(getAvatarInitial(name, 'A'));
  let idx: number;
  if (typeof options?.colorIndex === 'number' && Number.isFinite(options.colorIndex)) {
    idx = ((Math.floor(options.colorIndex) % AVATAR_COLOR_PALETTE.length) + AVATAR_COLOR_PALETTE.length) % AVATAR_COLOR_PALETTE.length;
  } else if (options?.randomColor) {
    idx = Math.floor(Math.random() * AVATAR_COLOR_PALETTE.length);
  } else {
    const seedStr = (options?.seed || name || 'anomah').trim() || 'anomah';
    idx = hashSeed(seedStr) % AVATAR_COLOR_PALETTE.length;
  }

  const [c1, c2] = AVATAR_COLOR_PALETTE[idx];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>` +
    `</linearGradient></defs>` +
    `<rect width="128" height="128" rx="64" fill="url(#g)"/>` +
    `<text x="64" y="64" dy=".35em" text-anchor="middle" fill="#ffffff" ` +
    `font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="58" font-weight="700">${initial}</text>` +
    `</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface EmojiAvatarPreset {
  id: string;
  emoji: string;
  label: string;
  url: string;
}

const EMOJI_PRESET_SPECS: ReadonlyArray<{
  id: string;
  emoji: string;
  label: string;
  colors: [string, string];
}> = [
  { id: 'cool', emoji: '😎', label: 'Cool', colors: ['#0ea5e9', '#4f46e5'] },
  { id: 'rocket', emoji: '🚀', label: 'Rocket', colors: ['#6366f1', '#9333ea'] },
  { id: 'fox', emoji: '🦊', label: 'Fox', colors: ['#f97316', '#ea580c'] },
  { id: 'panda', emoji: '🐼', label: 'Panda', colors: ['#10b981', '#0f766e'] },
  { id: 'blossom', emoji: '🌸', label: 'Blossom', colors: ['#ec4899', '#e11d48'] },
  { id: 'bolt', emoji: '⚡', label: 'Bolt', colors: ['#f59e0b', '#d97706'] },
  { id: 'lion', emoji: '🦁', label: 'Lion', colors: ['#eab308', '#c2410c'] },
  { id: 'game', emoji: '🎮', label: 'Gamer', colors: ['#8b5cf6', '#2563eb'] },
  { id: 'butterfly', emoji: '🦋', label: 'Butterfly', colors: ['#06b6d4', '#3b82f6'] },
  { id: 'gem', emoji: '💎', label: 'Gem', colors: ['#14b8a6', '#0284c7'] },
];

export function buildEmojiAvatarDataUrl(emoji: string, c1: string, c2: string): string {
  const safeEmoji = escapeXmlText(emoji);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/>` +
    `</linearGradient></defs>` +
    `<rect width="128" height="128" rx="64" fill="url(#g)"/>` +
    `<text x="64" y="66" dy=".34em" text-anchor="middle" font-size="62">${safeEmoji}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const PRESET_EMOJI_AVATARS: EmojiAvatarPreset[] = EMOJI_PRESET_SPECS.map((spec) => ({
  id: spec.id,
  emoji: spec.emoji,
  label: spec.label,
  url: buildEmojiAvatarDataUrl(spec.emoji, spec.colors[0], spec.colors[1]),
}));

export const DEFAULT_DELETED_AVATAR: string = (() => {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">` +
    `<rect width="128" height="128" rx="64" fill="#334155"/>` +
    `<circle cx="64" cy="48" r="20" fill="#94a3b8"/>` +
    `<path d="M28 106c6-20 22-30 36-30s30 10 36 30" fill="#94a3b8"/>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
})();

export const MAX_AVATAR_URL_LENGTH = 24000;

/**
 * Validates and safely bounds a photoURL without truncating a valid data:image URI mid-payload.
 */
function isSafeAvatarDataUrl(url: string): boolean {
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
    return true;
  }
  if (/^data:image\/svg\+xml;utf8,/i.test(url)) {
    try {
      const decoded = decodeURIComponent(url.slice(url.indexOf(',') + 1)).toLowerCase();
      if (
        decoded.includes('<script') ||
        decoded.includes('<foreignobject') ||
        decoded.includes('<iframe') ||
        decoded.includes('javascript:') ||
        /\bon[a-z]+\s*=/.test(decoded) ||
        /\bhref\s*=/.test(decoded)
      ) {
        return false;
      }
      return decoded.startsWith('<svg ') && decoded.endsWith('</svg>');
    } catch {
      return false;
    }
  }
  return false;
}

export function sanitizeAvatarUrl(
  rawUrl?: string | null,
  fallbackName?: string | null,
  fallbackSeed?: string
): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return fallbackName || fallbackSeed
      ? generateInitialAvatarDataUrl(fallbackName, { seed: fallbackSeed })
      : '';
  }
  if (trimmed.length <= MAX_AVATAR_URL_LENGTH && isSafeAvatarDataUrl(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('https://')) {
    return trimmed.slice(0, 1000);
  }
  return fallbackName || fallbackSeed
    ? generateInitialAvatarDataUrl(fallbackName, { seed: fallbackSeed })
    : '';
}

/**
 * Returns true if the user account has been permanently deleted OR its 15-day deletion grace period has expired.
 */
export function isUserAccountDeleted(user?: Pick<UserProfile, 'status' | 'deleteScheduledAt'> | null): boolean {
  if (!user) return false;
  if (user.status === 'deleted') return true;
  if (user.status === 'scheduled_for_deletion' && user.deleteScheduledAt) {
    const ms = new Date(user.deleteScheduledAt).getTime();
    if (Number.isFinite(ms) && ms <= Date.now()) {
      return true;
    }
  }
  return false;
}
