import type { AqiReading } from '../types';

export const fmtNum = (v: number | null | undefined, digits = 0) =>
  v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: digits });

export function fmtDateTime(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown time';
  const opts: Intl.DateTimeFormatOptions = {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short',
  };
  try {
    return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-IN', opts).format(d);
  }
}

export function fmtDateTimeFull(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown time';
  const opts: Intl.DateTimeFormatOptions = {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short',
  };
  try {
    return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-IN', opts).format(d);
  }
}

export function fmtTimeTz(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown time';
  const opts: Intl.DateTimeFormatOptions = {
    hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short',
  };
  try {
    return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-IN', opts).format(d);
  }
}

export function fmtHour(iso: string, timeZone?: string, withDay = false): string {
  const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false, ...(withDay ? { weekday: 'short' } : {}) };
  try {
    return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat('en-IN', opts).format(new Date(iso));
  }
}

export type FreshnessLevel = 'fresh' | 'ageing' | 'stale';

export interface Freshness {
  ageMinutes: number | null;
  label: string;
  level: FreshnessLevel;
}

/**
 * Computes how fresh a reading is relative to `now` (ms).
 * - fresh: <= 60 min
 * - ageing: 61 to 180 min (1–3 h)
 * - stale: > 180 min (> 3 h), invalid timestamp, or future timestamp (> 5 min ahead)
 */
export function freshness(
  reading: Pick<AqiReading, 'timestamp' | 'sourceKind'>,
  now = Date.now(),
  timeZone?: string,
): Freshness {
  const ms = Date.parse(reading.timestamp);
  if (!Number.isFinite(ms)) {
    return { ageMinutes: null, label: 'Unknown measurement time', level: 'stale' };
  }

  const ageMinutes = Math.round((now - ms) / 60_000);

  if (reading.sourceKind === 'model') {
    const level: FreshnessLevel = ageMinutes > 180 ? 'stale' : ageMinutes > 60 ? 'ageing' : 'fresh';
    return { ageMinutes, label: `Model estimate for ${fmtTimeTz(reading.timestamp, timeZone)}`, level };
  }

  if (reading.sourceKind === 'forecast') {
    const level: FreshnessLevel = ageMinutes > 180 ? 'stale' : ageMinutes > 60 ? 'ageing' : 'fresh';
    return { ageMinutes, label: `Forecast for ${fmtTimeTz(reading.timestamp, timeZone)}`, level };
  }

  if (ageMinutes < -5) {
    return { ageMinutes, label: 'Timestamp is in the future', level: 'stale' };
  }

  const clamped = Math.max(0, ageMinutes);
  const level: FreshnessLevel = clamped > 180 ? 'stale' : clamped > 60 ? 'ageing' : 'fresh';

  let ago: string;
  if (clamped === 0) ago = 'just now';
  else if (clamped < 120) ago = `${clamped} min ago`;
  else {
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    ago = m ? `${h} h ${m} min ago` : `${h} h ago`;
  }

  return { ageMinutes: clamped, label: `Measured ${ago}`, level };
}

/** Hour of day (0-23) in a time zone. */
export function hourIn(iso: string, timeZone?: string): number {
  const s = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso));
  return Number(s);
}
export function dayKey(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(iso));
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
