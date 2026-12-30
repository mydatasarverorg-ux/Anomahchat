interface AndroidDisplayBridge {
  isAvailable?: () => boolean;
  setGameLandscape?: (landscape: boolean) => void;
}

interface OrientLockable {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

function getAndroidDisplay(): AndroidDisplayBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as Window & { AndroidDisplay?: AndroidDisplayBridge }).AndroidDisplay;
}

export function hasNativeOrientationLock(): boolean {
  const bridge = getAndroidDisplay();
  return typeof bridge?.setGameLandscape === 'function';
}

export async function enterGameLandscape(requestWebFullscreen = true): Promise<boolean> {
  const bridge = getAndroidDisplay();
  if (typeof bridge?.setGameLandscape === 'function') {
    try {
      bridge.setGameLandscape(true);
      return true;
    } catch {
      // Fall through to web APIs
    }
  }

  let locked = false;
  if (typeof document !== 'undefined' && requestWebFullscreen) {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked outside a direct user gesture or in iframes
    }
  }

  if (typeof screen !== 'undefined') {
    try {
      const orient = (screen as Screen & { orientation?: OrientLockable }).orientation;
      if (orient?.lock) {
        await orient.lock('landscape');
        locked = true;
      }
    } catch {
      // Orientation lock is unsupported or denied on this browser/iframe
    }
  }

  return locked;
}

export async function exitGameLandscape(): Promise<void> {
  const bridge = getAndroidDisplay();
  if (typeof bridge?.setGameLandscape === 'function') {
    try {
      bridge.setGameLandscape(false);
    } catch {
      // Ignore native bridge error
    }
  }

  if (typeof screen !== 'undefined') {
    try {
      const orient = (screen as Screen & { orientation?: OrientLockable }).orientation;
      orient?.unlock?.();
    } catch {
      // Ignore unlock error
    }
  }

  if (typeof document !== 'undefined') {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit error
    }
  }
}
