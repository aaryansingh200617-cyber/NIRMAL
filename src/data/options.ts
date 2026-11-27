import type { Activity, Audience, Sensitivity, TravelMode } from '../types';
import { EMISSION_FACTORS } from '../utils/emissions';

export const AUDIENCES: (readonly [Audience, string])[] = [
  ['adult', 'Adult'], ['parent', 'Parent with children'], ['child', 'Child'], ['senior', 'Senior citizen'],
  ['student', 'Student'], ['professional', 'Working professional'], ['outdoor-worker', 'Outdoor worker'],
];
export const ACTIVITIES: (readonly [Activity, string])[] = [
  ['general', 'General daily routine'], ['jogging', 'Jogging / exercise'], ['walking', 'Walking'],
  ['commuting', 'Commuting'], ['outdoor-work', 'Outdoor work'], ['outdoor-play', 'Outdoor play'],
];
export const SENSITIVITIES: (readonly [Sensitivity, string])[] = [
  ['asthma-lung', 'Asthma or lung condition'], ['heart', 'Heart condition'], ['pregnancy', 'Pregnancy'], ['allergy', 'Allergies'],
];
export const MODES = (Object.keys(EMISSION_FACTORS) as TravelMode[]).map((m) => [m, EMISSION_FACTORS[m].label] as const);
export const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
