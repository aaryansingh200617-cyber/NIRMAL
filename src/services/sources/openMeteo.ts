/** Open-Meteo Air Quality API: modelled estimates and forecasts (CAMS). */
import type { AqiReading, AqiStandard, PollutantId, PollutantValue, SeriesPoint } from '../../types';
import { categoryFor } from '../../utils/aqi/categories';
import { CPCB_WINDOW, cpcbAqi, trailingAverage } from '../../utils/aqi/cpcb';
import { crossCheck, rangeIssues } from '../../utils/validation';
import { fetchJson } from '../http';
import { iso } from '../weather';

const VARS: Partial<Record<PollutantId, string>> = {
  pm25: 'pm2_5', pm10: 'pm10', no2: 'nitrogen_dioxide', so2: 'sulphur_dioxide',
  co: 'carbon_monoxide', o3: 'ozone', nh3: 'ammonia',
};
const INDEX_SUBS: Partial<Record<PollutantId, string>> = {
  pm25: 'pm2_5', pm10: 'pm10', no2: 'nitrogen_dioxide', so2: 'sulphur_dioxide', co: 'carbon_monoxide', o3: 'ozone',
};
export const MODEL_DETAIL =
  'Open-Meteo with Copernicus CAMS data. A model estimate on a grid of about 45 km (about 11 km in Europe), not a street-level measurement.';

export interface ModelResponse {
  hourly?: { time: number[] } & Record<string, (number | null)[] | number[]>;
}

export function modelUrl(lat: number, lon: number): string {
  const subs = (prefix: string, skip: string[] = []) =>
    Object.values(INDEX_SUBS).filter((v) => !skip.includes(v!)).map((v) => `${prefix}_${v}`);
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: [
      ...Object.values(VARS), 'us_aqi', ...subs('us_aqi'), 'european_aqi', ...subs('european_aqi', ['carbon_monoxide']),
    ].join(','),
    past_days: '8',
    forecast_days: '5',
    timeformat: 'unixtime',
    timezone: 'auto',
  });
  return `https://air-quality-api.open-meteo.com/v1/air-quality?${q}`;
}

export function parseModel(r: ModelResponse, standard: AqiStandard, now = Date.now()): { reading: AqiReading | null; series: SeriesPoint[] } {
  const h = r.hourly;
  if (!h?.time?.length) return { reading: null, series: [] };
  const col = (name: string) => (h[name] as (number | null)[] | undefined) ?? [];
  // Concentrations in app units (CO converted from µg/m³ to mg/m³).
  const data = Object.fromEntries(
    (Object.entries(VARS) as [PollutantId, string][]).map(([id, name]) => [
      id,
      col(name).map((v) => (v == null || v < 0 ? null : id === 'co' ? v / 1000 : v)),
    ]),
  ) as Record<PollutantId, (number | null)[]>;

  const averagesAt = (i: number) =>
    Object.fromEntries(
      (Object.keys(data) as PollutantId[]).map((id) => [id, trailingAverage(data[id], i, CPCB_WINDOW[id].hours, CPCB_WINDOW[id].min)]),
    ) as Record<PollutantId, number | null>;
  const aqiAt = (i: number) =>
    standard === 'cpcb' ? cpcbAqi(averagesAt(i)).aqi : (col(standard === 'us' ? 'us_aqi' : 'european_aqi')[i] ?? null);

  let nowIndex = -1;
  for (let i = 0; i < h.time.length; i++) if (h.time[i]! * 1000 <= now) nowIndex = i;

  const from = now - 7 * 86_400_000;
  const series: SeriesPoint[] = [];
  h.time.forEach((t, i) => {
    if (t * 1000 < from) return;
    const aqi = aqiAt(i);
    const point: SeriesPoint = {
      time: iso(t),
      kind: i <= nowIndex ? 'model' : 'forecast',
      pm25: data.pm25[i] ?? null,
      pm10: data.pm10[i] ?? null,
      o3: data.o3[i] ?? null,
      aqi: aqi == null ? null : Math.round(aqi),
    };
    if (point.pm25 != null || point.pm10 != null || point.aqi != null) series.push(point);
  });

  // The current estimate must be recent; never present old model output as "now".
  if (nowIndex < 0 || now - h.time[nowIndex]! * 1000 > 3 * 3_600_000) return { reading: null, series };

  const avg = averagesAt(nowIndex);
  const cp = cpcbAqi(avg);
  const prefix = standard === 'us' ? 'us_aqi' : 'european_aqi';
  const missing: PollutantId[] = [];
  let pollutants: PollutantValue[] = [];
  for (const id of Object.keys(VARS) as PollutantId[]) {
    const latest = data[id][nowIndex] ?? null;
    const value = standard === 'cpcb' ? avg[id] : latest;
    if (value == null) {
      missing.push(id);
      continue;
    }
    const unit = id === 'co' ? 'mg/m³' : 'µg/m³';
    const issues = rangeIssues(id, value, unit);
    const sub =
      standard === 'cpcb' ? (cp.subIndices[id] ?? null) : INDEX_SUBS[id] ? (col(`${prefix}_${INDEX_SUBS[id]}`)[nowIndex] ?? null) : null;
    pollutants.push({
      id, value, unit, issues,
      latest: standard === 'cpcb' && latest != null ? latest : undefined,
      averaging: standard === 'cpcb' ? `${CPCB_WINDOW[id].hours}-hour average` : 'current hour',
      quality: issues.length ? 'suspect' : 'ok',
      subIndex: issues.length || sub == null ? null : Math.round(sub),
    });
  }
  pollutants = crossCheck(pollutants);
  const notes: string[] = [];
  let aqi: number | null;
  let dominant: PollutantId | null = null;
  if (standard === 'cpcb') {
    const clean = cpcbAqi(Object.fromEntries(pollutants.filter((p) => p.quality === 'ok').map((p) => [p.id, p.value])));
    aqi = clean.aqi;
    dominant = clean.dominant;
    if (clean.reason) notes.push(clean.reason);
    notes.push('Official CPCB method applied to modelled concentrations, not to station measurements.');
  } else {
    const raw = col(prefix)[nowIndex];
    aqi = raw == null ? null : Math.round(raw);
    dominant = pollutants.filter((p) => p.subIndex != null).sort((a, b) => b.subIndex! - a.subIndex!)[0]?.id ?? null;
    notes.push('Index value as calculated by Open-Meteo.');
    if (aqi == null) notes.push('The model returned no index value for this hour.');
  }
  return {
    series,
    reading: {
      sourceKind: 'model',
      sourceLabel: 'Model estimate',
      sourceDetail: MODEL_DETAIL,
      timestamp: iso(h.time[nowIndex]!),
      standard, aqi, dominant, pollutants, missing, notes,
      category: aqi == null ? null : categoryFor(aqi, standard),
      illustrative: false,
    },
  };
}

export async function fetchModel(lat: number, lon: number, standard: AqiStandard, force = false) {
  return parseModel(await fetchJson<ModelResponse>(modelUrl(lat, lon), { force }), standard);
}
