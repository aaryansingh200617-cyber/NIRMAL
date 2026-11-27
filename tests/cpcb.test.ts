import { describe, expect, it } from 'vitest';
import { categoryFor } from '../src/utils/aqi/categories';
import { cpcbAqi, cpcbFromSubIndices, cpcbSubIndex, trailingAverage } from '../src/utils/aqi/cpcb';
import type { PollutantId } from '../src/types';

describe('CPCB sub-indices', () => {
  // [pollutant, concentration, expected index]: every published band edge.
  const edges: [PollutantId, number, number][] = [
    ['pm25', 0, 0], ['pm25', 30, 50], ['pm25', 31, 51], ['pm25', 60, 100], ['pm25', 61, 101], ['pm25', 90, 200], ['pm25', 91, 201], ['pm25', 120, 300], ['pm25', 121, 301], ['pm25', 250, 400],
    ['pm10', 50, 50], ['pm10', 100, 100], ['pm10', 101, 101], ['pm10', 250, 200], ['pm10', 350, 300], ['pm10', 430, 400],
    ['no2', 40, 50], ['no2', 80, 100], ['no2', 180, 200], ['no2', 280, 300], ['no2', 400, 400],
    ['so2', 40, 50], ['so2', 380, 200], ['so2', 1600, 400],
    ['o3', 50, 50], ['o3', 168, 200], ['o3', 208, 300], ['o3', 748, 400],
    ['co', 1.0, 50], ['co', 1.1, 51], ['co', 2.0, 100], ['co', 10, 200], ['co', 17, 300], ['co', 34, 400],
    ['nh3', 200, 50], ['nh3', 400, 100], ['nh3', 1800, 400],
  ];
  it.each(edges)('%s at %d gives %d', (p, c, expected) => expect(cpcbSubIndex(p, c)).toBe(expected));

  it('interpolates inside a band', () => {
    // (200-101)/(90-61) * (75-61) + 101
    expect(cpcbSubIndex('pm25', 75)).toBe(149);
  });
  it('rounds to table precision so gaps between bands cannot occur', () => {
    expect(cpcbSubIndex('pm25', 30.4)).toBe(50);
    expect(cpcbSubIndex('pm25', 30.5)).toBe(51);
    expect(cpcbSubIndex('co', 1.05)).toBeGreaterThanOrEqual(50);
  });
  it('is monotonic', () => {
    let last = -1;
    for (let c = 0; c <= 600; c++) {
      const s = cpcbSubIndex('pm25', c)!;
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });
  it('enters the severe band and caps at 500', () => {
    expect(cpcbSubIndex('pm25', 251)).toBeGreaterThan(400);
    expect(cpcbSubIndex('pm25', 5000)).toBe(500);
  });
  it('rejects invalid input', () => {
    expect(cpcbSubIndex('pm25', -1)).toBeNull();
    expect(cpcbSubIndex('pm25', NaN)).toBeNull();
  });
});

describe('CPCB AQI', () => {
  it('is the highest sub-index and names the dominant pollutant', () => {
    const r = cpcbAqi({ pm25: 95, pm10: 120, no2: 30 });
    expect(r.dominant).toBe('pm25');
    expect(r.aqi).toBe(r.subIndices.pm25);
  });
  it('needs at least three pollutants', () => {
    const r = cpcbAqi({ pm25: 95, pm10: 120 });
    expect(r.aqi).toBeNull();
    expect(r.reason).toMatch(/at least 3/);
  });
  it('needs a particulate pollutant', () => {
    const r = cpcbAqi({ no2: 30, so2: 10, co: 1, o3: 40 });
    expect(r.aqi).toBeNull();
    expect(r.reason).toMatch(/PM2.5 or PM10/);
  });
  it('ignores missing values when counting coverage', () => {
    expect(cpcbAqi({ pm25: 40, no2: null, so2: null, co: 1 }).aqi).toBeNull();
    expect(cpcbAqi({ pm10: 80, no2: 20, so2: 10 }).aqi).toBe(80);
  });
  it('works from published sub-indices', () => {
    expect(cpcbFromSubIndices({ pm25: 156, no2: 40, co: 60 })).toMatchObject({ aqi: 156, dominant: 'pm25' });
  });
  it('maps categories', () => {
    expect(categoryFor(50, 'cpcb').label).toBe('Good');
    expect(categoryFor(51, 'cpcb').label).toBe('Satisfactory');
    expect(categoryFor(201, 'cpcb').label).toBe('Poor');
    expect(categoryFor(500, 'cpcb').label).toBe('Severe');
  });
});

describe('averaging', () => {
  it('requires the minimum number of hours', () => {
    const v = [...Array(15).fill(10), ...Array(9).fill(null)];
    expect(trailingAverage(v, 23, 24, 16)).toBeNull();
    v[20] = 26;
    expect(trailingAverage(v, 23, 24, 16)).toBe(11);
  });
});
