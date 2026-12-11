/** Seeded sample data for demo mode. Always labelled "Illustrative, not live". */
import type { AqiReading, AqiStandard, EnvironmentSnapshot, GeoLocation, PollutantId, PollutantValue, SeriesPoint, StationSummary } from '../types';
import { CITIES } from '../data/cities';
import { categoryFor } from '../utils/aqi/categories';
import { cpcbAqi } from '../utils/aqi/cpcb';
import { usPmSubIndex } from '../utils/aqi/us';
import { hourIn } from '../utils/format';

export const SAMPLE_LABEL = 'Illustrative, not live';
export const SAMPLE_LOCATION: GeoLocation = { ...CITIES[0]!, name: 'New Delhi' };

const BASE: Record<Exclude<PollutantId, 'nh3'>, number> = { pm25: 118, pm10: 212, no2: 64, so2: 14, co: 1.4, o3: 38 };

/** A smooth, repeatable daily shape (not a claim about real diurnal patterns). */
const shape = (hour: number, offset: number) => 1 + 0.28 * Math.cos(((hour - 8) / 24) * 2 * Math.PI) + 0.07 * Math.sin(offset / 11);

function standardAqi(c: Partial<Record<PollutantId, number>>, standard: AqiStandard) {
  if (standard === 'cpcb') return cpcbAqi(c);
  const subs: Partial<Record<PollutantId, number>> = {};
  if (c.pm25 != null) subs.pm25 = usPmSubIndex('pm25', c.pm25)!;
  if (c.pm10 != null) subs.pm10 = usPmSubIndex('pm10', c.pm10)!;
  // The European sample value is a simple scaled illustration.
  const us = Math.max(subs.pm25 ?? 0, subs.pm10 ?? 0);
  return { aqi: standard === 'eu' ? Math.round(us * 0.55) : us, dominant: 'pm25' as PollutantId, reason: null, subIndices: subs };
}

export function sampleReading(scale: number, standard: AqiStandard, timestamp: string, name: string): AqiReading {
  const c = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, Math.round(v * scale * 10) / 10])) as Record<PollutantId, number>;
  const r = standardAqi(c, standard);
  const pollutants: PollutantValue[] = (Object.keys(BASE) as PollutantId[]).map((id) => ({
    id, value: c[id], unit: id === 'co' ? 'mg/m³' : 'µg/m³', averaging: 'sample value',
    quality: 'ok', issues: [], subIndex: r.subIndices[id] ?? null,
  }));
  return {
    sourceKind: 'sample', sourceLabel: SAMPLE_LABEL, sourceDetail: 'Seeded demonstration data. It does not describe real air.',
    stationName: name, timestamp, standard, aqi: r.aqi, category: categoryFor(r.aqi!, standard), dominant: r.dominant,
    pollutants, missing: ['nh3'], notes: ['Demo mode is on.'], illustrative: true,
  };
}

export function sampleSnapshot(standard: AqiStandard, location: GeoLocation = SAMPLE_LOCATION, now = Date.now()): EnvironmentSnapshot {
  const hourMs = 3_600_000;
  // Align samples to whole hours in India (UTC+05:30).
  const ist = 5.5 * hourMs;
  const base = Math.floor((now + ist) / hourMs) * hourMs - ist;
  const series: SeriesPoint[] = [];
  const weatherHours = [];
  for (let o = -168; o <= 96; o++) {
    const time = new Date(base + o * hourMs).toISOString();
    const hour = hourIn(time, 'Asia/Kolkata');
    const s = shape(hour, o);
    series.push({
      time, kind: o > 0 ? 'forecast' : 'sample', pm25: Math.round(BASE.pm25 * s), pm10: Math.round(BASE.pm10 * s),
      o3: Math.round(BASE.o3 * (2 - s)),
      aqi: standardAqi({ pm25: BASE.pm25 * s, pm10: BASE.pm10 * s, no2: BASE.no2 * s }, standard).aqi,
    });
    if (o >= -1 && o <= 48)
      weatherHours.push({
        time, temperature: Math.round(20 + 7 * Math.cos(((hour - 14) / 24) * 2 * Math.PI)),
        humidity: Math.round(58 - 18 * Math.cos(((hour - 14) / 24) * 2 * Math.PI)), windSpeed: 6, rainChance: 5,
      });
  }
  const timestamp = new Date(base).toISOString();
  const scaleNow = shape(hourIn(timestamp, 'Asia/Kolkata'), 0);
  const stations: StationSummary[] = (
    [['A', 0.02, 0.015, 1], ['B', -0.045, 0.04, 0.78], ['C', 0.055, -0.05, 1.32], ['D', -0.07, -0.025, 0.55], ['E', 0.095, 0.07, 0.9]] as const
  ).map(([letter, dLat, dLon, k]) => ({
    id: `sample:${letter}`, name: `Sample station ${letter}`, source: 'cpcb' as const,
    latitude: location.latitude + dLat, longitude: location.longitude + dLon,
    distanceKm: Math.round(Math.hypot(dLat, dLon) * 108 * 10) / 10,
    reading: sampleReading(scaleNow * k, standard, timestamp, `Sample station ${letter}`),
  }));
  const w = weatherHours[1]!;
  const fetchedAt = new Date(now).toISOString();
  return {
    location, standard, reading: { ...sampleReading(scaleNow, standard, timestamp, 'Sample station A'), retrievedAt: fetchedAt },
    attempts: [{ source: 'sample', status: 'used', message: 'Demo mode is on. No live source was contacted.' }],
    weather: { temperature: w.temperature, humidity: w.humidity, windSpeed: w.windSpeed, windDirection: 290, weatherCode: 45, timestamp, sourceLabel: SAMPLE_LABEL, illustrative: true },
    weatherHours, series, stationSeries: [], stations, errors: [], fetchedAt, illustrative: true,
  };
}
