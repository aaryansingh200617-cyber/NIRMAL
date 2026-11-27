import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';
import { defaultStandard, getSnapshot } from '../services/airQuality';
import type { AqiReading, GeoLocation } from '../types';

export const placeKey = (l: GeoLocation) => `${l.latitude},${l.longitude}`;
export interface ComparedPlace { location: GeoLocation; reading: AqiReading | null; status: 'loading' | 'ready' | 'error' }

/** Fetches readings for the saved comparison places, all in one standard. */
export function useComparison() {
  const { prefs, demo } = useApp();
  const { standard } = useEnvironment();
  const { location: current } = useEnvironment();
  // The selected place already has its own row and marker.
  const places = demo ? [] : prefs.comparePlaces.filter((p) => !current || placeKey(p) !== placeKey(current));
  const [results, setResults] = useState<Record<string, ComparedPlace>>({});
  const signature = places.map(placeKey).join('|') + standard;
  useEffect(() => {
    let live = true;
    setResults({});
    for (const location of places) {
      const k = placeKey(location);
      getSnapshot(location, prefs.standard ?? standard ?? defaultStandard(location))
        .then((s) => live && setResults((r) => ({ ...r, [k]: { location, reading: s.reading, status: 'ready' } })))
        .catch(() => live && setResults((r) => ({ ...r, [k]: { location, reading: null, status: 'error' } })));
    }
    return () => { live = false; };
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  return places.map((location) => results[placeKey(location)] ?? { location, reading: null, status: 'loading' as const });
}
