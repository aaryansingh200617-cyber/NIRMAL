/**
 * PWA helpers: request classification, update prompt state, SW registration,
 * online/offline status hook, and install-prompt hook.
 */
import { useEffect, useState } from 'react';

export const NETWORK_ONLY_HOSTS = [
  'supabase.co',
  'open-meteo.com',
  'openaq.org',
  'data.gov.in',
  'overpass-api.de',
  'openstreetmap.org',
  'allorigins.win',
  'corsproxy.io',
  'generativelanguage.googleapis.com',
] as const;

export type RequestStrategy = 'network-only' | 'navigate' | 'cache-first';

/** Pure decision helper matching public/sw.js fetch routing. */
export function classifyRequest(
  urlString: string,
  mode: string = 'cors',
  method: string = 'GET',
  appOrigin: string = 'https://nirmal.vercel.app',
): RequestStrategy {
  if (method.toUpperCase() !== 'GET') return 'network-only';
  try {
    const u = new URL(urlString, appOrigin);
    if (u.pathname.startsWith('/api/')) return 'network-only';
    if (NETWORK_ONLY_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) {
      return 'network-only';
    }
    if (mode === 'navigate') return 'navigate';
    if (u.origin !== new URL(appOrigin).origin) return 'network-only';
    if (u.pathname.endsWith('.mp4')) return 'network-only';
    return 'cache-first';
  } catch {
    return 'network-only';
  }
}

export interface UpdatePromptState {
  updateAvailable: boolean;
  dismissed: boolean;
}

export type UpdatePromptAction =
  | { type: 'UPDATE_FOUND' }
  | { type: 'DISMISS' }
  | { type: 'APPLIED' };

export const initialUpdateState = (): UpdatePromptState => ({
  updateAvailable: false,
  dismissed: false,
});

export function reduceUpdatePrompt(
  state: UpdatePromptState,
  action: UpdatePromptAction,
): UpdatePromptState {
  switch (action.type) {
    case 'UPDATE_FOUND':
      return { updateAvailable: true, dismissed: false };
    case 'DISMISS':
      return { ...state, dismissed: true };
    case 'APPLIED':
      return { updateAvailable: false, dismissed: false };
  }
}

export const shouldShowUpdatePrompt = (s: UpdatePromptState) =>
  s.updateAvailable && !s.dismissed;

/* ----------------------------------------------------- browser integration -- */
let waitingWorker: ServiceWorker | null = null;
const updateListeners = new Set<() => void>();

export function subscribeSwUpdate(fn: () => void) {
  updateListeners.add(fn);
  return () => { updateListeners.delete(fn); };
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (reg.waiting) {
          waitingWorker = reg.waiting;
          updateListeners.forEach((fn) => fn());
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = nw;
              updateListeners.forEach((fn) => fn());
            }
          });
        });
      })
      .catch(() => { /* fail silently */ });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  });
}

export function applyServiceWorkerUpdate() {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  } else {
    window.location.reload();
  }
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let savedPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    savedPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    savedPrompt = null;
    promptListeners.forEach((fn) => fn());
  });
}

export function useInstallPrompt() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const cb = () => setTick((t) => t + 1);
    promptListeners.add(cb);
    return () => { promptListeners.delete(cb); };
  }, []);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true);

  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !isStandalone;

  const install = async () => {
    if (!savedPrompt) return;
    await savedPrompt.prompt();
    const res = await savedPrompt.userChoice;
    if (res.outcome === 'accepted') savedPrompt = null;
    promptListeners.forEach((fn) => fn());
  };

  return {
    canInstall: !!savedPrompt && !isStandalone,
    isIos,
    isStandalone,
    install,
  };
}
