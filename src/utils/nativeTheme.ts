import type { ThemeMode } from '../types/chat';

declare global {
  interface Window {
    AndroidTheme?: {
      setSystemBarTheme?: (hexColor: string, isLight: boolean) => void;
    };
  }
}

export function getThemeSystemBarHex(themeMode: ThemeMode | string): string {
  if (themeMode === 'minimal-light') return '#ffffff';
  if (themeMode === 'telegram-blue') return '#17212b';
  return '#0f172a';
}

function normalizeHexColor(raw: string | null | undefined, fallback = '#0f172a'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  const shortMatch = trimmed.match(/^#([0-9a-fA-F]{3})$/);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function isHexColorLight(hex: string): boolean {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  return luminance > 155;
}

/**
 * Keeps browser <meta name="theme-color"> and the Android APK edge-to-edge
 * system bar backdrop + icon brightness synchronized with the active theme.
 */
export function syncNativeSystemBars(hexColor: string, isLightOverride?: boolean): void {
  if (typeof document === 'undefined') return;
  const safeHex = normalizeHexColor(hexColor);
  const isLight = typeof isLightOverride === 'boolean' ? isLightOverride : isHexColorLight(safeHex);

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', safeHex);
  }

  try {
    window.AndroidTheme?.setSystemBarTheme?.(safeHex, isLight);
  } catch {
    // Ignore when running outside native APK WebView
  }
}
