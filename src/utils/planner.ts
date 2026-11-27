/** Adapts travel and habits to the forecast for each hour; no fixed "clean times". */
import type { EnvironmentSnapshot, TravelMode, Trip } from '../types';
import { upcomingHours, type HourWindow } from './advice';
import { estimateSavings, EMISSION_FACTORS } from './emissions';
import { hourIn } from './format';

export interface TripPlan {
  trip: Trip;
  mode: TravelMode;
  why: string;
  conditions: HourWindow | null;
  betterTime: HourWindow | null;
  avoidedKg: number;
  assumption: string;
}

/** The forecast hour matching the next occurrence of a "HH:mm" time. */
export function hourFor(s: EnvironmentSnapshot, time: string, now = Date.now()): HourWindow | null {
  const h = Number(time.split(':')[0]);
  return upcomingHours(s, 24, now).find((x) => hourIn(x.time, s.location.timezone) === h) ?? null;
}

export function planTrip(trip: Trip, s: EnvironmentSnapshot, now = Date.now()): TripPlan {
  const at = hourFor(s, trip.time, now);
  const d = trip.distanceKm;
  const dirty = at ? at.band >= 3 : false;
  const hot = (at?.temperature ?? 0) >= 38;
  const wet = (at?.rainChance ?? 0) >= 60;
  let mode: TravelMode;
  let why: string;
  const exposed = dirty || hot || wet;
  const reason = [dirty && 'forecast PM2.5 is high', hot && 'it is forecast to be very hot', wet && 'rain is likely'].filter(Boolean).join(' and ');
  if (d <= 2 && !exposed) {
    mode = 'walk';
    why = at ? 'A short trip with manageable forecast conditions: walking avoids tailpipe emissions.' : 'A short trip: walking avoids tailpipe emissions. No forecast is available for this hour, so check conditions first.';
  } else if (d <= 6 && !exposed) {
    mode = 'cycle';
    why = at ? 'Cycling distance with manageable forecast conditions. Prefer quieter streets.' : 'Cycling distance. No forecast is available for this hour, so check conditions first.';
  } else if (d <= 2) {
    mode = 'walk';
    why = `It is short, but ${reason}. Keep it brief on quieter streets${dirty ? ' with a well-fitted N95-type mask' : ''}${trip.flexible ? ', or move it to a better time' : ''}.`;
  } else if (trip.usualMode === 'metro' || d > 4) {
    mode = 'metro';
    why = `${exposed ? `Because ${reason}, ` : ''}${exposed ? 'public transport' : 'Public transport'} (metro or bus) limits open-air exertion and has lower emissions per person.`;
  } else {
    mode = 'bus';
    why = `Because ${reason}, a bus or shared ride is gentler than cycling or walking this distance.`;
  }
  let betterTime: HourWindow | null = null;
  if (trip.flexible && at) {
    const candidates = upcomingHours(s, 24, now).filter((x) => {
      const h = hourIn(x.time, s.location.timezone);
      return h >= 6 && h <= 21;
    });
    const best = candidates.sort((a, b) => a.score - b.score)[0];
    if (best && best.score < at.score * 0.8) betterTime = best;
  }
  const saving = estimateSavings({ mode, baseline: trip.usualMode, distanceKm: d, occupancy: 1 });
  return {
    trip, mode, why, conditions: at, betterTime, avoidedKg: saving.avoidedKg,
    assumption: EMISSION_FACTORS[mode].perVehicle || EMISSION_FACTORS[trip.usualMode].kgPerKm > 0 ? saving.assumption : '',
  };
}

export function consolidationTips(trips: Trip[]): string[] {
  const short = trips.filter((t) => t.distanceKm <= 8);
  const out: string[] = [];
  for (let i = 0; i < short.length; i++)
    for (let j = i + 1; j < short.length; j++) {
      const a = short[i]!, b = short[j]!;
      const gap = Math.abs(toMin(a.time) - toMin(b.time));
      if (gap <= 120 && (a.flexible || b.flexible)) out.push(`“${a.label}” and “${b.label}” are within two hours: consider combining them into one outing to cut travel.`);
    }
  return out.slice(0, 3);
}
const toMin = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return h * 60 + m; };

export function dailyChecklist(s: EnvironmentSnapshot): { id: string; label: string; why: string }[] {
  const level = s.reading?.category?.level ?? null;
  const temp = s.weather?.temperature ?? null;
  const list = [
    { id: 'check-air', label: 'Check air quality before heading out', why: 'Conditions change through the day.' },
    level != null && level >= 3
      ? { id: 'mask', label: 'Pack a well-fitted N95-type mask', why: 'Air is polluted now; a sealed mask filters many particles.' }
      : { id: 'active', label: 'Walk or cycle one short trip', why: 'A zero-tailpipe choice, if conditions on the way are comfortable.' },
    { id: 'transit', label: 'Use public transport or share one ride', why: 'Fewer vehicles per traveller means lower emissions.' },
    temp != null && temp >= 28
      ? { id: 'cooling', label: 'Set the AC around 24–26 °C and use fans', why: 'A higher setpoint uses less electricity.' }
      : temp != null && temp <= 15
        ? { id: 'heating', label: 'Layer up instead of burning wood or coal for warmth', why: 'Open fires add smoke indoors and out.' }
        : { id: 'daylight', label: 'Use daylight and natural airflow where air allows', why: 'Less electricity use.' },
    { id: 'idle', label: 'Switch off the engine at long stops', why: 'Idling emits pollution without moving you.' },
    { id: 'standby', label: 'Switch off idle appliances at the socket', why: 'Standby power adds up.' },
    { id: 'burn', label: 'No burning of waste or leaves', why: 'Smoke affects everyone nearby.' },
  ];
  return list;
}
