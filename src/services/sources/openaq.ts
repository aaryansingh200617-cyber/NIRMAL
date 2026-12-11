/** OpenAQ v3 hourly station measurements. */
import type { AqiStandard, PollutantId, PollutantValue, SeriesPoint } from '../../types';
import { categoryFor } from '../../utils/aqi/categories';
import { CPCB_WINDOW, cpcbAqi, trailingAverage } from '../../utils/aqi/cpcb';
import { usPmSubIndex } from '../../utils/aqi/us';
import { crossCheck, rangeIssues, timestampIssue } from '../../utils/validation';
import type { Converted } from './cpcb';

export interface OpenAqSeries { parameter: string; units: string; hours: { time?: string; value: number | null }[] }
export interface OpenAqStation { id: number; name: string; latitude: number; longitude: number; lastUpdate: string | null }

const MOLAR: Partial<Record<PollutantId, number>> = { no2: 46.01, so2: 64.07, co: 28.01, o3: 48.0, nh3: 17.03 };
const SLOTS = 48;

/** Converts to µg/m³ (CO: mg/m³) at 25 °C. Returns null for unknown units. */
export function toAppUnit(id: PollutantId, value: number, units: string): number | null {
  const u = units.toLowerCase().replace('μ', 'µ');
  let ug: number;
  if (u === 'µg/m³' || u === 'µg/m3' || u === 'ug/m3') ug = value;
  else if (u === 'mg/m³' || u === 'mg/m3') ug = value * 1000;
  else if ((u === 'ppm' || u === 'ppb') && MOLAR[id]) ug = ((u === 'ppm' ? value * 1000 : value) * MOLAR[id]!) / 24.45;
  else return null;
  return id === 'co' ? ug / 1000 : ug;
}

