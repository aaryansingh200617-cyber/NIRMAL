// Server-side proxy for the keyed station APIs (CPCB via data.gov.in, OpenAQ v3).
import { groupStations, nearestStations, type CpcbStation } from '../_shared/cpcb-feed.ts';
import { corsHeaders, json, originAllowed, rateLimited } from '../_shared/http.ts';

const CPCB_KEY = Deno.env.get('DATA_GOV_IN_API_KEY');
const OPENAQ_KEY = Deno.env.get('OPENAQ_API_KEY');
const CPCB_URL = 'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';

const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function getJson(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Upstream returned ${res.status}`);
  return res.json();
}

/** The whole national snapshot is small enough to page through and cache. */
const cpcbSnapshot = () =>
  cached<CpcbStation[]>('cpcb', 10 * 60_000, async () => {
    const rows: Record<string, unknown>[] = [];
    for (let page = 0, offset = 0; page < 25; page++) {
      const q = new URLSearchParams({ 'api-key': CPCB_KEY!, format: 'json', limit: '1000', offset: String(offset) });
      const body = await getJson(`${CPCB_URL}?${q}`);
      const records = Array.isArray(body?.records) ? body.records : [];
      rows.push(...records);
      offset += records.length;
      if (records.length === 0 || offset >= Number(body?.total ?? 0)) break;
    }
    if (rows.length === 0) throw new Error('The CPCB feed returned no rows.');
    return groupStations(rows);
  });

const openaq = (path: string) => getJson(`https://api.openaq.org/v3${path}`, { 'X-API-Key': OPENAQ_KEY! });

const WANTED = new Set(['pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'nh3']);
// deno-lint-ignore no-explicit-any
type Any = any;

async function openaqStations(lat: number, lon: number) {
  const key = `locs:${lat.toFixed(2)},${lon.toFixed(2)}`;
  return cached(key, 15 * 60_000, async () => {
    const body = await openaq(`/locations?coordinates=${lat.toFixed(4)},${lon.toFixed(4)}&radius=25000&limit=100`);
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

/** Last 48 hourly values per sensor; one request per pollutant, cached. */
async function openaqHours(sensors: { id: number; parameter: string; units: string }[]) {
  const unique = [...new Map(sensors.map((s) => [s.parameter, s])).values()].slice(0, 7);
  const from = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - 48 * 3_600_000).toISOString();
  return Promise.all(
    unique.map((s) =>
      cached(`hours:${s.id}`, 15 * 60_000, async () => {
        const body = await openaq(`/sensors/${s.id}/hours?datetime_from=${from}&limit=100`);
        return {
          parameter: s.parameter,
          units: s.units,
          hours: (body.results ?? []).map((h: Any) => ({ time: h.period?.datetimeTo?.utc, value: h.value })),
        };
      }),
    ),
  );
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'Use POST.' }, 405);
  if (!originAllowed(req)) return json(req, { error: 'Origin not allowed.' }, 403);
  if (rateLimited(req, 30)) return json(req, { error: 'Too many requests. Wait a minute.' }, 429);

  try {
    const { source, lat, lon, stationId } = await req.json();
    const valid = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    if (!valid) return json(req, { error: 'lat and lon are required.' }, 400);

    if (source === 'cpcb') {
      if (!CPCB_KEY) return json(req, { configured: false, stations: [] });
      return json(req, { configured: true, stations: nearestStations(await cpcbSnapshot(), lat, lon, 60) });
    }

    if (source === 'openaq') {
      if (!OPENAQ_KEY) return json(req, { configured: false, stations: [] });
      const stations = (await openaqStations(lat, lon)) as Any[];
      const dist = (s: Any) => Math.hypot(s.latitude - lat, (s.longitude - lon) * Math.cos((lat * Math.PI) / 180));
      const sorted = [...stations].sort((a, b) => dist(a) - dist(b)).slice(0, 25);
      // A specific station when asked, else the nearest recently reporting PM station.
      const fresh = (s: Any) => s.lastUpdate && Date.now() - Date.parse(s.lastUpdate) < 3 * 3_600_000;
      const chosen = stationId
        ? sorted.find((s) => String(s.id) === String(stationId))
        : sorted.find((s) => fresh(s) && s.sensors.some((x: Any) => x.parameter === 'pm25' || x.parameter === 'pm10'));
      const series = chosen ? await openaqHours(chosen.sensors) : [];
      return json(req, {
        configured: true,
        stations: sorted.map(({ sensors: _s, ...s }) => s),
        selected: chosen ? { id: chosen.id, series } : null,
      });
    }
    return json(req, { error: 'Unknown source.' }, 400);
  } catch (e) {
    console.error(e);
    return json(req, { error: e instanceof Error ? e.message : 'Data request failed.' }, 502);
  }
});
