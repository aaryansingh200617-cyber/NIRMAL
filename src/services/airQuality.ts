/**
 * Builds an environment snapshot using the source priority
 * CPCB → OpenAQ → Open-Meteo model. Every source that is skipped is recorded
 * with a reason, so nothing is ever substituted silently.
 */
import type { CpcbStation } from '../../supabase/functions/_shared/cpcb-feed.ts';
import type { AqiReading, AqiStandard, EnvironmentSnapshot, GeoLocation, SeriesPoint, SourceAttempt, StationSummary } from '../types';
import { distanceKm, isInIndia } from '../utils/geo';
import { cpcbReading } from './sources/cpcb';
import { cpcbDirect, cpcbDirectConfigured } from './sources/cpcbDirect';
import { fetchModel } from './sources/openMeteo';
import { openaqReading, type OpenAqSeries, type OpenAqStation } from './sources/openaq';
import { openaqDirect, openaqDirectConfigured } from './sources/openaqDirect';
import { invokeFunction, supabase } from './supabase';
import { getWeather } from './weather';

export const defaultStandard = (loc: GeoLocation): AqiStandard => (isInIndia(loc) ? 'cpcb' : 'us');
const MAX_STATION_KM = 25;

type CpcbResponse = { configured: boolean; stations: (CpcbStation & { distanceKm: number })[] };
type OpenAqResponse = { configured: boolean; stations: OpenAqStation[]; selected?: { id: number; series: OpenAqSeries[] } | null };

export interface SourceDeps {
  backend: boolean;
  cpcb: (lat: number, lon: number) => Promise<CpcbResponse>;
  openaq: (lat: number, lon: number, stationId?: string) => Promise<OpenAqResponse>;
  model: typeof fetchModel;
  weather: typeof getWeather;
}

const memo = new Map<string, { at: number; value: Promise<unknown> }>();
function cachedInvoke<T>(body: Record<string, unknown>, force = false): Promise<T> {
  const key = JSON.stringify(body);
  const hit = memo.get(key);
  if (!force && hit && Date.now() - hit.at < 10 * 60_000) return hit.value as Promise<T>;
  const value = invokeFunction<T>('env-data', body, 25_000);
  memo.set(key, { at: Date.now(), value });
  value.catch(() => memo.delete(key));
  return value;
}

const liveDeps = (force: boolean): SourceDeps => ({
  // Treat as "backend available" when either Supabase OR a direct API key is configured.
  backend: supabase !== null || openaqDirectConfigured || cpcbDirectConfigured,
  cpcb: (lat, lon) =>
    supabase !== null
      ? cachedInvoke({ source: 'cpcb', lat, lon }, force)
      : cpcbDirect(lat, lon),
  openaq: (lat, lon, stationId) =>
    supabase !== null
      ? cachedInvoke({ source: 'openaq', lat, lon, stationId }, force)
      : openaqDirect(lat, lon, stationId),
  model: fetchModel,
  weather: getWeather,
});

const message = (e: unknown) => (e instanceof Error ? e.message : 'Request failed.');
const NOT_CONFIGURED = 'Station data needs the backend and its API key (see README).';

