/**
 * Browser-direct CPCB call via data.gov.in — used when no Supabase backend is configured.
 * Reads VITE_DATA_GOV_IN_API_KEY from the .env file.
 *
 * NOTE: data.gov.in does not send CORS headers, so this fetch is routed through a
 * lightweight CORS-anywhere proxy (api.allorigins.win). No data is stored by the proxy;
 * it only forwards the response.
 */
import { groupStations, nearestStations } from '../../../supabase/functions/_shared/cpcb-feed.ts';
import type { CpcbStation } from '../../../supabase/functions/_shared/cpcb-feed.ts';

const DATA_GOV_KEY = import.meta.env.VITE_DATA_GOV_IN_API_KEY as string | undefined;
const CPCB_URL = 'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';

/** True when a real key is present in the environment. */
export const cpcbDirectConfigured = !!DATA_GOV_KEY && !DATA_GOV_KEY.startsWith('PASTE_');

// Cache the full national snapshot (small, ~200 KB) for 10 minutes.
let cpcbCache: { at: number; value: Promise<CpcbStation[]> } | null = null;

async function fetchPageWithProxy(params: URLSearchParams) {
  const directUrl = `${CPCB_URL}?${params}`;
  const encoded = encodeURIComponent(directUrl);
  const candidates = [
    `/api/cpcb?${params}`,
    `https://api.allorigins.win/raw?url=${encoded}`,
  ];
  let lastErr: unknown;
  for (const proxyUrl of candidates) {
    try {
      const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(15_000) });
      const ct = res.headers.get('content-type') ?? '';
      if (!res.ok) throw new Error(`Upstream returned ${res.status}`);
      if (proxyUrl.startsWith('/') && !ct.includes('json')) {
        throw new Error('Local/Vercel proxy not available');
      }
      return await res.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('CPCB proxy request failed.');
}

async function fetchAllStations(): Promise<CpcbStation[]> {
  if (cpcbCache && Date.now() - cpcbCache.at < 10 * 60_000) return cpcbCache.value;

  const load = async () => {
    const rows: Record<string, unknown>[] = [];
    for (let page = 0, offset = 0; page < 25; page++) {
      const params = new URLSearchParams({
        'api-key': DATA_GOV_KEY!,
        format: 'json',
        limit: '1000',
        offset: String(offset),
      });
      const body = await fetchPageWithProxy(params);
      const records: Record<string, unknown>[] = Array.isArray(body?.records) ? body.records : [];
      rows.push(...records);
      offset += records.length;
      if (records.length === 0 || offset >= Number(body?.total ?? 0)) break;
    }
    if (rows.length === 0) throw new Error('The CPCB feed returned no rows.');
    return groupStations(rows);
  };

  cpcbCache = { at: Date.now(), value: load() };
  cpcbCache.value.catch(() => { cpcbCache = null; });
  return cpcbCache.value;
}

/** Drop-in replacement for the Supabase `cpcb` dep, called directly from the browser. */
export async function cpcbDirect(lat: number, lon: number) {
  if (!DATA_GOV_KEY) return { configured: false, stations: [] as (CpcbStation & { distanceKm: number })[] };
  const all = await fetchAllStations();
  return { configured: true, stations: nearestStations(all, lat, lon, 60) };
}

/** Returns all CPCB stations across India for the all-India AQI map. */
export async function cpcbAllStationsDirect(): Promise<CpcbStation[]> {
  if (!DATA_GOV_KEY) return [];
  return fetchAllStations();
}

