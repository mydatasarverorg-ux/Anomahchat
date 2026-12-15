const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const SAFE_AUDIO_DATA_URL_REGEX =
  /^data:audio\/[a-z0-9.+_-]+(?:;[a-z0-9=+._ -]+)*;base64,[A-Za-z0-9+/=]+$/i;

export function isSafeImageMediaUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  return SAFE_IMAGE_DATA_URL_REGEX.test(url.trim());
}

export function isSafeAudioMediaUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  return SAFE_AUDIO_DATA_URL_REGEX.test(url.trim());
}

export function getSafeAttachmentHref(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (isSafeImageMediaUrl(trimmed) || isSafeAudioMediaUrl(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return null;
}

/**
 * Extracts a Google Drive file ID from common share / view / uc / thumbnail / lh3 URLs.
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isGoogleDriveHost =
      host === 'drive.google.com' ||
      host === 'docs.google.com' ||
      host === 'drive.usercontent.google.com' ||
      host === 'lh3.googleusercontent.com' ||
      host.endsWith('.googleusercontent.com');
    if (!isGoogleDriveHost) return null;

    // 1. /file/d/<FILE_ID>/view or /d/<FILE_ID>
    const pathMatch =
      parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    if (pathMatch?.[1]) {
      return pathMatch[1].split('=')[0];
    }

    // 2. ?id=<FILE_ID>
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    // Fallback regex if URL parsing fails
    const rawMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    if (rawMatch?.[1]) return rawMatch[1];
  }
  return null;
}

/**
 * Returns ordered candidate direct image URLs for rendering & probing.
 * Automatically converts Google Drive share URLs into direct image endpoints.
 */
export function getWallpaperCandidateUrls(rawUrl?: string | null): string[] {
  if (!rawUrl || typeof rawUrl !== 'string') return [];
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];
  if (isSafeImageMediaUrl(trimmed)) return [trimmed];

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return [
      `https://lh3.googleusercontent.com/d/${driveId}=w1920`,
      `https://drive.google.com/thumbnail?id=${driveId}&sz=w1920`,
      `https://drive.google.com/uc?export=view&id=${driveId}`,
    ];
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return [parsed.toString()];
    }
  } catch {
    // ignore invalid URL
  }
  return [];
}

/**
 * Normalizes a pasted wallpaper URL into a safe, clean HTTPS or Data Image URL.
 * Auto-converts Google Drive share links to direct HTTPS image URLs.
 */
export function normalizeWallpaperMediaInput(rawUrl?: string | null): {
  url: string;
  wasGoogleDriveConverted: boolean;
  error?: 'not_https' | 'invalid_url';
} {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { url: '', wasGoogleDriveConverted: false };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { url: '', wasGoogleDriveConverted: false };
  }
  if (isSafeImageMediaUrl(trimmed)) {
    return { url: trimmed, wasGoogleDriveConverted: false };
  }
  if (/^http:\/\//i.test(trimmed)) {
    return { url: '', wasGoogleDriveConverted: false, error: 'not_https' };
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    const converted = `https://lh3.googleusercontent.com/d/${driveId}=w1920`;
    return {
      url: converted,
      wasGoogleDriveConverted: trimmed !== converted,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return {
        url: parsed.toString().slice(0, 4000),
        wasGoogleDriveConverted: false,
      };
    }
  } catch {
    // invalid URL
  }
  return { url: '', wasGoogleDriveConverted: false, error: 'invalid_url' };
}

/**
 * Escapes a URL safely for CSS url("...") usage.
 */
export function escapeCssUrl(url: string): string {
  return url
    .replace(/[\r\n]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

export interface WallpaperProbeResult {
  ok: boolean;
  resolvedUrl: string;
  isGoogleDrive: boolean;
  wasConverted: boolean;
  error?: 'empty' | 'not_https' | 'invalid_url' | 'load_failed';
}

function testSingleImageLoad(url: string, timeoutMs = 8000): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(true);
      return;
    }
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img.naturalWidth > 0);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(false);
      }
    };
    img.src = url;
  });
}

/**
 * Probes an input URL (supporting Google Drive auto-conversion & fallbacks) and
 * resolves with the first verified working direct image URL.
 */
export async function probeWallpaperImage(rawUrl: string): Promise<WallpaperProbeResult> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { ok: true, resolvedUrl: '', isGoogleDrive: false, wasConverted: false };
  }

  const normalized = normalizeWallpaperMediaInput(trimmed);
  if (normalized.error) {
    return {
      ok: false,
      resolvedUrl: '',
      isGoogleDrive: false,
      wasConverted: false,
      error: normalized.error,
    };
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  const candidates = getWallpaperCandidateUrls(trimmed);

  for (const candidate of candidates) {
    const loaded = await testSingleImageLoad(candidate);
    if (loaded) {
      return {
        ok: true,
        resolvedUrl: candidate,
        isGoogleDrive: Boolean(driveId),
        wasConverted: Boolean(driveId) && candidate !== trimmed,
      };
    }
  }

  return {
    ok: false,
    resolvedUrl: normalized.url,
    isGoogleDrive: Boolean(driveId),
    wasConverted: normalized.wasGoogleDriveConverted,
    error: 'load_failed',
  };
}