export async function getSnapshot(
  location: GeoLocation,
  standard: AqiStandard,
  { force = false, deps }: { force?: boolean; deps?: SourceDeps } = {},
): Promise<EnvironmentSnapshot> {
  const d = deps ?? liveDeps(force);
  const { latitude: lat, longitude: lon } = location;
  const attempts: SourceAttempt[] = [];
  const errors: string[] = [];
  const stations: StationSummary[] = [];
  let reading: AqiReading | null = null;
  let stationSeries: SeriesPoint[] = [];

  const modelP = d.model(lat, lon, standard, force).catch((e) => {
    errors.push(`Air quality model: ${message(e)}`);
    return { reading: null, series: [] as SeriesPoint[] };
  });
  const weatherP = d.weather(lat, lon, force).catch((e) => {
    errors.push(`Weather: ${message(e)}`);
    return { current: null, hours: [] };
  });

  // 1. CPCB
  if (!isInIndia(location)) attempts.push({ source: 'cpcb', status: 'not-applicable', message: 'CPCB stations cover India only.' });
  else if (standard !== 'cpcb')
    attempts.push({ source: 'cpcb', status: 'unsupported', message: 'The CPCB feed publishes India sub-indices only, so it cannot be shown under this standard.' });
  else if (!d.backend) attempts.push({ source: 'cpcb', status: 'not-configured', message: NOT_CONFIGURED });
  else {
    try {
      const r = await d.cpcb(lat, lon);
      if (!r.configured) attempts.push({ source: 'cpcb', status: 'not-configured', message: NOT_CONFIGURED });
      else {
        let problem: SourceAttempt | null = null;
        for (const s of r.stations) {
          const c = cpcbReading(s);
          stations.push({ id: `cpcb:${s.id}`, name: s.station, source: 'cpcb', latitude: s.latitude, longitude: s.longitude, distanceKm: s.distanceKm, reading: c.reading });
          if (s.distanceKm > MAX_STATION_KM) continue;
          if (c.reading && !reading) reading = c.reading;
          else if (c.problem && !problem) problem = { source: 'cpcb', ...c.problem };
        }
        attempts.push(
          reading
            ? { source: 'cpcb', status: 'used', message: `${reading.stationName} (${reading.distanceKm} km away).` }
            : (problem ?? { source: 'cpcb', status: 'unavailable', message: `No CPCB station within ${MAX_STATION_KM} km.` }),
        );
      }
    } catch (e) {
      attempts.push({ source: 'cpcb', status: 'unavailable', message: message(e) });
    }
  }

  // 2. OpenAQ (also consulted for map markers only when CPCB already answered)
  if (!reading) {
    if (standard === 'eu') attempts.push({ source: 'openaq', status: 'unsupported', message: 'European AQI is only shown from the model source.' });
    else if (!d.backend) attempts.push({ source: 'openaq', status: 'not-configured', message: NOT_CONFIGURED });
    else {
      try {
        const r = await d.openaq(lat, lon);
        if (!r.configured) attempts.push({ source: 'openaq', status: 'not-configured', message: NOT_CONFIGURED });
        else {
          const chosen = r.selected ? r.stations.find((s) => s.id === r.selected!.id) : undefined;
          const converted = chosen
            ? openaqReading(chosen, Math.round(distanceKm(lat, lon, chosen.latitude, chosen.longitude) * 10) / 10, r.selected!.series, standard)
            : null;
          for (const s of r.stations) {
            stations.push({
              id: `openaq:${s.id}`, name: s.name, source: 'openaq', latitude: s.latitude, longitude: s.longitude,
              distanceKm: Math.round(distanceKm(lat, lon, s.latitude, s.longitude) * 10) / 10,
              reading: s.id === chosen?.id ? (converted?.reading ?? null) : null,
            });
          }
          if (converted?.reading) {
            reading = converted.reading;
            stationSeries = converted.series;
            attempts.push({ source: 'openaq', status: 'used', message: `${reading.stationName} (${reading.distanceKm} km away).` });
          } else {
            attempts.push(
              converted?.problem
                ? { source: 'openaq', ...converted.problem }
                : { source: 'openaq', status: 'unavailable', message: `No recently reporting station within ${MAX_STATION_KM} km.` },
            );
          }
        }
      } catch (e) {
        attempts.push({ source: 'openaq', status: 'unavailable', message: message(e) });
      }
    }
  }

  // 3. Model
  const [model, weather] = await Promise.all([modelP, weatherP]);
  if (!reading) {
    if (model.reading?.aqi != null) {
      reading = model.reading;
      attempts.push({ source: 'model', status: 'used', message: 'No usable station reading, so a model estimate is shown.' });
    } else {
      attempts.push({ source: 'model', status: 'unavailable', message: model.reading?.notes[0] ?? 'The model returned no current estimate.' });
    }
  }
  stations.sort((a, b) => a.distanceKm - b.distanceKm);

  const fetchedAt = new Date().toISOString();
  if (reading) reading = { ...reading, retrievedAt: fetchedAt };
  for (const st of stations) {
    if (st.reading) st.reading = { ...st.reading, retrievedAt: fetchedAt };
  }

  return {
    location, standard, reading, attempts, stations, stationSeries, errors,
    series: model.series, weather: weather.current, weatherHours: weather.hours,
    fetchedAt, illustrative: false,
  };
}

/** Latest hourly data for one OpenAQ station, for map clicks. */
export async function getOpenAqStation(station: StationSummary, location: GeoLocation, standard: AqiStandard) {
  const id = station.id.replace('openaq:', '');
  const r = await liveDeps(false).openaq(location.latitude, location.longitude, id);
  const s = r.stations.find((x) => String(x.id) === id);
  if (!s || !r.selected || String(r.selected.id) !== id) throw new Error('This station has no data available.');
  return openaqReading(s, station.distanceKm, r.selected.series, standard);
}

/* --------------------------------------------- last-known-good fallback --- */
const KEY = 'bw:last-snapshot';
export function saveSnapshot(s: EnvironmentSnapshot) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
export function loadSavedSnapshot(location: GeoLocation, standard: AqiStandard): EnvironmentSnapshot | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as EnvironmentSnapshot | null;
    if (!s?.reading || s.standard !== standard) return null;
    if (distanceKm(s.location.latitude, s.location.longitude, location.latitude, location.longitude) > 1) return null;
    return Date.now() - Date.parse(s.reading.timestamp) < 6 * 3_600_000 ? s : null;
  } catch {
    return null;
  }
}
