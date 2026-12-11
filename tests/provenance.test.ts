import { describe, expect, it } from 'vitest';
import { sampleSnapshot } from '../src/services/sample';
import type { AqiReading, EnvironmentSnapshot } from '../src/types';
import { categoryFor } from '../src/utils/aqi/categories';
import { buildCitation, freshness, staleBannerMessage } from '../src/utils/format';

const NOW = Date.parse('2026-11-27T14:30:00.000Z'); // 20:00 IST
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

describe('freshness()', () => {
  it('handles 59, 61, 179 and 181 minute boundaries', () => {
    expect(freshness({ timestamp: ago(59), sourceKind: 'cpcb' }, NOW)).toEqual({
      ageMinutes: 59,
      label: 'Measured 59 min ago',
      level: 'fresh',
    });
    expect(freshness({ timestamp: ago(61), sourceKind: 'cpcb' }, NOW)).toEqual({
      ageMinutes: 61,
      label: 'Measured 61 min ago',
      level: 'ageing',
    });
    expect(freshness({ timestamp: ago(179), sourceKind: 'openaq' }, NOW)).toEqual({
      ageMinutes: 179,
      label: 'Measured 2 h 59 min ago',
      level: 'ageing',
    });
    expect(freshness({ timestamp: ago(181), sourceKind: 'openaq' }, NOW)).toEqual({
      ageMinutes: 181,
      label: 'Measured 3 h 1 min ago',
      level: 'stale',
    });
  });

  it('marks future timestamps (> 5 min ahead) and invalid timestamps as stale', () => {
    expect(freshness({ timestamp: ago(-30), sourceKind: 'cpcb' }, NOW)).toEqual({
      ageMinutes: 30 * -1,
      label: 'Timestamp is in the future',
      level: 'stale',
    });
    expect(freshness({ timestamp: 'not-a-date', sourceKind: 'cpcb' }, NOW)).toEqual({
      ageMinutes: null,
      label: 'Unknown measurement time',
      level: 'stale',
    });
  });

  it('uses distinct wording for measured, model estimate, and forecast', () => {
    const ts = ago(30); // 19:30 IST
    const measured = freshness({ timestamp: ts, sourceKind: 'cpcb' }, NOW, 'Asia/Kolkata');
    const model = freshness({ timestamp: ts, sourceKind: 'model' }, NOW, 'Asia/Kolkata');
    const forecast = freshness({ timestamp: ts, sourceKind: 'forecast' }, NOW, 'Asia/Kolkata');

    expect(measured.label).toMatch(/^Measured /);
    expect(model.label).toMatch(/^Model estimate for 19:30/);
    expect(model.label).not.toMatch(/measured/i);
    expect(forecast.label).toMatch(/^Forecast for 19:30/);
    expect(forecast.label).not.toMatch(/measured/i);
  });
});

describe('staleBannerMessage()', () => {
  it('returns null for fresh and ageing live readings, and warns when > 3 h old or from saved fallback', () => {
    expect(staleBannerMessage({ timestamp: ago(45), sourceKind: 'cpcb' }, NOW)).toBeNull();
    expect(staleBannerMessage({ timestamp: ago(120), sourceKind: 'cpcb' }, NOW)).toBeNull();

    const stale = staleBannerMessage({ timestamp: ago(240), sourceKind: 'cpcb' }, NOW);
    expect(stale).toContain('4 hours old');

    const fallback = staleBannerMessage({ timestamp: ago(35), sourceKind: 'cpcb', fromSavedFallback: true }, NOW);
    expect(fallback).toContain('35 min old');
  });
});

describe('buildCitation()', () => {
  it('formats live station citations with source, distance, measured at, retrieved at, and URL', () => {
    const reading: AqiReading = {
      sourceKind: 'cpcb',
      sourceLabel: 'CPCB station',
      sourceDetail: 'CPCB feed',
      stationId: 'cpcb-1',
      stationName: 'Anand Vihar',
      distanceKm: 1.2,
      timestamp: '2026-11-27T14:00:00.000Z',
      retrievedAt: '2026-11-27T14:34:00.000Z',
      standard: 'cpcb',
      aqi: 183,
      category: categoryFor(183, 'cpcb'),
      dominant: 'pm25',
      pollutants: [],
      missing: [],
      notes: [],
      illustrative: false,
    };
    const snap: EnvironmentSnapshot = {
      location: { name: 'New Delhi', latitude: 28.61, longitude: 77.21, timezone: 'Asia/Kolkata', via: 'preset' },
      standard: 'cpcb',
      reading,
      attempts: [],
      weather: null,
      weatherHours: [],
      series: [],
      stationSeries: [],
      stations: [],
      errors: [],
      fetchedAt: '2026-11-27T14:34:00.000Z',
      illustrative: false,
    };

    const text = buildCitation(snap, 'https://nirmal.vercel.app');
    expect(text).toContain('New Delhi: India National AQI (CPCB) 183 (Moderately polluted).');
    expect(text).toContain('Source: CPCB station Anand Vihar, 1.2 km away.');
    expect(text).toContain('Measured');
    expect(text).toContain('Retrieved');
    expect(text).toContain('https://nirmal.vercel.app');
    expect(text).not.toContain('Illustrative, not live');
  });

  it('includes Illustrative, not live for sample data', () => {
    const snap = sampleSnapshot('cpcb', undefined, NOW);
    const text = buildCitation(snap, 'https://nirmal.vercel.app');
    expect(text).toContain('Illustrative, not live');
  });
});
