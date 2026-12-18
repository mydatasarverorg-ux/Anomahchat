import { Capacitor } from '@capacitor/core';

export const APP_VERSION = {
  versionName: 'MA019',
  versionCode: 119,
  channel: 'Stable',
  buildDate: '2026-12-18',
};

/**
 * Returns true if remoteVersion is strictly higher than current client version.
 * Supports both numeric versionCode and semver versionName comparison.
 */
export function isUpdateAvailable(
  remote: number | { versionCode?: number; versionName?: string } | null | undefined
): boolean {
  if (!remote) return false;

  let remoteCode: number | undefined;
  let remoteName: string | undefined;

  if (typeof remote === 'number') {
    remoteCode = remote;
  } else if (typeof remote === 'object') {
    remoteCode = typeof remote.versionCode === 'number' ? remote.versionCode : Number(remote.versionCode);
    remoteName = typeof remote.versionName === 'string' ? remote.versionName : undefined;
  }

  // Compare versionName only when both remote and local share compatible formats
  if (remoteName && typeof remoteName === 'string') {
    const rTrim = remoteName.trim();
    const cTrim = APP_VERSION.versionName.trim();
    const semverRe = /^v?(\d+)\.(\d+)(?:\.(\d+))?/i;
    const prefixCodeRe = /^([a-zA-Z]+)[-_ ]?(\d+)$/;

    const rSemver = rTrim.match(semverRe);
    const cSemver = cTrim.match(semverRe);

    if (rSemver && cSemver) {
      const rParts = [parseInt(rSemver[1], 10) || 0, parseInt(rSemver[2], 10) || 0, parseInt(rSemver[3] || '0', 10) || 0];
      const cParts = [parseInt(cSemver[1], 10) || 0, parseInt(cSemver[2], 10) || 0, parseInt(cSemver[3] || '0', 10) || 0];
      for (let i = 0; i < 3; i++) {
        if (rParts[i] > cParts[i]) return true;
        if (rParts[i] < cParts[i]) return false;
      }
    } else {
      const rPref = rTrim.match(prefixCodeRe);
      const cPref = cTrim.match(prefixCodeRe);
      if (rPref && cPref && rPref[1].toUpperCase() === cPref[1].toUpperCase()) {
        const rNum = parseInt(rPref[2], 10) || 0;
        const cNum = parseInt(cPref[2], 10) || 0;
        if (rNum > cNum) return true;
        if (rNum < cNum) return false;
      }
      // Mixed formats (e.g., MA018 vs 1.0.19): fall through to numeric versionCode comparison
    }
  }

  // Fallback / same-versionName build bump via numeric versionCode
  if (remoteCode !== undefined && !isNaN(remoteCode)) {
    return remoteCode > APP_VERSION.versionCode;
  }

  return false;
}

/**
 * Checks if current runtime is a Native Android APK (Capacitor / Android WebView wrapper)
 */
export function isNativeApkApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if ((window as unknown as { AndroidUpdater?: unknown })?.AndroidUpdater) return true;
    if (Capacitor.isNativePlatform()) return true;
    if ((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })?.Capacitor?.isNativePlatform?.()) return true;
    if (window.location.protocol === 'capacitor:' || window.location.protocol === 'ionic:') return true;
    const ua = window.navigator.userAgent.toLowerCase();
    if (ua.includes('capacitor') || ua.includes('wv') || ua.includes('anomahchatapk')) return true;
    if (window.location.search.includes('platform=apk')) return true;
  } catch {
    return false;
  }
  return false;
}

/**
 * Checks if current runtime is a Progressive Web App (PWA) or standard browser
 */
export function isPwaOrWeb(): boolean {
  return !isNativeApkApp();
}
