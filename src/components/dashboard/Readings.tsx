import { ArrowDownRight, ArrowRight, ArrowUpRight, Droplets, Thermometer, TriangleAlert, Wind } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EnvironmentSnapshot, PollutantId, SeriesPoint } from '../../types';
import { POLLUTANTS, STANDARD_LABEL } from '../../utils/aqi/categories';
import { fmtDateTime, fmtNum } from '../../utils/format';
import { ReadingMeta, Tag } from '../common';
import { Card, CardTitle } from '../ui/card';

export function PollutantCard({ snapshot, id }: { snapshot: EnvironmentSnapshot; id: PollutantId }) {
  const r = snapshot.reading!;
  const p = r.pollutants.find((x) => x.id === id);
  const info = POLLUTANTS[id];
  const digits = id === 'co' ? 2 : 0;
  return (
    <Card className="p-4">
      <h3 className="text-sm text-muted">{info.label} <span className="font-normal">· {info.name}</span></h3>
      {p ? (
        <>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            <span className={p.quality === 'suspect' ? 'line-through decoration-2' : ''}>{fmtNum(p.value, digits)}</span>{' '}
            <span className="text-sm font-medium text-muted">{p.unit === 'sub-index' ? 'sub-index (0–500)' : p.unit}</span>
          </p>
          {p.quality === 'suspect' ? (
            <p className="mt-1 text-xs text-danger-ink"><TriangleAlert className="mr-1 inline size-3.5" aria-hidden />Suspect value, not used: {p.issues.join(' ')}</p>
          ) : (
            <p className="mt-1 text-xs text-muted">{p.averaging}{p.latest != null ? ` · latest hour ${fmtNum(p.latest, digits)}` : ''}{p.unit !== 'sub-index' && p.subIndex != null ? ` · sub-index ${p.subIndex}` : ''}</p>
          )}
          <ReadingMeta
            reading={r}
            timeZone={snapshot.location.timezone}
            units={p.unit === 'sub-index' ? 'sub-index (0–500)' : p.unit}
            className="mt-2"
          />
        </>
      ) : (
        <>
          <p className="mt-1 text-2xl font-bold text-muted">—</p>
          <p className="mt-1 text-xs text-muted">Not available from {r.sourceLabel.toLowerCase() === 'model estimate' ? 'the model here' : 'this source'}.</p>
        </>
      )}
    </Card>
  );
}

function WeatherCard({ snapshot, icon, label, value, unit, extra }: { snapshot: EnvironmentSnapshot; icon: ReactNode; label: string; value: number | null; unit: string; extra?: string }) {
  const w = snapshot.weather;
  return (
    <Card className="p-4">
      <h3 className="flex items-center gap-1.5 text-sm text-muted [&_svg]:size-4">{icon}{label}</h3>
      {w && value != null ? (
        <>
          <p className="mt-1 text-2xl font-bold tabular-nums">{fmtNum(value, 1)} <span className="text-sm font-medium text-muted">{unit}</span></p>
          {extra && <p className="mt-1 text-xs text-muted">{extra}</p>}
          <p className="mt-2 text-xs text-muted"><Tag tone={w.illustrative ? 'warning' : 'neutral'}>{w.sourceLabel}</Tag> {fmtDateTime(w.timestamp, snapshot.location.timezone)}</p>
        </>
      ) : (
        <><p className="mt-1 text-2xl font-bold text-muted">—</p><p className="mt-1 text-xs text-muted">Weather is unavailable right now.</p></>
      )}
    </Card>
  );
}

const compass = (d: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];

export const TemperatureCard = ({ snapshot }: { snapshot: EnvironmentSnapshot }) => <WeatherCard snapshot={snapshot} icon={<Thermometer aria-hidden />} label="Temperature" value={snapshot.weather?.temperature ?? null} unit="°C" />;
export const HumidityCard = ({ snapshot }: { snapshot: EnvironmentSnapshot }) => <WeatherCard snapshot={snapshot} icon={<Droplets aria-hidden />} label="Humidity" value={snapshot.weather?.humidity ?? null} unit="%" />;
export const WindCard = ({ snapshot }: { snapshot: EnvironmentSnapshot }) => (
  <WeatherCard snapshot={snapshot} icon={<Wind aria-hidden />} label="Wind" value={snapshot.weather?.windSpeed ?? null} unit="km/h" extra={snapshot.weather?.windDirection != null ? `From the ${compass(snapshot.weather.windDirection)}` : undefined} />
);

export function ComparisonCard({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const station = snapshot.stationSeries.length > 1;
  const series = station ? snapshot.stationSeries : snapshot.series.filter((p) => p.kind !== 'forecast');
  const now = series[series.length - 1];
  const at = (h: number): SeriesPoint | undefined => now && series.find((p) => Math.abs(Date.parse(now.time) - h * 3_600_000 - Date.parse(p.time)) < 30 * 60_000);
  const label = snapshot.illustrative ? 'Illustrative, not live' : station ? 'OpenAQ measurement' : 'Model estimate';
  const std = snapshot.standard;
  return (
    <Card>
      <CardTitle>Compared with earlier hours</CardTitle>
      {!now ? (
        <p className="text-sm text-muted">No hourly history is available.</p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="py-1 font-medium">Versus</th><th className="font-medium">AQI</th><th className="font-medium">PM2.5 (µg/m³, 1 h)</th></tr></thead>
            <tbody>
              {[1, 3, 24].map((h) => {
                const then = at(h);
                return (
                  <tr key={h} className="border-t border-line">
                    <th scope="row" className="py-2 text-left font-medium">{h} h ago</th>
                    <td><Delta now={now.aqi} then={then?.aqi} /></td>
                    <td><Delta now={now.pm25} then={then?.pm25} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted"><Tag tone={snapshot.illustrative ? 'warning' : 'neutral'}>{label}</Tag> Latest point {fmtDateTime(now.time, snapshot.location.timezone)} · {STANDARD_LABEL[std]}. Compares this series with itself.</p>
        </>
      )}
    </Card>
  );
}

function Delta({ now, then }: { now: number | null | undefined; then: number | null | undefined }) {
  if (now == null || then == null) return <span className="text-muted">—</span>;
  const d = Math.round(now - then);
  const Icon = d > 2 ? ArrowUpRight : d < -2 ? ArrowDownRight : ArrowRight;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 tabular-nums">
      <Icon className={`size-4 ${d > 2 ? 'text-danger-ink' : d < -2 ? 'text-primary' : 'text-muted'}`} aria-hidden />
      {d > 2 ? `up ${d}` : d < -2 ? `down ${-d}` : 'about the same'} <span className="text-muted">(was {Math.round(then)})</span>
    </span>
  );
}
