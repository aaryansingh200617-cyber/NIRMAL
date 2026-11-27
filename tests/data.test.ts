import { describe, expect, it } from 'vitest';
import { groupStations, nearestStations, parseIstTimestamp } from '../supabase/functions/_shared/cpcb-feed.ts';
import { getSnapshot, type SourceDeps } from '../src/services/airQuality';
import { cpcbReading } from '../src/services/sources/cpcb';
import { openaqReading, toAppUnit, type OpenAqSeries } from '../src/services/sources/openaq';
import { parseModel, type ModelResponse } from '../src/services/sources/openMeteo';
import { crossCheck, rangeIssues, timestampIssue } from '../src/utils/validation';
import { usPmSubIndex } from '../src/utils/aqi/us';
import { isInIndia } from '../src/utils/geo';
import type { GeoLocation } from '../src/types';

const NOW = Date.parse('2026-11-27T07:30:00Z');
const row = (pollutant_id: string, avg_value: string, extra: Record<string, string> = {}) => ({
  station: 'Test, Delhi - DPCC', city: 'Delhi', state: 'Delhi', latitude: '28.62', longitude: '77.21',
  last_update: '27-11-2026 12:00:00', pollutant_id, min_value: '1', max_value: '400', avg_value, ...extra,
});

describe('validation', () => {
  it('flags out-of-range and sentinel values', () => {
    expect(rangeIssues('pm25', -4, 'µg/m³')).not.toHaveLength(0);
    expect(rangeIssues('pm25', 999, 'µg/m³')).not.toHaveLength(0);
    expect(rangeIssues('pm10', 501, 'sub-index')).not.toHaveLength(0);
    expect(rangeIssues('pm25', 80, 'µg/m³')).toHaveLength(0);
  });
  it('flags PM2.5 well above PM10', () => {
    const p = (id: 'pm25' | 'pm10', value: number) => ({ id, value, unit: 'µg/m³' as const, averaging: '', subIndex: 1, quality: 'ok' as const, issues: [] });
    expect(crossCheck([p('pm25', 200), p('pm10', 80)]).every((x) => x.quality === 'suspect')).toBe(true);
    expect(crossCheck([p('pm25', 60), p('pm10', 80)]).every((x) => x.quality === 'ok')).toBe(true);
  });
  it('rejects stale and future timestamps', () => {
    expect(timestampIssue('2026-11-27T07:00:00Z', NOW)).toBeNull();
    expect(timestampIssue('2026-11-27T01:00:00Z', NOW)).toMatch(/old/);
    expect(timestampIssue('2026-11-28T07:00:00Z', NOW)).toMatch(/future/);
    expect(timestampIssue('nonsense', NOW)).toMatch(/unreadable/);
  });
});

describe('CPCB feed', () => {
  it('converts IST timestamps', () => {
    expect(parseIstTimestamp('27-11-2026 12:00:00')).toBe('2026-11-27T06:30:00.000Z');
    expect(parseIstTimestamp('NA')).toBeNull();
  });
  it('groups rows, treats NA as missing and filters by distance', () => {
    const stations = groupStations([row('PM2.5', '156'), row('NO2', 'NA'), row('OZONE', '30'), row('CO', '40')]);
    expect(stations).toHaveLength(1);
    expect(stations[0]!.pollutants.find((p) => p.id === 'no2')!.avg).toBeNull();
    expect(nearestStations(stations, 28.61, 77.2, 25)).toHaveLength(1);
    expect(nearestStations(stations, 19.07, 72.87, 25)).toHaveLength(0);
  });
  it('treats values as sub-indices and takes the maximum', () => {
    const s = groupStations([row('PM2.5', '156'), row('PM10', '120'), row('CO', '40')])[0]!;
    const { reading } = cpcbReading(s, NOW);
    expect(reading!.aqi).toBe(156);
    expect(reading!.pollutants[0]!.unit).toBe('sub-index');
  });
  it('excludes suspect values and then enforces coverage', () => {
    const s = groupStations([row('PM2.5', '999'), row('PM10', '120'), row('CO', '40')])[0]!;
    const r = cpcbReading(s, NOW);
    expect(r.reading).toBeNull();
    expect(r.problem!.status).toBe('insufficient');
  });
  it('rejects old data', () => {
    const s = groupStations([row('PM2.5', '90', { last_update: '26-11-2026 12:00:00' })])[0]!;
    expect(cpcbReading(s, NOW).problem!.status).toBe('stale');
  });
});

describe('OpenAQ', () => {
  const series = (parameter: string, units: string, value: number, hours = 24): OpenAqSeries => ({
    parameter, units, hours: Array.from({ length: hours }, (_, i) => ({ time: new Date(NOW - i * 3_600_000).toISOString(), value })),
  });
  const station = { id: 1, name: 'S', latitude: 28.6, longitude: 77.2, lastUpdate: null };
  it('converts units', () => {
    expect(toAppUnit('no2', 10, 'ppb')).toBeCloseTo(18.82, 1);
    expect(toAppUnit('co', 1, 'ppm')).toBeCloseTo(1.146, 2);
    expect(toAppUnit('co', 1500, 'µg/m³')).toBe(1.5);
    expect(toAppUnit('pm25', 1, 'particles/cm³')).toBeNull();
  });
  it('computes CPCB AQI from averaged measurements', () => {
    const r = openaqReading(station, 2, [series('pm25', 'µg/m³', 75), series('pm10', 'µg/m³', 150), series('no2', 'µg/m³', 30)], 'cpcb', NOW);
    expect(r.reading!.aqi).toBe(149);
    expect(r.reading!.sourceLabel).toBe('OpenAQ measurement');
  });
  it('refuses to average too few hours', () => {
    const r = openaqReading(station, 2, [series('pm25', 'µg/m³', 75, 5), series('pm10', 'µg/m³', 150, 5), series('no2', 'µg/m³', 30, 5)], 'cpcb', NOW);
    expect(r.reading).toBeNull();
    expect(r.problem!.status).toBe('insufficient');
  });
});

