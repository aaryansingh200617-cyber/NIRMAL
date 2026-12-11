import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { defaultStandard, getSnapshot, loadSavedSnapshot, saveSnapshot } from '../services/airQuality';
import { clearHttpCache } from '../services/http';
import { showNotification, thresholdAlert } from '../services/notifications';
import { SAMPLE_LOCATION, sampleSnapshot } from '../services/sample';
import type { AqiStandard, EnvironmentSnapshot, GeoLocation } from '../types';
import { useApp } from './AppContext';

interface EnvValue {
  location: GeoLocation | null;
  setLocation: (l: GeoLocation) => void;
  standard: AqiStandard;
  snapshot: EnvironmentSnapshot | null;
  loading: boolean;
  notice: string | null;
  refresh: () => void;
}
const Ctx = createContext<EnvValue | null>(null);
export const useEnvironment = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useEnvironment must be used inside EnvironmentProvider');
  return v;
};

export function EnvironmentProvider({ children }: { children: ReactNode }) {
  const { prefs, setPrefs, demo, setDemo, data, update, syncing } = useApp();
  const location = demo ? SAMPLE_LOCATION : prefs.location;
  const standard = prefs.standard ?? (location ? defaultStandard(location) : 'cpcb');
  const [state, setState] = useState<{ key: string; snapshot: EnvironmentSnapshot | null; loading: boolean; notice: string | null }>({ key: '', snapshot: null, loading: false, notice: null });
  const [tick, setTick] = useState({ n: 0, force: false });
  const request = useRef(0);
  const key = location ? `${demo}|${location.latitude},${location.longitude}|${standard}` : '';

  useEffect(() => {
    const id = ++request.current;
    if (!location) {
      setState({ key: '', snapshot: null, loading: false, notice: null });
      return;
    }
    if (demo) {
      setState({ key, snapshot: sampleSnapshot(standard), loading: false, notice: null });
      return;
    }
    // Keep showing the same place while refreshing; never show another place's data.
    setState((s) => ({ key, snapshot: s.key === key ? s.snapshot : null, loading: true, notice: null }));
    getSnapshot(location, standard, { force: tick.force }).then((snapshot) => {
      if (id !== request.current) return;
      if (snapshot.reading) {
        saveSnapshot(snapshot);
        setState({ key, snapshot, loading: false, notice: null });
        return;
      }
      const saved = loadSavedSnapshot(location, standard);
      const markedSaved = saved
        ? {
            ...saved,
            reading: saved.reading ? { ...saved.reading, fromSavedFallback: true } : null,
          }
        : null;
      setState({
        key, loading: false,
        snapshot: markedSaved ?? snapshot,
        notice: markedSaved ? 'Live data could not be loaded. Showing the last saved reading; check its timestamp.' : null,
      });
    }).catch((e: Error) => {
      if (id === request.current) setState({ key, snapshot: null, loading: false, notice: e.message });
    });
  }, [key, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && setTick((t) => ({ n: t.n + 1, force: false })), 15 * 60_000);
    return () => clearInterval(timer);
  }, []);

  const snapshot = state.key === key ? state.snapshot : null;

  useEffect(() => {
    if (!snapshot || syncing) return;
    const alert = thresholdAlert(snapshot, prefs, data.alerts);
    if (alert) {
      update((d) => ({ alerts: [...d.alerts, alert].slice(-50) }));
      showNotification(alert);
    }
  }, [snapshot, prefs.alertsEnabled, prefs.alertThreshold, syncing]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLocation = useCallback((l: GeoLocation) => {
    if (demo) {
      // Choosing a real place leaves demo mode so sample numbers are never shown for it.
      setDemo(false);
      setTimeout(() => setPrefs({ location: l }), 0);
    } else setPrefs({ location: l });
  }, [demo, setDemo, setPrefs]);

  const refresh = useCallback(() => { clearHttpCache(); setTick((t) => ({ n: t.n + 1, force: true })); }, []);

  const value = useMemo(
    () => ({ location, setLocation, standard, snapshot, loading: state.loading || (!!key && state.key !== key), notice: state.notice, refresh }),
    [location, setLocation, standard, snapshot, state, key, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
