/**
 * Estimated tailpipe CO₂ avoided = (baseline factor - chosen factor) × distance,
 * per traveller. Factors are approximate and shown in the UI next to results.
 */
import type { ActivityLog, TravelMode } from '../types';

export interface EmissionFactor {
  label: string;
  /** kg CO₂ per km: per vehicle when `perVehicle`, else per passenger. */
  kgPerKm: number;
  perVehicle: boolean;
  basis: string;
}

const WRI = 'Representative value from WRI India, India Specific Road Transport Emission Factors (2015 draft).';
export const EMISSION_FACTORS: Record<TravelMode, EmissionFactor> = {
  walk: { label: 'Walk', kgPerKm: 0, perVehicle: false, basis: 'No tailpipe emissions (food and manufacturing excluded).' },
  cycle: { label: 'Cycle', kgPerKm: 0, perVehicle: false, basis: 'No tailpipe emissions (manufacturing excluded).' },
  metro: { label: 'Metro / local train', kgPerKm: 0.02, perVehicle: false, basis: 'Project assumption, not from a cited source. Depends on grid mix and ridership.' },
  bus: { label: 'City bus', kgPerKm: 0.0152, perVehicle: false, basis: WRI },
  carpool: { label: 'Carpool (car)', kgPerKm: 0.187, perVehicle: true, basis: `${WRI} Petrol/diesel car, divided by people on board.` },
  auto: { label: 'Auto-rickshaw (CNG)', kgPerKm: 0.108, perVehicle: true, basis: `${WRI} Divided by passengers on board.` },
  'two-wheeler': { label: 'Two-wheeler', kgPerKm: 0.037, perVehicle: true, basis: `${WRI} Small scooter/motorcycle, divided by riders.` },
  car: { label: 'Car (petrol/diesel)', kgPerKm: 0.187, perVehicle: true, basis: `${WRI} Average of listed petrol/diesel cars, rounded.` },
};

/** kg CO₂ per traveller per km. Baselines assume the traveller rides alone. */
export function perPersonFactor(mode: TravelMode, occupancy = 1): number {
  const f = EMISSION_FACTORS[mode];
  if (!f.perVehicle) return f.kgPerKm;
  const people = Math.max(1, Math.floor(occupancy) || 1);
  return f.kgPerKm / (mode === 'carpool' ? Math.max(2, people) : people);
}

export interface Savings {
  avoidedKg: number;
  chosenFactor: number;
  baselineFactor: number;
  assumption: string;
}

export function estimateSavings(log: Pick<ActivityLog, 'mode' | 'baseline' | 'distanceKm' | 'occupancy'>): Savings {
  const distance = Number.isFinite(log.distanceKm) && log.distanceKm > 0 ? log.distanceKm : 0;
  const chosen = perPersonFactor(log.mode, log.occupancy);
  const baseline = perPersonFactor(log.baseline, 1);
  const people = log.mode === 'carpool' ? Math.max(2, log.occupancy) : Math.max(1, log.occupancy);
  return {
    avoidedKg: Math.max(0, (baseline - chosen) * distance),
    chosenFactor: chosen,
    baselineFactor: baseline,
    assumption: `${distance} km × (${EMISSION_FACTORS[log.baseline].label} ${baseline.toFixed(3)} − ${EMISSION_FACTORS[log.mode].label} ${chosen.toFixed(3)}) kg CO₂ per person-km${
      EMISSION_FACTORS[log.mode].perVehicle ? `, ${people} on board` : ''
    }`,
  };
}

const POINTS: Record<TravelMode, number> = {
  walk: 10, cycle: 10, metro: 8, bus: 8, carpool: 5, auto: 1, 'two-wheeler': 0, car: 0,
};

export function weekStats(logs: ActivityLog[], now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const recent = logs.filter((l) => {
    const d = new Date(`${l.date}T12:00:00`);
    return d >= start && d.getTime() <= now.getTime() + 86_400_000;
  });
  const avoidedKg = recent.reduce((s, l) => s + estimateSavings(l).avoidedKg, 0);
  const activeDays = new Set(recent.filter((l) => POINTS[l.mode] >= 5).map((l) => l.date)).size;
  const score = Math.min(100, recent.reduce((s, l) => s + POINTS[l.mode], 0));
  const count = (modes: TravelMode[]) => recent.filter((l) => modes.includes(l.mode));
  const challenges = [
    { id: 'transit', title: 'Take public transport 3 times', progress: count(['bus', 'metro']).length, target: 3 },
    { id: 'active', title: 'Walk or cycle 10 km', progress: Math.round(count(['walk', 'cycle']).reduce((s, l) => s + l.distanceKm, 0) * 10) / 10, target: 10 },
    { id: 'share', title: 'Share one ride', progress: count(['carpool']).length, target: 1 },
    { id: 'days', title: 'Choose a lower-emission trip on 4 days', progress: activeDays, target: 4 },
  ];
  return { recent, avoidedKg, score, activeDays, challenges };
}
