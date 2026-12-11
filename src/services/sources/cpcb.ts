/** CPCB station data (data.gov.in). The feed publishes sub-indices, not concentrations. */
import type { CpcbStation } from '../../../supabase/functions/_shared/cpcb-feed.ts';
import type { AqiReading, PollutantId, PollutantValue } from '../../types';
import { categoryFor } from '../../utils/aqi/categories';
import { cpcbFromSubIndices } from '../../utils/aqi/cpcb';
import { rangeIssues, timestampIssue } from '../../utils/validation';

const ALL: PollutantId[] = ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'nh3'];

export interface Converted {
  reading: AqiReading | null;
  problem: { status: 'stale' | 'insufficient'; message: string } | null;
}

export function cpcbReading(s: CpcbStation & { distanceKm?: number }, now = Date.now()): Converted {
  if (!s.lastUpdate) return { reading: null, problem: { status: 'stale', message: `${s.station}: no readable timestamp.` } };
  const stale = timestampIssue(s.lastUpdate, now);
  if (stale) return { reading: null, problem: { status: 'stale', message: `${s.station}: ${stale}` } };

  const pollutants: PollutantValue[] = [];
  for (const p of s.pollutants) {
    const id = p.id as PollutantId;
    if (p.avg == null || !ALL.includes(id)) continue;
    const issues = rangeIssues(id, p.avg, 'sub-index');
    if (p.min != null && p.max != null && (p.avg < p.min || p.avg > p.max))
      issues.push('Average falls outside the reported minimum and maximum.');
    pollutants.push({
      id, value: p.avg, unit: 'sub-index', issues,
      averaging: id === 'co' || id === 'o3' ? '8-hour basis' : '24-hour basis',
      quality: issues.length ? 'suspect' : 'ok',
      subIndex: issues.length ? null : Math.round(p.avg),
    });
  }
  const result = cpcbFromSubIndices(Object.fromEntries(pollutants.map((p) => [p.id, p.subIndex])));
  if (result.aqi == null)
    return { reading: null, problem: { status: 'insufficient', message: `${s.station}: ${result.reason}` } };

  const notes = ['The government feed publishes CPCB sub-index values (0–500), not pollutant concentrations.'];
  const suspect = pollutants.filter((p) => p.quality === 'suspect').length;
  if (suspect) notes.push(`${suspect} suspect value(s) are flagged and left out of the AQI.`);
  return {
    problem: null,
    reading: {
      sourceKind: 'cpcb',
      sourceLabel: 'CPCB station',
      sourceDetail: 'Central Pollution Control Board real-time feed via data.gov.in. Provisional, unverified data.',
      stationId: s.id,
      stationName: s.station,
      distanceKm: s.distanceKm,
      timestamp: s.lastUpdate,
      standard: 'cpcb',
      aqi: result.aqi,
      category: categoryFor(result.aqi, 'cpcb'),
      dominant: result.dominant,
      pollutants,
      missing: ALL.filter((id) => !pollutants.some((p) => p.id === id)),
      notes,
      illustrative: false,
    },
  };
}
