import type { AqiReading, EnvironmentSnapshot } from '../types';
import { STANDARD_LABEL } from './aqi/categories';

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

/** Returns a stale-reading warning banner message when a reading is > 3 h old or from saved fallback. */
export function staleBannerMessage(
  reading: Pick<AqiReading, 'timestamp' | 'sourceKind' | 'fromSavedFallback'>,
  now = Date.now(),
): string | null {
  const f = freshness(reading, now);
  if (f.level !== 'stale' && !reading.fromSavedFallback) return null;
  if (f.ageMinutes == null) {
    return 'This reading has an unknown measurement time. Check the source before acting on it.';
  }
  if (f.ageMinutes < 0) {
    return 'This reading has a future timestamp. Check the time before acting on it.';
  }
  const hours = Math.max(1, Math.round(f.ageMinutes / 60));
  if (f.ageMinutes >= 120) {
    return `This reading is ${hours} hours old. Check the time before acting on it.`;
  }
  return `This saved reading is ${f.ageMinutes} min old (live data unavailable). Check the time before acting on it.`;
}

/** Formats a plain-text citation for an environment snapshot. */
export function buildCitation(snapshot: EnvironmentSnapshot, appUrl?: string): string {
  const r = snapshot.reading;
  if (!r) {
    return `${snapshot.location.name}: No current AQI reading. Retrieved ${fmtTimeTz(snapshot.fetchedAt, snapshot.location.timezone)}.${appUrl ? ` ${appUrl}` : ''}`;
  }
  const tz = snapshot.location.timezone;
  const std = STANDARD_LABEL[r.standard];
  const cat = r.category ? ` (${r.category.label})` : '';
  const station = r.stationName
    ? ` ${r.stationName}${r.distanceKm != null ? `, ${r.distanceKm} km away` : ''}`
    : '';
  const timeVerb =
    r.sourceKind === 'model'
      ? `Model estimate for ${fmtDateTimeFull(r.timestamp, tz)}`
      : r.sourceKind === 'forecast'
        ? `Forecast for ${fmtDateTimeFull(r.timestamp, tz)}`
        : `Measured ${fmtDateTimeFull(r.timestamp, tz)}`;
  const retrieved = `Retrieved ${fmtTimeTz(r.retrievedAt ?? snapshot.fetchedAt, tz)}`;
  const parts = [
    `${snapshot.location.name}: ${std} ${r.aqi ?? '—'}${cat}.`,
    ...(r.illustrative ? ['Illustrative, not live.'] : []),
    `Source: ${r.sourceLabel}${station}.`,
    `${timeVerb}.`,
    `${retrieved}.`,
    ...(appUrl ? [appUrl] : []),
  ];
  return parts.join(' ');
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
