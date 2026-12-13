import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { translate, type StringKey } from '../i18n';
import { SAMPLE_LOCATION } from '../services/sample';
import { supabase } from '../services/supabase';
import { emptyData, loadLocal, loadRemote, pushRemote, removeLocal, saveLocal, type UserData } from '../services/userData';
import type { Preferences } from '../types';
import { dayKey, uid } from '../utils/format';
import { DEFAULT_ANSWERS } from '../utils/indoor';
import { isMotionReduced, useOsReducedMotion } from '../utils/motion';

const DEMO_KEY = 'bw:demo';
const readDemo = () => {
  try {
    const q = new URLSearchParams(window.location.search).get('demo');
    if (q === '1') localStorage.setItem(DEMO_KEY, '1');
    if (q === '0') localStorage.removeItem(DEMO_KEY);
    return localStorage.getItem(DEMO_KEY) === '1' || q === '1';
  } catch {
    return false;
  }
};

function demoSeed(): UserData {
  const d = emptyData();
  const day = (n: number) => dayKey(new Date(Date.now() - n * 86_400_000).toISOString());
  return {
    ...d,
    preferences: { ...d.preferences, displayName: 'Demo user', audience: 'parent', activity: 'jogging', location: SAMPLE_LOCATION, onboarded: true },
    family: [
      { id: uid(), name: 'Sample parent', type: 'parent', activity: 'commuting', sensitivities: [] },
      { id: uid(), name: 'Sample child', type: 'child', activity: 'outdoor-play', sensitivities: ['asthma-lung'] },
      { id: uid(), name: 'Sample grandparent', type: 'senior', activity: 'walking', sensitivities: ['heart'] },
    ],
    activities: ([['metro', 'car', 12, 1, 0], ['walk', 'two-wheeler', 1.5, 1, 1], ['carpool', 'car', 16, 3, 2], ['bus', 'car', 9, 1, 4], ['cycle', 'auto', 4, 1, 5]] as const).map(
      ([mode, baseline, distanceKm, occupancy, ago]) => ({ id: uid(), date: day(ago), mode, baseline, distanceKm, occupancy, illustrative: true }),
    ),
    indoor: { ...DEFAULT_ANSWERS, road: 'near', incense: true },
    trips: [
      { id: uid(), label: 'School drop', time: '08:00', distanceKm: 1.8, usualMode: 'two-wheeler', flexible: false },
      { id: uid(), label: 'Office', time: '09:00', distanceKm: 11, usualMode: 'car', flexible: false },
      { id: uid(), label: 'Groceries', time: '18:00', distanceKm: 3, usualMode: 'two-wheeler', flexible: true },
    ],
  };
}

interface AppValue {
  data: UserData;
  prefs: Preferences;
  update: (change: (d: UserData) => Partial<UserData>) => void;
  setPrefs: (change: Partial<Preferences>) => void;
  t: (key: StringKey) => string;
  demo: boolean;
  setDemo: (on: boolean) => void;
  user: User | null;
  authReady: boolean;
  syncError: string | null;
  syncing: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<'signed-in' | 'confirm-email'>;
  signOut: () => Promise<void>;
  resetData: () => void;
}

