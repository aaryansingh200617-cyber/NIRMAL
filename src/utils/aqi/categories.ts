import type { AqiCategory, AqiStandard, PollutantId, SeverityLevel } from '../../types';

const make = (rows: [number, number, string, string, string, string][]): AqiCategory[] =>
  rows.map(([min, max, label, color, textOn, meaning], i) => ({
    level: i as SeverityLevel, min, max, label, color, textOn, meaning,
  }));

const DARK = '#10231d';
export const CATEGORIES: Record<AqiStandard, AqiCategory[]> = {
  cpcb: make([
    [0, 50, 'Good', '#00B050', DARK, 'Minimal impact for most people.'],
    [51, 100, 'Satisfactory', '#92D050', DARK, 'Minor breathing discomfort is possible for sensitive people.'],
    [101, 200, 'Moderately polluted', '#FFFF00', DARK, 'Breathing discomfort is possible for people with lung or heart disease, children and older adults.'],
    [201, 300, 'Poor', '#FF9900', DARK, 'Breathing discomfort is possible on prolonged exposure.'],
    [301, 400, 'Very poor', '#D90000', '#ffffff', 'Respiratory illness is possible on prolonged exposure.'],
    [401, 500, 'Severe', '#8B0000', '#ffffff', 'Effects are possible even in healthy people, and can be serious for those with lung or heart disease.'],
  ]),
  us: make([
    [0, 50, 'Good', '#00E400', DARK, 'Air pollution poses little or no risk.'],
    [51, 100, 'Moderate', '#FFFF00', DARK, 'Unusually sensitive people may be affected.'],
    [101, 150, 'Unhealthy for sensitive groups', '#FF7E00', DARK, 'Sensitive groups may feel health effects.'],
    [151, 200, 'Unhealthy', '#D90000', '#ffffff', 'Some of the general public may feel health effects.'],
    [201, 300, 'Very unhealthy', '#8F3F97', '#ffffff', 'Health alert: risk is raised for everyone.'],
    [301, 500, 'Hazardous', '#7E0023', '#ffffff', 'Emergency conditions: everyone is more likely to be affected.'],
  ]),
  eu: make([
    [0, 20, 'Good', '#50F0E6', DARK, 'Air quality is good.'],
    [21, 40, 'Fair', '#50CCAA', DARK, 'Usual activities are fine for most people.'],
    [41, 60, 'Moderate', '#F0E641', DARK, 'Sensitive people should watch for symptoms.'],
    [61, 80, 'Poor', '#FF5050', DARK, 'Consider reducing intense outdoor activity if you feel symptoms.'],
    [81, 100, 'Very poor', '#960032', '#ffffff', 'Reduce intense outdoor activity.'],
    [101, 500, 'Extremely poor', '#7D2181', '#ffffff', 'Avoid intense outdoor activity.'],
  ]),
};

export function categoryFor(aqi: number, standard: AqiStandard): AqiCategory {
  const list = CATEGORIES[standard];
  return list.find((c) => Math.round(aqi) <= c.max) ?? list[list.length - 1]!;
}

export const STANDARD_LABEL: Record<AqiStandard, string> = {
  cpcb: 'India National AQI (CPCB)',
  us: 'US AQI (EPA)',
  eu: 'European AQI',
};
export const STANDARD_SHORT: Record<AqiStandard, string> = { cpcb: 'India NAQI', us: 'US AQI', eu: 'European AQI' };
export const SCALE_MAX: Record<AqiStandard, number> = { cpcb: 500, us: 500, eu: 120 };

export const POLLUTANTS: Record<PollutantId, { label: string; name: string; about: string; sources: string; protect: string }> = {
  pm25: { label: 'PM2.5', name: 'Fine particles', about: 'Particles 2.5 micrometres across or smaller. They can travel deep into the lungs.', sources: 'Vehicle exhaust, biomass and waste burning, industry, cooking smoke, and chemical reactions in the air.', protect: 'Limit hard exercise outdoors on high days; use a well-fitted N95-type mask and a HEPA purifier.' },
  pm10: { label: 'PM10', name: 'Coarse particles', about: 'Inhalable particles 10 micrometres across or smaller. They irritate the nose, throat and airways.', sources: 'Road and construction dust, soil, crushing, and open burning.', protect: 'Avoid dusty roads and sites; wet-mop instead of dry sweeping.' },
  no2: { label: 'NO₂', name: 'Nitrogen dioxide', about: 'A gas that can inflame airways and helps form ozone and fine particles.', sources: 'Traffic, power plants, diesel generators, gas stoves.', protect: 'Keep distance from busy roads and idling engines.' },
  so2: { label: 'SO₂', name: 'Sulphur dioxide', about: 'A sharp-smelling gas that can narrow airways, especially in people with asthma.', sources: 'Coal and oil combustion, smelting, some industry.', protect: 'Follow local advice near industrial areas.' },
  co: { label: 'CO', name: 'Carbon monoxide', about: 'A colourless gas that reduces the oxygen your blood can carry.', sources: 'Incomplete combustion: vehicles, stoves, generators, heaters.', protect: 'Never run generators or charcoal stoves in closed rooms; use a CO alarm.' },
  o3: { label: 'O₃', name: 'Ground-level ozone', about: 'Formed when sunlight acts on traffic and industrial gases. Often higher on sunny afternoons.', sources: 'Secondary pollutant from NOx and volatile organic compounds.', protect: 'Check the forecast and move hard exercise away from peak ozone hours.' },
  nh3: { label: 'NH₃', name: 'Ammonia', about: 'An irritant gas that also contributes to fine particle formation.', sources: 'Fertiliser, livestock, sewage and waste.', protect: 'Usually a local source issue; report persistent odours.' },
};
