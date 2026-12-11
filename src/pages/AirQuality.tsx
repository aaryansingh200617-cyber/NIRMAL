import { useComparison } from '../hooks/useComparison';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { TrendChart } from '../components/charts/TrendChart';
import { CategoryBadge, PageHeader, ReadingMeta, SourceTrail } from '../components/common';
import { CompareCard } from '../components/common/Compare';
import { NeedsData } from '../components/common/NeedsData';
import { AqiCard } from '../components/dashboard/AqiCard';
import { PollutantCard } from '../components/dashboard/Readings';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { useApp } from '../context/AppContext';
import type { EnvironmentSnapshot, PollutantId } from '../types';
import { ruleAdvice, upcomingHours } from '../utils/advice';
import { categoryFor, POLLUTANTS, STANDARD_LABEL } from '../utils/aqi/categories';
import { dayKey, fmtDateTime, fmtDateTimeFull, fmtHour } from '../utils/format';

/** Daily summaries of the hourly series. */
function daily(s: EnvironmentSnapshot) {
  const tz = s.location.timezone;
  const days = new Map<string, { time: string; aqi: number[]; pm25: number[]; forecast: number; n: number }>();
  for (const p of s.series) {
    const k = dayKey(p.time, tz);
    const d = days.get(k) ?? { time: p.time, aqi: [], pm25: [], forecast: 0, n: 0 };
    if (p.aqi != null) d.aqi.push(p.aqi);
    if (p.pm25 != null) d.pm25.push(p.pm25);
    d.forecast += p.kind === 'forecast' ? 1 : 0;
    d.n++;
    days.set(k, d);
  }
  const today = dayKey(new Date().toISOString(), tz);
  return [...days.entries()].filter(([, d]) => d.n >= 18 && d.aqi.length > 0).map(([k, d]) => ({
    key: k, time: d.time,
    type: k === today ? 'Today (estimate + forecast)' : k > today ? 'Forecast' : s.illustrative ? 'Sample' : 'Model estimate',
    min: Math.min(...d.aqi), max: Math.max(...d.aqi),
    pm25: d.pm25.length ? Math.round(d.pm25.reduce((a, b) => a + b, 0) / d.pm25.length) : null,
  }));
}

function report(s: EnvironmentSnapshot, prefs: Parameters<typeof ruleAdvice>[1]) {
  const r = s.reading!;
  const advice = ruleAdvice(s, { ...prefs, language: 'en' })!;
  const tz = s.location.timezone;
  const measuredAt = fmtDateTimeFull(r.timestamp, tz);
  const retrievedAt = fmtDateTimeFull(r.retrievedAt ?? s.fetchedAt, tz);
  const station = r.stationName ? `${r.stationName}${r.distanceKm != null ? ` (${r.distanceKm} km)` : ''}` : undefined;
  return import('../utils/report').then(({ downloadReport }) => downloadReport(
    `NIRMAL air report: ${s.location.name}`,
    [
      `${r.illustrative ? 'ILLUSTRATIVE, NOT LIVE. ' : ''}${STANDARD_LABEL[r.standard]}: ${r.aqi} (${r.category?.label})`,
      `Generated: ${fmtDateTime(new Date().toISOString(), tz)}`,
    ],
    [
      {
        heading: 'Pollutants',
        lines: r.pollutants.map(
          (p) =>
            `${POLLUTANTS[p.id].label}: ${Math.round(p.value * 100) / 100} ${p.unit} (${p.averaging})${p.quality === 'suspect' ? ' - SUSPECT, not used' : ''} | Source: ${r.sourceLabel}${station ? `, ${station}` : ''} | Measured: ${measuredAt} | Retrieved: ${retrievedAt}`,
        ),
      },
      { heading: 'Precautions', lines: advice.health_precautions.map((i) => `- ${i.action} Why: ${i.why}`) },
      { heading: 'Outdoor activity', lines: [advice.outdoor_activity_advice] },
      { heading: 'Indoors', lines: advice.indoor_recommendations.map((i) => `- ${i.action} Why: ${i.why}`) },
      { heading: 'Next 12 hours: PM2.5 forecast (µg/m3)', lines: upcomingHours(s, 12).map((h) => `${fmtHour(h.time, tz, true)}: ${h.pm25}`) },
      { heading: 'Data limitations', lines: advice.data_limitations },
    ],
    `nirmal-${dayKey(new Date().toISOString(), tz)}.pdf`,
    {
      source: r.sourceLabel,
      station,
      measuredAt,
      retrievedAt,
      standard: STANDARD_LABEL[r.standard],
    },
  ));
}

export default function AirQuality() {
  const { prefs } = useApp();
  const comparison = useComparison();
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <PageHeader title="Air Quality" subtitle="Every pollutant, recent history, the forecast and comparisons." />
      <NeedsData>
        {(s) => {
          const days = daily(s);
          return (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" disabled={exporting} onClick={() => { setExporting(true); setError(''); report(s, prefs).catch(() => setError('The PDF could not be created.')).finally(() => setExporting(false)); }}><Download />{exporting ? 'Preparing…' : 'Download PDF report'}</Button>
                {prefs.language === 'hi' && <span className="text-xs text-muted">The PDF is in English.</span>}
                {error && <span role="alert" className="text-sm text-danger-ink">{error}</span>}
              </div>
              <AqiCard snapshot={s} />
              <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2 xl:grid-cols-4">
                {(Object.keys(POLLUTANTS) as PollutantId[]).map((id) => <PollutantCard key={id} snapshot={s} id={id} />)}
              </div>
              <TrendChart snapshot={s} title="History: past 7 days" past={168} ahead={0} allowStation={false} />
              <TrendChart snapshot={s} title="Forecast: next 4 days" past={0} ahead={96} allowStation={false} />
              {s.stationSeries.length > 1 && <TrendChart snapshot={s} title="Station: past 48 hours" past={48} ahead={0} />}
              <Card>
                <CardTitle>Day by day</CardTitle>
                {days.length === 0 ? (
                  <p className="text-sm text-muted">Daily summaries are unavailable.</p>
                ) : (
                  <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Daily summary table">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <thead><tr className="text-muted"><th className="py-1 font-medium">Day</th><th className="font-medium">Type</th><th className="font-medium">Hourly AQI range</th><th className="font-medium">Worst category</th><th className="font-medium">Mean PM2.5 (µg/m³)</th></tr></thead>
                      <tbody>
                        {days.map((d) => (
                          <tr key={d.key} className="border-t border-line">
                            <th scope="row" className="py-2 font-medium">{new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: s.location.timezone }).format(new Date(d.time))}</th>
                            <td className="text-muted">{d.type}</td><td className="tabular-nums">{d.min}–{d.max}</td>
                            <td><CategoryBadge category={categoryFor(d.max, s.standard)} className="text-xs" /></td><td className="tabular-nums">{d.pm25 ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-2 text-xs text-muted">{s.illustrative ? 'Illustrative, not live.' : 'Source: Open-Meteo model estimates and forecasts.'} {STANDARD_LABEL[s.standard]}. Loaded {fmtDateTime(s.fetchedAt, s.location.timezone)}.</p>
              </Card>
              <CompareCard rows={comparison} />
              <Card><SourceTrail snapshot={s} /><div className="mt-3"><ReadingMeta reading={s.reading!} timeZone={s.location.timezone} /></div></Card>
            </>
          );
        }}
      </NeedsData>
    </>
  );
}
