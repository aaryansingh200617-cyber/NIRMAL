/** Estimated indoor risk from a questionnaire. Not a measurement of indoor air. */
import type { IndoorAnswers, SeverityLevel, Weather } from '../types';

export const DEFAULT_ANSWERS: IndoorAnswers = {
  cooking: 'gas', kitchenExhaust: 'fan', road: 'medium', purifier: 'none', dust: 'medium',
  ventilation: 'daily-once', smoke: false, incense: false, damp: false,
};

export interface Factor { label: string; points: number }
export interface PlanItem { action: string; why: string }
export interface PlanSection { id: string; title: string; items: PlanItem[] }

export function indoorRisk(a: IndoorAnswers) {
  const factors: Factor[] = [];
  const add = (points: number, label: string) => points > 0 && factors.push({ points, label });
  add({ electric: 0, gas: 1, kerosene: 4, solid: 5 }[a.cooking], { electric: '', gas: 'Gas cooking', kerosene: 'Kerosene cooking', solid: 'Wood, coal or biomass cooking' }[a.cooking]);
  add({ chimney: 0, fan: 1, none: 2 }[a.kitchenExhaust], a.kitchenExhaust === 'none' ? 'No kitchen exhaust' : 'Exhaust fan only');
  add({ near: 2, medium: 1, far: 0 }[a.road], a.road === 'near' ? 'Very close to a busy road' : 'Fairly close to a busy road');
  add({ low: 0, medium: 1, high: 2 }[a.dust], `${a.dust === 'high' ? 'High' : 'Some'} dust at home`);
  add({ 'daily-multiple': 0, 'daily-once': 1, rarely: 2 }[a.ventilation], a.ventilation === 'rarely' ? 'Rarely ventilated' : 'Ventilated once a day');
  add(a.smoke ? 4 : 0, 'Smoking indoors');
  add(a.incense ? 2 : 0, 'Incense or mosquito coils');
  add(a.damp ? 2 : 0, 'Damp patches or mould');
  if (a.purifier === 'hepa-daily') factors.push({ points: -2, label: 'HEPA purifier used daily' });
  else if (a.purifier === 'hepa-sometimes') factors.push({ points: -1, label: 'HEPA purifier used sometimes' });
  const score = Math.max(0, factors.reduce((s, f) => s + f.points, 0));
  const level = score <= 3 ? 'Low' : score <= 7 ? 'Moderate' : score <= 11 ? 'Elevated' : 'High';
  return { score, level, factors: factors.sort((x, y) => y.points - x.points) } as const;
}

export function indoorPlan(a: IndoorAnswers, outdoor: SeverityLevel | null, weather: Weather | null): PlanSection[] {
  const bad = outdoor != null && outdoor >= 2;
  const i = (action: string, why: string): PlanItem => ({ action, why });
  const ventilation: PlanItem[] = [
    outdoor == null
      ? i('Check outdoor air before airing your home.', 'Current outdoor data is unavailable, so timing cannot be advised.')
      : bad
        ? i('Ventilate in short bursts of a few minutes, and keep windows closed otherwise.', 'Outdoor pollution is elevated now; brief airing clears stale air while limiting what comes in.')
        : i('Open windows on opposite sides for cross-ventilation now.', 'Outdoor air is relatively good at the moment, which helps dilute indoor pollutants.'),
  ];
  if (a.road === 'near') ventilation.push(i('Prefer windows facing away from the road, and avoid peak traffic.', 'Vehicle emissions are higher close to busy roads.'));

  const purifier: PlanItem[] =
    a.purifier === 'hepa-daily'
      ? [i('Keep running it in the bedroom with doors and windows closed; clean or replace filters as the maker advises.', 'A clogged filter or an open window sharply reduces how much it can clean.')]
      : a.purifier === 'hepa-sometimes'
        ? [i('Run it consistently when outdoor pollution is high, especially while sleeping.', 'A HEPA unit only reduces particles while it is running.')]
        : a.purifier === 'other'
          ? [i('Check that your device has a true HEPA filter and avoid ozone-generating modes.', 'Some ionisers and ozone devices add irritants and are not a substitute for filtration.')]
          : [i('A purifier is optional. If you buy one, choose true HEPA sized for the room; otherwise focus on source control.', 'Removing smoke and dust sources helps without any equipment.')];
  purifier.push(i('Do not rely on plants to clean your air.', 'Houseplants alone have no meaningful effect on particle levels in a normal room.'));

  const dust: PlanItem[] = [i('Wet-mop and wipe with a damp cloth instead of dry sweeping.', 'Dry sweeping lifts settled dust back into the air.')];
  if (a.dust === 'high') dust.push(i('Use door mats, leave shoes at the door and wash bedding weekly.', 'This cuts tracked-in dust and the dust stored in fabrics.'));

  const kitchen: PlanItem[] = [];
  if (a.cooking === 'solid' || a.cooking === 'kerosene') kitchen.push(i('Move to LPG, PNG or electric cooking if you can; check government LPG schemes.', 'Burning solid fuel or kerosene indoors is a major source of harmful smoke.'));
  if (a.kitchenExhaust === 'none') kitchen.push(i('Install an exhaust fan, or cook beside an open window that vents outwards.', 'Smoke and gases need a way out of the home.'));
  else kitchen.push(i('Switch the exhaust on before cooking and leave it running for a while after.', 'It captures fumes at the source before they spread.'));
  kitchen.push(i('Use lids and avoid overheating oil.', 'Smoking oil releases many fine particles.'));

  const rh = weather?.humidity ?? null;
  const humidity: PlanItem[] = [
    i('Aim for indoor humidity of about 40–60%.', rh == null ? 'This range discourages both mould and dry, dusty air.' : `Outdoor humidity is about ${Math.round(rh)}% now; indoor levels can differ, so a small hygrometer helps.`),
  ];
  if (a.damp) humidity.push(i('Fix leaks, dry damp areas and clean mould with protective gloves and a mask.', 'Mould releases spores that can irritate airways.'));

  const routine: PlanItem[] = [
    i('Daily: damp-wipe busy surfaces. Weekly: mop all floors and wash bedding. Monthly: clean fans, filters and curtains.', 'A steady routine stops dust building up.'),
  ];
  if (a.smoke) kitchen.unshift(i('Make the home completely smoke-free.', 'Second-hand smoke cannot be removed reliably by fans or purifiers.'));
  if (a.incense) routine.push(i('Cut down on incense and coils; use bed nets for mosquitoes.', 'Burning them produces fine particles in closed rooms.'));

  return [
    { id: 'ventilation', title: 'Ventilation', items: ventilation },
    { id: 'purifier', title: 'Purifier use', items: purifier },
    { id: 'dust', title: 'Dust', items: dust },
    { id: 'kitchen', title: 'Kitchen and smoke', items: kitchen },
    { id: 'humidity', title: 'Humidity', items: humidity },
    { id: 'routine', title: 'Cleaning routine', items: routine },
  ];
}
