/** Range, consistency and staleness checks applied before anything is shown. */
import type { PollutantId, PollutantValue, Unit } from '../types';

const CONCENTRATION_MAX: Record<PollutantId, number> = {
  pm25: 1000, pm10: 2000, no2: 2000, so2: 2000, co: 50, o3: 1000, nh3: 3000,
};
/** Codes commonly emitted by instruments or feeds instead of a measurement. */
const SENTINELS = new Set([985, 999, 9999, -999]);
export const STATION_MAX_AGE_HOURS = 3;

export function rangeIssues(id: PollutantId, value: number, unit: Unit): string[] {
  const issues: string[] = [];
  if (!Number.isFinite(value)) return ['Value is not a number.'];
  if (value < 0) issues.push('Negative value.');
  const max = unit === 'sub-index' ? 500 : CONCENTRATION_MAX[id];
  if (value > max) issues.push(`Outside the plausible range (above ${max}).`);
  if (SENTINELS.has(value)) issues.push('Looks like an instrument error code.');
  if ((id === 'pm25' || id === 'pm10') && value === 0) issues.push('Exactly zero particulate matter is implausible.');
  return issues;
}

/** PM2.5 is part of PM10, so it should not be clearly larger (concentrations only). */
export function crossCheck(pollutants: PollutantValue[]): PollutantValue[] {
  const pm25 = pollutants.find((p) => p.id === 'pm25');
  const pm10 = pollutants.find((p) => p.id === 'pm10');
  if (!pm25 || !pm10 || pm25.unit !== 'µg/m³' || pm10.unit !== 'µg/m³') return pollutants;
  if (pm25.value <= pm10.value * 1.1 + 5) return pollutants;
  const issue = 'PM2.5 is higher than PM10, which should not happen.';
  return pollutants.map((p) =>
    p.id === 'pm25' || p.id === 'pm10'
      ? { ...p, quality: 'suspect', subIndex: null, issues: [...p.issues, issue] }
      : p,
  );
}

export function ageHours(iso: string, now = Date.now()): number {
  return (now - new Date(iso).getTime()) / 3_600_000;
}

/** Returns a reason when the timestamp cannot be trusted as "current". */
export function timestampIssue(iso: string, now = Date.now(), maxAge = STATION_MAX_AGE_HOURS): string | null {
  const age = ageHours(iso, now);
  if (!Number.isFinite(age)) return 'The timestamp is missing or unreadable.';
  if (age < -1) return 'The timestamp is in the future.';
  if (age > maxAge) return `The latest data is ${Math.round(age)} hours old.`;
  return null;
}
