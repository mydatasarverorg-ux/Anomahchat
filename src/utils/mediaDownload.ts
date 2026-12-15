import QRCode from 'qrcode';

export type DownloadTargetFolder = 'pictures' | 'downloads';

export interface DownloadResult {
  ok: boolean;
  savedVia: 'android_native' | 'web_browser';
  fileName: string;
  error?: string;
}

interface AndroidDownloaderBridge {
  isAvailable?: () => boolean;
  saveBase64File?: (
    base64Data: string,
    fileName: string,
    mimeType: string,
    targetFolder: string
  ) => void;
  beginChunkedSave?: (
    transferId: string,
    fileName: string,
    mimeType: string,
    targetFolder: string
  ) => void;
  appendChunk?: (transferId: string, base64Chunk: string) => void;
  commitChunkedSave?: (transferId: string) => void;
  downloadHttpFile?: (
    url: string,
    fileName: string,
    mimeType: string,
    targetFolder: string
  ) => void;
}

declare global {
  interface Window {
    AndroidDownloader?: AndroidDownloaderBridge;
  }
}

const SINGLE_IPC_BASE64_LIMIT = 360_000;
const CHUNK_CHAR_SIZE = 240_000;

export function hasNativeAndroidDownloader(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.AndroidDownloader;
  if (!bridge) return false;
  try {
    if (typeof bridge.isAvailable === 'function') {
      return Boolean(bridge.isAvailable());
    }
    return typeof bridge.saveBase64File === 'function';
  } catch {
    return false;
  }
}

export function sanitizeDownloadFileName(raw: string, fallback = 'anomah-file.bin'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return cleaned || fallback;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function utf8ToBase64(text: string): string {
  if (typeof TextEncoder !== 'undefined') {
    return uint8ArrayToBase64(new TextEncoder().encode(text));
  }
  return btoa(unescape(encodeURIComponent(text)));
}

function dispatchBase64ToAndroid(
  base64Data: string,
  fileName: string,
  mimeType: string,
  targetFolder: DownloadTargetFolder
): boolean {
  const bridge = window.AndroidDownloader;
  if (!bridge) return false;

  const cleanBase64 = base64Data.replace(/\s+/g, '');
  if (!cleanBase64) return false;

  if (
    cleanBase64.length > SINGLE_IPC_BASE64_LIMIT &&
    typeof bridge.beginChunkedSave === 'function' &&
    typeof bridge.appendChunk === 'function' &&
    typeof bridge.commitChunkedSave === 'function'
  ) {
    const transferId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    bridge.beginChunkedSave(transferId, fileName, mimeType, targetFolder);
    for (let offset = 0; offset < cleanBase64.length; offset += CHUNK_CHAR_SIZE) {
      bridge.appendChunk(transferId, cleanBase64.slice(offset, offset + CHUNK_CHAR_SIZE));
    }
    bridge.commitChunkedSave(transferId);
    return true;
  }

  if (typeof bridge.saveBase64File === 'function') {
    bridge.saveBase64File(cleanBase64, fileName, mimeType, targetFolder);
    return true;
  }

  return false;
}

function triggerWebBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function triggerWebDataOrHrefDownload(href: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function guessImageExt(mimeType: string, url = ''): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  const urlLower = url.toLowerCase().split('?')[0];
  if (urlLower.endsWith('.png')) return 'png';
  if (urlLower.endsWith('.webp')) return 'webp';
  if (urlLower.endsWith('.gif')) return 'gif';
  return 'jpg';
}

function ensureExtension(fileName: string, ext: string): string {
  if (/\.[a-z0-9]{2,5}$/i.test(fileName)) return fileName;
  return `${fileName}.${ext}`;
}

export async function downloadTextOrJsonFile(
  content: string,
  rawFileName: string,
  mimeType = 'application/json'
): Promise<DownloadResult> {
  const fileName = sanitizeDownloadFileName(rawFileName, 'anomah-export.json');

  if (hasNativeAndroidDownloader()) {
    try {
      const base64 = utf8ToBase64(content);
      const ok = dispatchBase64ToAndroid(base64, fileName, mimeType, 'downloads');
      if (ok) {
        return { ok: true, savedVia: 'android_native', fileName };
      }
    } catch (err) {
      return {
        ok: false,
        savedVia: 'android_native',
        fileName,
        error: err instanceof Error ? err.message : 'Native JSON download failed.',
      };
    }
  }

  try {
    const blob = new Blob([content], { type: mimeType });
    triggerWebBlobDownload(blob, fileName);
    return { ok: true, savedVia: 'web_browser', fileName };
  } catch (err) {
    return {
      ok: false,
      savedVia: 'web_browser',
      fileName,
      error: err instanceof Error ? err.message : 'Browser download failed.',
    };
  }
}

export async function downloadJsonObject(
  data: unknown,
  rawFileName: string
): Promise<DownloadResult> {
  return downloadTextOrJsonFile(JSON.stringify(data, null, 2), rawFileName, 'application/json');
}

export async function downloadImageMedia(
  mediaUrl: string,
  rawBaseName = `anomah-photo-${Date.now()}`,
  targetFolder: DownloadTargetFolder = 'pictures'
): Promise<DownloadResult> {
  const trimmed = (mediaUrl || '').trim();
  if (!trimmed) {
    return { ok: false, savedVia: 'web_browser', fileName: rawBaseName, error: 'Missing media URL' };
  }

  // Case 1: data:image/...;base64,...
  const dataMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\s]+)$/i);
  if (dataMatch) {
    const mimeType = dataMatch[1].toLowerCase();
    const base64Body = dataMatch[2];
    const ext = guessImageExt(mimeType);
    const fileName = sanitizeDownloadFileName(ensureExtension(rawBaseName, ext), `anomah-photo.${ext}`);

    if (hasNativeAndroidDownloader()) {
      try {
        const sent = dispatchBase64ToAndroid(base64Body, fileName, mimeType, targetFolder);
        if (sent) return { ok: true, savedVia: 'android_native', fileName };
      } catch (err) {
        return {
          ok: false,
          savedVia: 'android_native',
          fileName,
          error: err instanceof Error ? err.message : 'Native image save failed.',
        };
      }
    }

    try {
      triggerWebDataOrHrefDownload(trimmed, fileName);
      return { ok: true, savedVia: 'web_browser', fileName };
    } catch (err) {
      return {
        ok: false,
        savedVia: 'web_browser',
        fileName,
        error: err instanceof Error ? err.message : 'Browser image download failed.',
      };
    }
  }

  // Case 2: https:// or blob: URL
  const guessedExt = guessImageExt('', trimmed);
  const fileName = sanitizeDownloadFileName(
    ensureExtension(rawBaseName, guessedExt),
    `anomah-photo.${guessedExt}`
  );

  // Try fetching blob in browser/WebView (works for blob: and CORS-enabled https:)
  try {
    const res = await fetch(trimmed);
    if (res.ok) {
      const blob = await res.blob();
      const mimeType = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
      const resolvedExt = guessImageExt(mimeType, trimmed);
      const resolvedName = sanitizeDownloadFileName(
        ensureExtension(rawBaseName.replace(/\.[a-z0-9]{2,5}$/i, ''), resolvedExt),
        `anomah-photo.${resolvedExt}`
      );

      if (hasNativeAndroidDownloader()) {
        const buf = await blob.arrayBuffer();
        const base64 = uint8ArrayToBase64(new Uint8Array(buf));
        const sent = dispatchBase64ToAndroid(base64, resolvedName, mimeType, targetFolder);
        if (sent) return { ok: true, savedVia: 'android_native', fileName: resolvedName };
      }

      triggerWebBlobDownload(blob, resolvedName);
      return { ok: true, savedVia: 'web_browser', fileName: resolvedName };
    }
  } catch {
    // CORS or network restriction in WebView — fall through to native HTTP downloader or direct link
  }

  if (
    hasNativeAndroidDownloader() &&
    /^https:\/\//i.test(trimmed) &&
    typeof window.AndroidDownloader?.downloadHttpFile === 'function'
  ) {
    try {
      window.AndroidDownloader.downloadHttpFile(trimmed, fileName, 'image/jpeg', targetFolder);
      return { ok: true, savedVia: 'android_native', fileName };
    } catch (err) {
      return {
        ok: false,
        savedVia: 'android_native',
        fileName,
        error: err instanceof Error ? err.message : 'Native HTTP download failed.',
      };
    }
  }

  // Final browser fallback (cannot force download cross-origin without CORS, so try <a download>)
  try {
    triggerWebDataOrHrefDownload(trimmed, fileName);
    return { ok: true, savedVia: 'web_browser', fileName };
  } catch (err) {
    return {
      ok: false,
      savedVia: 'web_browser',
      fileName,
      error: err instanceof Error ? err.message : 'Download failed.',
    };
  }
}

