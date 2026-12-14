export const DRIVER_APP_SCHEME = 'dispatra-driver';
export const DRIVER_APP_FALLBACK_MS = 1200;

export const driverAppOrderUrl = (slug: string, orderId: string) =>
  `${DRIVER_APP_SCHEME}://order/${encodeURIComponent(orderId)}?company=${encodeURIComponent(slug)}`;

export const driverAppDownloadUrl = () =>
  (import.meta.env?.VITE_DRIVER_APP_DOWNLOAD_URL as string | undefined)?.trim() || null;

export interface DriverAppLaunchOptions {
  onOpened?: () => void;
  onNotInstalled: () => void;
  timeoutMs?: number;
  openUrl?: (href: string) => void;
}

const defaultOpenUrl = (href: string) => {
  const link = document.createElement('a');
  link.href = href;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
};

/**
 * Attempts to open the native Dispatra Driver app via its custom URL scheme.
 * If the browser tab remains visible after `timeoutMs`, calls `onNotInstalled`.
 * Returns a cleanup callback that cancels listeners and the fallback timer.
 */
export function launchDriverApp(
  url: string,
  { onOpened, onNotInstalled, timeoutMs = DRIVER_APP_FALLBACK_MS, openUrl = defaultOpenUrl }: DriverAppLaunchOptions,
): () => void {
  let settled = false;
  const finish = (opened: boolean) => {
    if (settled) return;
    settled = true;
    cleanup();
    if (opened) onOpened?.();
    else onNotInstalled();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') finish(true);
  };
  const onLeave = () => finish(true);
  const timer = window.setTimeout(() => finish(document.visibilityState === 'hidden'), timeoutMs);
  const cleanup = () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('blur', onLeave);
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('blur', onLeave);
  try {
    openUrl(url);
  } catch {
    finish(false);
  }
  return cleanup;
}

/** Injectable wrapper so tests can verify deep-link launch and fallback without JSDOM navigation warnings. */
export const driverAppLauncher = { launch: launchDriverApp };