const Ctx = createContext<AppValue | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [demo, setDemoState] = useState(readDemo);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const ns = demo ? 'demo' : (user?.id ?? 'guest');
  const [store, setStore] = useState(() => ({ ns: demo ? 'demo' : 'guest', data: loadLocal(demo ? 'demo' : 'guest') ?? (demo ? demoSeed() : emptyData()), ready: true }));
  const [syncError, setSyncError] = useState<string | null>(null);
  /** What the server is known to hold, used to send only changes. */
  const synced = useRef<UserData | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Switch data set when the account or demo mode changes.
  useEffect(() => {
    if (store.ns === ns) return;
    let cancelled = false;
    synced.current = null;
    setSyncError(null);
    const local = loadLocal(ns);
    if (ns === 'demo' || ns === 'guest') {
      setStore({ ns, data: local ?? (ns === 'demo' ? demoSeed() : emptyData()), ready: true });
      return;
    }
    setStore({ ns, data: local ?? emptyData(), ready: false });
    loadRemote(ns)
      .then((remote) => {
        if (cancelled) return;
        if (remote) {
          synced.current = remote;
          setStore({ ns, data: remote, ready: true });
        } else {
          // First sign-in: carry guest data into the new account.
          const guest = loadLocal('guest');
          const data = local ?? guest ?? emptyData();
          const signupName = String(user?.user_metadata?.display_name ?? '').slice(0, 40);
          if (!data.preferences.displayName && signupName) data.preferences = { ...data.preferences, displayName: signupName };
          setStore({ ns, data, ready: true });
          if (guest) removeLocal('guest');
        }
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setSyncError(`Could not load your saved data: ${e.message}`);
        setStore((s) => ({ ...s, ready: false }));
      });
    return () => { cancelled = true; };
  }, [ns]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist locally, then sync to the account.
  useEffect(() => {
    if (store.ns !== ns) return;
    saveLocal(store.ns, store.data);
    if (!store.ready || ns === 'demo' || ns === 'guest') return;
    const timer = setTimeout(() => {
      const snapshot = store.data;
      queue.current = queue.current.then(() =>
        pushRemote(ns, snapshot, synced.current)
          .then(() => { synced.current = snapshot; setSyncError(null); })
          .catch((e: Error) => setSyncError(`Changes are saved on this device but not synced: ${e.message}`)),
      );
    }, 800);
    return () => clearTimeout(timer);
  }, [store, ns]);

  const update = useCallback((change: (d: UserData) => Partial<UserData>) => {
    setStore((s) => ({ ...s, data: { ...s.data, ...change(s.data) } }));
  }, []);
  const setPrefs = useCallback((p: Partial<Preferences>) => update((d) => ({ preferences: { ...d.preferences, ...p } })), [update]);

  const setDemo = useCallback((on: boolean) => {
    try {
      if (on) localStorage.setItem(DEMO_KEY, '1');
      else localStorage.removeItem(DEMO_KEY);
      const url = new URL(window.location.href);
      if (url.searchParams.has('demo')) { url.searchParams.delete('demo'); window.history.replaceState(null, '', url); }
    } catch { /* ignore */ }
    setDemoState(on);
  }, []);

  const prefs = store.data.preferences;
  const osReduced = useOsReducedMotion();
  useEffect(() => {
    document.documentElement.classList.toggle('a11y', prefs.largeText);
    document.documentElement.classList.toggle('reduce-motion', isMotionReduced(prefs.reduceMotion, osReduced));
    document.documentElement.lang = prefs.language;
  }, [prefs.largeText, prefs.reduceMotion, prefs.language, osReduced]);

  const value = useMemo<AppValue>(
    () => ({
      data: store.data, prefs, update, setPrefs, demo, setDemo, user, authReady, syncError,
      // True until the data set for the current account has actually loaded.
      syncing: store.ns !== ns || (!store.ready && !syncError),
      t: (k) => translate(prefs.language, k),
      signIn: async (email, password) => {
        const { error } = await supabase!.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setDemo(false);
      },
      signUp: async (email, password, name) => {
        const { data, error } = await supabase!.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: `${window.location.origin}/onboarding` } });
        if (error) throw error;
        setDemo(false);
        return data.session ? 'signed-in' : 'confirm-email';
      },
      signOut: async () => {
        const id = user?.id;
        await queue.current;
        let saved = true;
        if (id && store.ready) saved = await pushRemote(id, store.data, synced.current).then(() => true, () => false);
        await supabase?.auth.signOut();
        // Keep the local copy only if it never reached the server.
        if (id && saved) removeLocal(id);
      },
      resetData: () => setStore((s) => ({ ...s, data: s.ns === 'demo' ? demoSeed() : emptyData() })),
    }),
    [store, ns, prefs, update, setPrefs, demo, setDemo, user, authReady, syncError],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
