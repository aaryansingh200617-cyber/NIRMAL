/** Builds the minimal, validated payload sent to the AI. No names or coordinates. */
import type { AdvisorInput } from '../../supabase/functions/_shared/ai.ts';
import type { EnvironmentSnapshot, Language, Preferences } from '../types';
import { STANDARD_LABEL } from './aqi/categories';
import { fmtHour } from './format';
import { upcomingHours } from './advice';

export function buildAdvisorInput(
  s: EnvironmentSnapshot,
  prefs: Pick<Preferences, 'activity' | 'audience' | 'sensitivities'>,
  language: Language,
): AdvisorInput | null {
  const r = s.reading;
  if (!r || r.aqi == null || !r.category) return null;
  const pm = (id: 'pm25' | 'pm10') => r.pollutants.find((p) => p.id === id && p.quality === 'ok');
  const unit = (pm('pm25') ?? pm('pm10'))?.unit === 'sub-index' ? 'sub-index' : 'µg/m³';
  const round = (v: number | null | undefined) => (v == null ? null : Math.round(v * 10) / 10);
  const w = s.weather;
  const tz = s.location.timezone;
  return {
    location: s.location.via === 'device' ? s.location.name.replace(/^Your location$/, 'the selected area') : s.location.name,
    aqi: r.aqi,
    aqi_standard: STANDARD_LABEL[r.standard],
    aqi_category: r.category.label,
    severity_level: r.category.level,
    data_source: r.illustrative ? 'Illustrative sample data, not live' : r.sourceLabel,
    timestamp: r.timestamp,
    measured_at: r.timestamp,
    retrieved_at: r.retrievedAt ?? s.fetchedAt,
    local_time: fmtHour(r.timestamp, tz),
    pm25: round(pm('pm25')?.value),
    pm10: round(pm('pm10')?.value),
    pm_unit: unit,
    weather: w ? { temperature_c: round(w.temperature), humidity_pct: round(w.humidity), wind_kmh: round(w.windSpeed) } : null,
    user_preferences: { activity: prefs.activity, audience: prefs.audience, sensitivities: prefs.sensitivities },
    missing_pollutants: r.missing,
    hourly_outlook: upcomingHours(s, 12).slice(0, 12).map((h) => ({ time: fmtHour(h.time, tz), pm25_forecast_ugm3: h.pm25 })),
    language,
  };
}
