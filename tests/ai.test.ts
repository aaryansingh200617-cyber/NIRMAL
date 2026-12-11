import { describe, expect, it } from 'vitest';
import { guardAdvisorOutput, guardChatReply, parseAdvisorOutput, unapprovedNumbers, validateAdvisorInput, validateChatRequest, type AdvisorInput, type AdvisorOutput } from '../supabase/functions/_shared/ai.ts';
import { sampleSnapshot } from '../src/services/sample';
import { activityVerdicts, effectiveLevel, ruleAdvice } from '../src/utils/advice';
import { buildAdvisorInput } from '../src/utils/aiInput';
import { defaultPreferences } from '../src/services/userData';
import { guideReply } from '../src/utils/guide';

const input: AdvisorInput = {
  location: 'Pune', aqi: 156, aqi_standard: 'India National AQI (CPCB)', aqi_category: 'Moderately polluted', severity_level: 2,
  data_source: 'Model estimate', timestamp: '2026-11-27T01:30:00Z', local_time: '07:00', pm25: 77.4, pm10: 130, pm_unit: 'µg/m³',
  weather: { temperature_c: 18.2, humidity_pct: 61, wind_kmh: 5 }, user_preferences: { activity: 'jogging', audience: 'adult', sensitivities: [] },
  missing_pollutants: ['nh3'], hourly_outlook: [{ time: '14:00', pm25_forecast_ugm3: 48 }], language: 'en',
};

describe('number guard', () => {
  it.each([
    'AQI is 156 and PM2.5 is 77.4 µg/m³.', 'PM10 is 130.', 'It is 18 °C with 61% humidity.', 'Wear an N95 mask; PM2.5 is a 24-hour concern.',
    'Particles under 2.5 micrometres matter.', 'Try 14:00, when the forecast is 48.', 'Around 2 pm looks better.', 'Keep humidity at 40–60%.',
    'PM2.5 का स्तर ७७ है।',
  ])('accepts: %s', (t) => expect(unapprovedNumbers(t, input)).toEqual([]));
  it.each(['The AQI is 320.', 'PM2.5 is 15 µg/m³ above the limit.', 'Go out after 6 pm.', 'Exercise for 30 minutes.', 'AQI ३०० है।'])('rejects: %s', (t) =>
    expect(unapprovedNumbers(t, input).length).toBeGreaterThan(0));
  it('allows quoted category ranges only when supplied', () => {
    expect(unapprovedNumbers('Moderate covers 101–200.', input, [{ min: 101, max: 200 }])).toEqual([]);
    expect(unapprovedNumbers('The AQI is 200.', input, [{ min: 101, max: 200 }])).toEqual([200]);
  });
  it('allows no figures without data', () => expect(unapprovedNumbers('AQI is 90.', null)).toEqual([90]));
  it('removes only the offending chat sentences', () => {
    const r = guardChatReply('AQI is 156. Yesterday it was 290. Take it easy.', input, []);
    expect(r.removed).toBe(1);
    expect(r.reply).toContain('Take it easy');
    expect(r.reply).not.toContain('290');
  });
});

describe('AI schema', () => {
  const output: AdvisorOutput = {
    air_quality_summary: 'AQI is 999.', health_precautions: [{ action: 'Ease off', why: 'PM2.5 is 77.4.' }, { action: 'Stay in', why: 'PM2.5 is 500.' }],
    outdoor_activity_advice: 'Keep it light because particles are elevated.', indoor_recommendations: [], sustainable_alternatives: [], data_limitations: [],
  };
  it('requires a why on every item', () => {
    expect(parseAdvisorOutput(output)).not.toBeNull();
    expect(parseAdvisorOutput({ ...output, health_precautions: [{ action: 'x' }] })).toBeNull();
    expect(parseAdvisorOutput({ ...output, outdoor_activity_advice: 3 })).toBeNull();
  });
  it('replaces or drops invented figures', () => {
    const g = guardAdvisorOutput(output, input);
    expect(g.removed).toBe(2);
    expect(g.output.air_quality_summary).toContain('156');
    expect(g.output.health_precautions).toHaveLength(1);
  });
  it('validates input and strips unknown fields', () => {
    const v = validateAdvisorInput({ ...input, email: 'a@b.c', latitude: 18.5 });
    expect(v).not.toBeNull();
    expect(v).not.toHaveProperty('email');
    expect(v).not.toHaveProperty('latitude');
    expect(validateAdvisorInput({ ...input, aqi: 'high' })).toBeNull();
  });
  it('accepts valid measured_at and retrieved_at and rejects invalid ones', () => {
    const withTimes = { ...input, measured_at: '2026-11-27T01:30:00Z', retrieved_at: '2026-11-27T02:00:00Z' };
    const validated = validateAdvisorInput(withTimes);
    expect(validated).not.toBeNull();
    expect(validated?.measured_at).toBe('2026-11-27T01:30:00Z');
    expect(validated?.retrieved_at).toBe('2026-11-27T02:00:00Z');
    expect(validateAdvisorInput({ ...input, measured_at: 12345 })).toBeNull();
    expect(validateAdvisorInput({ ...input, retrieved_at: '' })).toBeNull();
    expect(unapprovedNumbers('AQI is 999 right now.', validated)).toEqual([999]);
  });
  it('validates chat requests', () => {
    const ok = { message: 'hi', language: 'en', history: [], context: null, unavailable_reason: null, reference_categories: [] };
    expect(validateChatRequest(ok)).not.toBeNull();
    expect(validateChatRequest({ ...ok, message: '' })).toBeNull();
  });
});

describe('sample data', () => {
  it('marks future hours as forecast so they are never treated as current', () => {
    const now = Date.now();
    for (const p of sampleSnapshot('cpcb', undefined, now).series) expect(p.kind === 'forecast').toBe(Date.parse(p.time) > now);
  });
});

describe('rules and pipeline', () => {
  const prefs = defaultPreferences();
  const snapshot = sampleSnapshot('cpcb');
  it('builds a minimal payload that passes server validation', () => {
    const built = buildAdvisorInput(snapshot, { ...prefs, displayName: 'Secret' } as typeof prefs, 'en')!;
    expect(validateAdvisorInput(built)).toEqual(built);
    expect(JSON.stringify(built)).not.toContain('Secret');
    expect(JSON.stringify(built)).not.toMatch(/latitude|longitude/);
  });
  it('treats sensitive people more cautiously without worsening good air', () => {
    expect(effectiveLevel(2, { audience: 'senior', sensitivities: [] })).toBe(3);
    expect(effectiveLevel(0, { audience: 'child', sensitivities: [] })).toBe(0);
  });
  it('postpones jogging in severe air', () => {
    const v = activityVerdicts(5, prefs, null, 'en').find((x) => x.key === 'jogging')!;
    expect(v.rating).toBe('avoid');
  });
  it('produces complete advice with reasons in both languages', () => {
    for (const language of ['en', 'hi'] as const) {
      const a = ruleAdvice(snapshot, { ...prefs, language })!;
      expect(parseAdvisorOutput(a)).not.toBeNull();
    }
  });
  it('guide answers with the source, and admits missing data', () => {
    expect(guideReply('Can I jog now?', snapshot, prefs, 'en').reply).toContain('Illustrative, not live');
    expect(guideReply('Can I jog now?', null, prefs, 'en').reply).toMatch(/could not get current air data/);
    expect(guideReply('What is PM2.5?', null, prefs, 'en').reply).toMatch(/2.5 micrometres/);
  });
});
