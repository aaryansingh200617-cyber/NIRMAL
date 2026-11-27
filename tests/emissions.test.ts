import { describe, expect, it } from 'vitest';
import { EMISSION_FACTORS, estimateSavings, perPersonFactor, weekStats } from '../src/utils/emissions';
import type { ActivityLog } from '../src/types';

describe('emissions savings', () => {
  it('walking instead of a car saves the car factor times distance', () => {
    expect(estimateSavings({ mode: 'walk', baseline: 'car', distanceKm: 10, occupancy: 1 }).avoidedKg).toBeCloseTo(1.87, 5);
  });
  it('subtracts the chosen mode', () => {
    expect(estimateSavings({ mode: 'bus', baseline: 'car', distanceKm: 10, occupancy: 1 }).avoidedKg).toBeCloseTo((0.187 - 0.0152) * 10, 5);
  });
  it('shares a carpool between occupants, assuming at least two', () => {
    expect(perPersonFactor('carpool', 4)).toBeCloseTo(0.187 / 4);
    expect(perPersonFactor('carpool', 1)).toBeCloseTo(0.187 / 2);
  });
  it('never reports negative savings', () => {
    expect(estimateSavings({ mode: 'car', baseline: 'bus', distanceKm: 10, occupancy: 1 }).avoidedKg).toBe(0);
  });
  it('treats invalid distance as zero', () => {
    expect(estimateSavings({ mode: 'walk', baseline: 'car', distanceKm: -5, occupancy: 1 }).avoidedKg).toBe(0);
    expect(estimateSavings({ mode: 'walk', baseline: 'car', distanceKm: NaN, occupancy: 1 }).avoidedKg).toBe(0);
  });
  it('shows its assumptions', () => {
    const a = estimateSavings({ mode: 'carpool', baseline: 'car', distanceKm: 12, occupancy: 3 }).assumption;
    expect(a).toContain('12 km');
    expect(a).toContain('0.187');
    expect(a).toContain('3 on board');
  });
  it('documents a basis for every factor', () => {
    for (const f of Object.values(EMISSION_FACTORS)) expect(f.basis.length).toBeGreaterThan(10);
  });
  it('totals only the last seven days', () => {
    const log = (date: string): ActivityLog => ({ id: date, date, mode: 'walk', baseline: 'car', distanceKm: 1, occupancy: 1 });
    const s = weekStats([log('2026-11-27'), log('2026-11-21'), log('2026-11-10')], new Date('2026-11-27T12:00:00'));
    expect(s.recent).toHaveLength(2);
    expect(s.score).toBe(20);
  });
});
