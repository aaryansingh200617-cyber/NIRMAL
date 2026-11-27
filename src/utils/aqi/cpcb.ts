/**
 * India National Air Quality Index (CPCB, 2014).
 *   Ip = (IHi - ILo) / (BHi - BLo) * (Cp - BLo) + ILo
 * AQI = highest sub-index, reported only when at least three pollutants are
 * available and at least one of them is PM2.5 or PM10.
 * Concentrations are 24-hour averages (8-hour for CO and O3). µg/m³, CO mg/m³.
 */
import type { PollutantId } from '../../types';

type Row = readonly [bLo: number, bHi: number, iLo: number, iHi: number];
const I = [[0, 50], [51, 100], [101, 200], [201, 300], [301, 400]] as const;
const table = (ranges: ReadonlyArray<readonly [number, number]>): Row[] =>
  ranges.map(([lo, hi], i) => [lo, hi, I[i]![0], I[i]![1]]);

export const CPCB_BREAKPOINTS: Record<PollutantId, Row[]> = {
  pm25: table([[0, 30], [31, 60], [61, 90], [91, 120], [121, 250]]),
  pm10: table([[0, 50], [51, 100], [101, 250], [251, 350], [351, 430]]),
  no2: table([[0, 40], [41, 80], [81, 180], [181, 280], [281, 400]]),
  so2: table([[0, 40], [41, 80], [81, 380], [381, 800], [801, 1600]]),
  co: table([[0, 1.0], [1.1, 2.0], [2.1, 10], [10.1, 17], [17.1, 34]]),
  o3: table([[0, 50], [51, 100], [101, 168], [169, 208], [209, 748]]),
  nh3: table([[0, 200], [201, 400], [401, 800], [801, 1200], [1201, 1800]]),
};

/**
 * The "Severe" band has no published upper breakpoint. Like common CPCB
 * calculator implementations we extend it by this concentration span to reach
 * 500, and cap there.
 */
const SEVERE_SPAN: Record<PollutantId, number> = {
  pm25: 130, pm10: 80, no2: 120, so2: 800, co: 17, o3: 539, nh3: 600,
};

const decimals = (p: PollutantId) => (p === 'co' ? 1 : 0);
const roundTo = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function cpcbSubIndex(pollutant: PollutantId, concentration: number): number | null {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  const c = roundTo(concentration, decimals(pollutant));
  const rows = CPCB_BREAKPOINTS[pollutant];
  for (const [bLo, bHi, iLo, iHi] of rows) {
    if (c <= bHi) return Math.round(((iHi - iLo) / (bHi - bLo)) * (Math.max(c, bLo) - bLo) + iLo);
  }
  const top = rows[rows.length - 1]![1];
  return Math.min(500, Math.round(401 + ((c - top) / SEVERE_SPAN[pollutant]) * 99));
}

export interface CpcbResult {
  aqi: number | null;
  dominant: PollutantId | null;
  reason: string | null;
}

/** Apply the coverage rule and pick the highest sub-index. */
export function cpcbFromSubIndices(subs: Partial<Record<PollutantId, number | null>>): CpcbResult {
  const entries = (Object.entries(subs) as [PollutantId, number | null][]).filter(
    (e): e is [PollutantId, number] => e[1] != null && Number.isFinite(e[1]),
  );
  if (!entries.some(([p]) => p === 'pm25' || p === 'pm10'))
    return { aqi: null, dominant: null, reason: 'CPCB AQI needs PM2.5 or PM10, and neither is available.' };
  if (entries.length < 3)
    return {
      aqi: null,
      dominant: null,
      reason: `CPCB AQI needs at least 3 pollutants; only ${entries.length} available.`,
    };
  const [dominant, aqi] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { aqi, dominant, reason: null };
}

export function cpcbAqi(concentrations: Partial<Record<PollutantId, number | null>>): CpcbResult & {
  subIndices: Partial<Record<PollutantId, number>>;
} {
  const subIndices: Partial<Record<PollutantId, number>> = {};
  for (const [p, c] of Object.entries(concentrations) as [PollutantId, number | null][]) {
    if (c == null) continue;
    const s = cpcbSubIndex(p, c);
    if (s != null) subIndices[p] = s;
  }
  return { ...cpcbFromSubIndices(subIndices), subIndices };
}

/** Minimum hourly values needed for an average (16 of 24; 6 of 8 for CO/O3). */
export const CPCB_WINDOW: Record<PollutantId, { hours: number; min: number }> = {
  pm25: { hours: 24, min: 16 }, pm10: { hours: 24, min: 16 }, no2: { hours: 24, min: 16 },
  so2: { hours: 24, min: 16 }, nh3: { hours: 24, min: 16 }, co: { hours: 8, min: 6 }, o3: { hours: 8, min: 6 },
};

/** Trailing mean over hourly values ending at `end` (inclusive). */
export function trailingAverage(
  values: ReadonlyArray<number | null | undefined>,
  end: number,
  hours: number,
  min: number,
): number | null {
  let sum = 0;
  let n = 0;
  for (let i = Math.max(0, end - hours + 1); i <= end; i++) {
    const v = values[i];
    if (v != null && Number.isFinite(v) && v >= 0) {
      sum += v;
      n++;
    }
  }
  return n >= min ? sum / n : null;
}