export function openaqReading(
  station: OpenAqStation,
  distance: number,
  series: OpenAqSeries[],
  standard: AqiStandard,
  now = Date.now(),
): Converted & { series: SeriesPoint[] } {
  const none = (status: 'stale' | 'insufficient', message: string) => ({
    reading: null, problem: { status, message: `${station.name}: ${message}` }, series: [] as SeriesPoint[],
  });
  const times = series.flatMap((s) => s.hours.map((h) => Date.parse(h.time ?? ''))).filter((t) => Number.isFinite(t) && t <= now + 3_600_000);
  if (!times.length) return none('stale', 'no recent hourly data.');
  const end = Math.max(...times);
  const stale = timestampIssue(new Date(end).toISOString(), now);
  if (stale) return none('stale', stale);

  const grid: Partial<Record<PollutantId, (number | null)[]>> = {};
  const excluded: Partial<Record<PollutantId, number>> = {};
  const latestSuspect: Partial<Record<PollutantId, { value: number; issues: string[] }>> = {};
  for (const s of series) {
    const id = s.parameter as PollutantId;
    if (!(id in CPCB_WINDOW)) continue;
    const arr: (number | null)[] = grid[id] ?? Array(SLOTS).fill(null);
    for (const h of s.hours) {
      const t = Date.parse(h.time ?? '');
      const slot = SLOTS - 1 - Math.round((end - t) / 3_600_000);
      if (!Number.isFinite(slot) || slot < 0 || slot >= SLOTS || h.value == null) continue;
      const v = toAppUnit(id, h.value, s.units);
      if (v == null) continue;
      const issues = rangeIssues(id, v, id === 'co' ? 'mg/m³' : 'µg/m³');
      if (issues.length) {
        excluded[id] = (excluded[id] ?? 0) + 1;
        if (slot >= SLOTS - 3) latestSuspect[id] = { value: v, issues };
      } else arr[slot] = v;
    }
    grid[id] = arr;
  }

  const notes: string[] = [];
  const missing: PollutantId[] = [];
  let pollutants: PollutantValue[] = [];
  for (const id of Object.keys(CPCB_WINDOW) as PollutantId[]) {
    const arr = grid[id];
    const win = standard === 'us' ? { hours: 24, min: 16 } : CPCB_WINDOW[id];
    // Ignore a sensor that has stopped reporting even if its older hours would average.
    const recent = arr?.slice(-3).some((v) => v != null);
    const avg = arr && recent ? trailingAverage(arr, SLOTS - 1, win.hours, win.min) : null;
    const unit = id === 'co' ? 'mg/m³' : 'µg/m³';
    if (avg == null) {
      const bad = latestSuspect[id];
      if (bad) pollutants.push({ id, value: bad.value, unit, averaging: 'latest hour', quality: 'suspect', issues: bad.issues, subIndex: null });
      else {
        missing.push(id);
        if (arr?.some((v) => v != null)) notes.push(`${id.toUpperCase()}: fewer than ${win.min} recent hours, so no ${win.hours}-hour average.`);
      }
      continue;
    }
    const latest = [...arr!].reverse().find((v) => v != null) ?? undefined;
    pollutants.push({ id, value: avg, latest, unit, averaging: `${win.hours}-hour average`, quality: 'ok', issues: [], subIndex: null });
  }
  pollutants = crossCheck(pollutants);

  const usable = pollutants.filter((p) => p.quality === 'ok');
  let aqi: number | null = null;
  let dominant: PollutantId | null = null;
  let reason: string | null = null;
  if (standard === 'cpcb') {
    const r = cpcbAqi(Object.fromEntries(usable.map((p) => [p.id, p.value])));
    ({ aqi, dominant, reason } = r);
    pollutants = pollutants.map((p) => ({ ...p, subIndex: p.quality === 'ok' ? (r.subIndices[p.id] ?? null) : null }));
  } else {
    pollutants = pollutants.map((p) => ({
      ...p, subIndex: p.quality === 'ok' && (p.id === 'pm25' || p.id === 'pm10') ? usPmSubIndex(p.id, p.value) : null,
    }));
    const top = pollutants.filter((p) => p.subIndex != null).sort((a, b) => b.subIndex! - a.subIndex!)[0];
    if (top) { aqi = top.subIndex; dominant = top.id; } else reason = 'No 24-hour particulate average is available.';
    notes.push('US AQI here uses 24-hour PM2.5/PM10 averages only (not NowCast, no gases).');
  }
  if (aqi == null) return none('insufficient', reason ?? 'not enough data for an AQI.');
  const n = Object.values(excluded).reduce((a, b) => a + b, 0);
  if (n) notes.push(`${n} implausible hourly value(s) were excluded.`);

  const points: SeriesPoint[] = [];
  for (let i = 0; i < SLOTS; i++) {
    const at = (id: PollutantId) => grid[id]?.[i] ?? null;
    let hourly: number | null = null;
    if (standard === 'cpcb') {
      hourly = cpcbAqi(
        Object.fromEntries((Object.keys(grid) as PollutantId[]).map((id) => [id, trailingAverage(grid[id]!, i, CPCB_WINDOW[id].hours, CPCB_WINDOW[id].min)])),
      ).aqi;
    }
    const p: SeriesPoint = {
      time: new Date(end - (SLOTS - 1 - i) * 3_600_000).toISOString(), kind: 'openaq',
      pm25: at('pm25'), pm10: at('pm10'), o3: at('o3'), aqi: hourly,
    };
    if (p.pm25 != null || p.pm10 != null) points.push(p);
  }

  return {
    problem: null,
    series: points,
    reading: {
      sourceKind: 'openaq', sourceLabel: 'OpenAQ measurement',
      sourceDetail: 'Station measurements aggregated by OpenAQ from the original data provider.',
      stationId: String(station.id),
      stationName: station.name, distanceKm: distance, timestamp: new Date(end).toISOString(),
      standard, aqi, dominant, pollutants, missing, notes, category: categoryFor(aqi, standard), illustrative: false,
    },
  };
}
