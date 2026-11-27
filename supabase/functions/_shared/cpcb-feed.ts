/** Normalises rows of the data.gov.in "Real time Air Quality Index" resource. */
export interface CpcbStation {
  id: string;
  station: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  /** ISO 8601, converted from the feed's IST timestamp. */
  lastUpdate: string | null;
  pollutants: { id: string; avg: number | null; min: number | null; max: number | null }[];
}

type Row = Record<string, unknown>;

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || !/^-?\d+(\.\d+)?$/.test(v.trim())) return null; // "NA", "" ...
  return Number(v);
};

/** "27-11-2026 07:00:00" (IST) to ISO. */
export function parseIstTimestamp(v: unknown): string | null {
  const m = typeof v === 'string' ? v.match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/) : null;
  if (!m) return null;
  const [, d, mo, y, h, mi, s = '00'] = m;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}+05:30`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const POLLUTANT_IDS: Record<string, string> = {
  'PM2.5': 'pm25', PM10: 'pm10', NO2: 'no2', SO2: 'so2', CO: 'co', OZONE: 'o3', O3: 'o3', NH3: 'nh3',
};

export function groupStations(rows: Row[]): CpcbStation[] {
  const map = new Map<string, CpcbStation>();
  for (const r of rows) {
    const station = String(r.station ?? '').trim();
    const latitude = num(r.latitude);
    const longitude = num(r.longitude);
    const id = POLLUTANT_IDS[String(r.pollutant_id ?? '').trim().toUpperCase()];
    if (!station || latitude == null || longitude == null || !id) continue;
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
    let s = map.get(station);
    if (!s) {
      s = {
        id: station, station, city: String(r.city ?? ''), state: String(r.state ?? '').replace(/_/g, ' '),
        latitude, longitude, lastUpdate: parseIstTimestamp(r.last_update), pollutants: [],
      };
      map.set(station, s);
    }
    s.pollutants.push({
      id,
      avg: num(r.avg_value ?? r.pollutant_avg),
      min: num(r.min_value ?? r.pollutant_min),
      max: num(r.max_value ?? r.pollutant_max),
    });
  }
  return [...map.values()];
}

const km = (aLat: number, aLon: number, bLat: number, bLon: number) => {
  const r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function nearestStations(all: CpcbStation[], lat: number, lon: number, radiusKm: number, limit = 25) {
  return all
    .map((s) => ({ ...s, distanceKm: Math.round(km(lat, lon, s.latitude, s.longitude) * 10) / 10 }))
    .filter((s) => s.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