export async function renderQrCardDataUrl(options: {
  url: string;
  title: string;
  subtitle?: string;
  badge?: string;
}): Promise<string> {
  const qrSquareDataUrl = await QRCode.toDataURL(options.url, {
    width: 520,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  if (typeof document === 'undefined') return qrSquareDataUrl;

  try {
    const canvas = document.createElement('canvas');
    const width = 760;
    const height = 960;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return qrSquareDataUrl;

    // Clean card background
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, width, height);

    // Subtle accent header band
    const grad = ctx.createLinearGradient(0, 0, width, 160);
    grad.addColorStop(0, '#059669');
    grad.addColorStop(1, '#0d9488');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, 130);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ANOMAH CHAT', width / 2, 74);

    if (options.badge) {
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(options.badge.slice(0, 48), width / 2, 108);
    }

    // White QR container
    const boxSize = 540;
    const boxX = (width - boxSize) / 2;
    const boxY = 175;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxSize, boxSize, 32);
    ctx.fill();

    const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = qrSquareDataUrl;
    });
    ctx.drawImage(qrImg, boxX + 24, boxY + 24, boxSize - 48, boxSize - 48);

    // Title & subtitle
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText((options.title || 'Anomah Chat').slice(0, 32), width / 2, 785);

    if (options.subtitle) {
      ctx.fillStyle = '#34d399';
      ctx.font = '600 24px monospace';
      ctx.fillText(options.subtitle.slice(0, 42), width / 2, 830);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText('Scan with Anomah Chat QR Scanner to connect', width / 2, 895);

    return canvas.toDataURL('image/png');
  } catch {
    return qrSquareDataUrl;
  }
}
