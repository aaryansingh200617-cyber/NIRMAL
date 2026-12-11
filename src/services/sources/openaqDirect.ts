/**
 * Browser-direct OpenAQ v3 calls — used when no Supabase backend is configured.
 * Reads VITE_OPENAQ_API_KEY from the .env file.
 */
import type { OpenAqSeries, OpenAqStation } from './openaq';

const OPENAQ_KEY = import.meta.env.VITE_OPENAQ_API_KEY as string | undefined;
const BASE = 'https://api.openaq.org/v3';
const WANTED = new Set(['pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'nh3']);

/** True when a real key is present in the environment. */
export const openaqDirectConfigured = !!OPENAQ_KEY && !OPENAQ_KEY.startsWith('PASTE_');

// Simple in-memory cache (mirrors the Supabase edge-function cache).
const memo = new Map<string, { at: number; value: Promise<unknown> }>();
function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  memo.set(key, { at: Date.now(), value });
  value.catch(() => memo.delete(key));
  return value;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

async function getJson(path: string) {
  const headers: Record<string, string> = OPENAQ_KEY ? { 'X-API-Key': OPENAQ_KEY } : {};
  const candidates = [`/api/openaq${path}`, `${BASE}${path}`];
  let lastErr: unknown;
  for (const url of candidates) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
      const ct = res.headers.get('content-type') ?? '';
      if (url.startsWith('/') && !ct.includes('json')) continue;
      if (res.status === 401) throw new Error('OpenAQ API key was rejected (401).');
      if (!res.ok) throw new Error(`OpenAQ returned ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (e instanceof Error && e.message.includes('401')) throw e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('OpenAQ request failed.');
}

async function fetchStations(lat: number, lon: number) {
  return cached(`locs:${lat.toFixed(2)},${lon.toFixed(2)}`, 15 * 60_000, async () => {
    const body = await getJson(
      `/locations?coordinates=${lat.toFixed(4)},${lon.toFixed(4)}&radius=25000&limit=100`,
    );
    return (body.results ?? [])
      .map((l: Any) => ({
        id: l.id,
        name: l.name ?? `Station ${l.id}`,
        latitude: l.coordinates?.latitude,
        longitude: l.coordinates?.longitude,
        lastUpdate: l.datetimeLast?.utc ?? null,
        sensors: (l.sensors ?? [])
          .filter((s: Any) => WANTED.has(s.parameter?.name))
          .map((s: Any) => ({ id: s.id, parameter: s.parameter.name, units: s.parameter.units })),
      }))
      .filter((s: Any) => typeof s.latitude === 'number' && s.sensors.length > 0);
  });
}

async function fetchHours(sensors: { id: number; parameter: string; units: string }[]): Promise<OpenAqSeries[]> {
  const unique = [...new Map(sensors.map((s) => [s.parameter, s])).values()].slice(0, 7);
  const from = new Date(
    Math.floor(Date.now() / 3_600_000) * 3_600_000 - 48 * 3_600_000,
  ).toISOString();
  return Promise.all(
    unique.map((s) =>
      cached(`hours:${s.id}`, 15 * 60_000, async () => {
        const body = await getJson(`/sensors/${s.id}/hours?datetime_from=${from}&limit=100`);
        return {
          parameter: s.parameter,
          units: s.units,
          hours: (body.results ?? []).map((h: Any) => ({
            time: h.period?.datetimeTo?.utc,
            value: h.value,
          })),
        } satisfies OpenAqSeries;
      }),
    ),
  );
}

/** Drop-in replacement for the Supabase `openaq` dep, called directly from the browser. */
export async function openaqDirect(lat: number, lon: number, stationId?: string) {
  if (!OPENAQ_KEY) return { configured: false, stations: [] as OpenAqStation[] };

  const allStations = (await fetchStations(lat, lon)) as (OpenAqStation & { sensors: Any[] })[];
  const dist = (s: Any) =>
    Math.hypot(s.latitude - lat, (s.longitude - lon) * Math.cos((lat * Math.PI) / 180));
  const sorted = [...allStations].sort((a, b) => dist(a) - dist(b)).slice(0, 25);

  const fresh = (s: Any) =>
    s.lastUpdate && Date.now() - Date.parse(s.lastUpdate) < 3 * 3_600_000;
  const chosen = stationId
    ? sorted.find((s) => String(s.id) === String(stationId))
    : sorted.find(
        (s) =>
          fresh(s) &&
          s.sensors.some((x: Any) => x.parameter === 'pm25' || x.parameter === 'pm10'),
      );

  const series = chosen ? await fetchHours(chosen.sensors) : [];

  return {
    configured: true,
    stations: sorted.map(({ sensors: _s, ...s }) => s) as OpenAqStation[],
    selected: chosen ? { id: chosen.id, series } : null,
  };
}