describe('US AQI (particulates)', () => {
  it('matches EPA band edges', () => {
    expect(usPmSubIndex('pm25', 9.0)).toBe(50);
    expect(usPmSubIndex('pm25', 35.4)).toBe(100);
    expect(usPmSubIndex('pm10', 154)).toBe(100);
  });
});

function model(now: number): ModelResponse {
  const base = Math.floor(now / 3_600_000) * 3600;
  const time = Array.from({ length: 72 }, (_, i) => base + (i - 48) * 3600);
  const fill = (v: number) => time.map(() => v);
  return { hourly: { time, pm2_5: fill(75), pm10: fill(150), nitrogen_dioxide: fill(30), sulphur_dioxide: fill(10), carbon_monoxide: fill(1500), ozone: fill(40), us_aqi: fill(160), us_aqi_pm2_5: fill(160), european_aqi: fill(70) } };
}

describe('model source', () => {
  it('applies CPCB to modelled averages and labels it', () => {
    const { reading, series } = parseModel(model(NOW), 'cpcb', NOW);
    expect(reading!.aqi).toBe(149);
    expect(reading!.sourceLabel).toBe('Model estimate');
    expect(reading!.pollutants.find((p) => p.id === 'co')!.value).toBeCloseTo(1.5);
    expect(series.some((p) => p.kind === 'forecast')).toBe(true);
  });
  it('uses the provider index for US and European standards', () => {
    expect(parseModel(model(NOW), 'us', NOW).reading!.aqi).toBe(160);
    expect(parseModel(model(NOW), 'eu', NOW).reading!.aqi).toBe(70);
  });
  it('never presents old model output as current', () => {
    expect(parseModel(model(NOW), 'cpcb', NOW + 3 * 86_400_000).reading).toBeNull();
  });
});

describe('source priority', () => {
  const delhi: GeoLocation = { name: 'New Delhi', countryCode: 'IN', latitude: 28.61, longitude: 77.2, via: 'preset' };
  const stations = () => nearestStations(groupStations([row('PM2.5', '156'), row('PM10', '120'), row('CO', '40')].map((r) => ({ ...r, last_update: istNow() }))), 28.61, 77.2, 60);
  const istNow = () => {
    const d = new Date(Date.now() + 5.5 * 3_600_000).toISOString();
    return `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)} ${d.slice(11, 19)}`;
  };
  const deps = (over: Partial<SourceDeps> = {}): SourceDeps => ({
    backend: true,
    cpcb: async () => ({ configured: true, stations: stations() }),
    openaq: async () => ({ configured: false, stations: [] }),
    model: async (_a, _b, standard) => parseModel(model(Date.now()), standard),
    weather: async () => ({ current: null, hours: [] }),
    ...over,
  });

  it('prefers a CPCB station in India', async () => {
    const s = await getSnapshot(delhi, 'cpcb', { deps: deps() });
    expect(s.reading!.sourceKind).toBe('cpcb');
    expect(s.attempts.map((a) => [a.source, a.status])).toEqual([['cpcb', 'used']]);
  });
  it('records why it fell back to the model', async () => {
    const s = await getSnapshot(delhi, 'cpcb', { deps: deps({ cpcb: async () => { throw new Error('boom'); } }) });
    expect(s.reading!.sourceKind).toBe('model');
    expect(s.attempts.map((a) => [a.source, a.status])).toEqual([['cpcb', 'unavailable'], ['openaq', 'not-configured'], ['model', 'used']]);
  });
  it('does not relabel the CPCB feed as US AQI', async () => {
    const s = await getSnapshot(delhi, 'us', { deps: deps() });
    expect(s.reading!.standard).toBe('us');
    expect(s.attempts[0]).toMatchObject({ source: 'cpcb', status: 'unsupported' });
  });
  it('returns no reading, not an invented one, when everything fails', async () => {
    const fail = async () => { throw new Error('offline'); };
    const s = await getSnapshot(delhi, 'cpcb', { deps: deps({ cpcb: fail, openaq: fail, model: fail, weather: fail }) });
    expect(s.reading).toBeNull();
    expect(s.errors.length).toBeGreaterThan(0);
  });
});

describe('India detection', () => {
  it.each([[28.61, 77.2], [19.07, 72.87], [13.08, 80.27], [22.57, 88.36], [26.14, 91.73], [11.66, 92.73], [34.08, 74.8], [9.93, 76.27]])('%d, %d is in India', (latitude, longitude) => expect(isInIndia({ latitude, longitude })).toBe(true));
  it.each([[51.5, -0.12], [27.7, 85.32], [23.8, 90.41], [24.86, 67.0], [6.92, 79.86]])('%d, %d is not', (latitude, longitude) => expect(isInIndia({ latitude, longitude })).toBe(false));
});
