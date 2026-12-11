import { useId, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartLine } from 'lucide-react';
import type { AqiStandard, EnvironmentSnapshot, SeriesPoint } from '../../types';
import { CATEGORIES, categoryFor, STANDARD_LABEL, STANDARD_SHORT } from '../../utils/aqi/categories';
import { fmtHour } from '../../utils/format';
import { EmptyState, ReadingMeta } from '../common';
import { Card, CardTitle } from '../ui/card';
import { Segmented } from '../ui/tabs';

type Metric = 'aqi' | 'pm';
type WindowFilter = 'all' | 'past' | 'forecast';
const COLORS = { pm25: '#10b981', pm10: '#3b82f6', aqiFallback: '#16845b' };

interface Props {
  snapshot: EnvironmentSnapshot;
  title: string;
  /** Hours before and after now. */
  past: number;
  ahead: number;
  allowStation?: boolean;
}

interface ChartRow {
  t: number;
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
  aqiF: number | null;
  pm25F: number | null;
  pm10F: number | null;
  isForecast: boolean;
}

function CustomTooltip({
  active,
  payload,
  label,
  tz,
  standard,
  metric,
}: {
  active?: boolean;
  payload?: { dataKey?: string; value?: number | null; color?: string; name?: string }[];
  label?: number;
  tz?: string;
  standard: AqiStandard;
  metric: Metric;
}) {
  if (!active || !payload?.length || label == null) return null;

  // Deduplicate bridged past/forecast keys
  const seen = new Set<string>();
  const items = payload.filter((p) => {
    if (p.value == null || !p.dataKey) return false;
    const base = String(p.dataKey).replace(/F$/, '');
    if (seen.has(base)) return false;
    seen.add(base);
    return true;
  });

  if (!items.length) return null;

  const isForecast = payload.some((p) => String(p.dataKey).endsWith('F') && p.value != null) &&
    !payload.some((p) => !String(p.dataKey).endsWith('F') && p.value != null);

  const aqiVal = items.find((i) => String(i.dataKey).startsWith('aqi'))?.value;
  const cat = aqiVal != null ? categoryFor(Math.round(aqiVal), standard) : null;

  return (
    <div className="rounded-2xl border border-line bg-surface/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md">
      <p className="mb-1.5 flex items-center justify-between gap-3 font-semibold text-ink">
        <span>{fmtHour(new Date(Number(label)).toISOString(), tz, true)}</span>
        <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-medium text-muted">
          {isForecast ? 'Forecast' : 'Observed'}
        </span>
      </p>

      {metric === 'aqi' && aqiVal != null && cat ? (
        <div className="flex items-center gap-2">
          <span
            className="inline-block size-2.5 shrink-0 rounded-full"
            style={{ background: cat.color }}
          />
          <span className="text-base font-bold tabular-nums text-ink">
            {Math.round(aqiVal)}
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{ background: cat.color, color: cat.textOn }}
          >
            {cat.label}
          </span>
        </div>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => {
            const base = String(item.dataKey).replace(/F$/, '');
            const color = base === 'pm25' ? COLORS.pm25 : COLORS.pm10;
            const title = base === 'pm25' ? 'PM2.5' : 'PM10';
            return (
              <li key={base} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="inline-block size-2.5 rounded-full" style={{ background: color }} />
                  {title}
                </span>
                <span className="font-bold tabular-nums text-ink">
                  {Math.round(Number(item.value))} µg/m³
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function TrendChart({ snapshot, title, past, ahead, allowStation = true }: Props) {
  const uid = useId().replace(/:/g, '');
  const [metric, setMetric] = useState<Metric>('aqi');
  const hasStation = allowStation && snapshot.stationSeries.length > 1 && past > 0;
  const [source, setSource] = useState<'station' | 'model'>('station');
  const useStation = hasStation && source === 'station';
  const [win, setWin] = useState<WindowFilter>('all');
  const [table, setTable] = useState(false);
  const [pinned, setPinned] = useState<ChartRow | null>(null);
  const tz = snapshot.location.timezone;
  const now = Date.now();

  const data = useMemo<ChartRow[]>(() => {
    const raw: SeriesPoint[] = useStation ? snapshot.stationSeries : snapshot.series;
    const rows = raw.filter((p) => {
      const t = Date.parse(p.time);
      if (t < now - past * 3_600_000 - 1 || t > now + ahead * 3_600_000) return false;
      if (win === 'past') return p.kind !== 'forecast';
      if (win === 'forecast') return p.kind === 'forecast';
      return true;
    });
    const lastPast = rows.reduce((last, p, i) => (p.kind !== 'forecast' ? i : last), -1);
    return rows.map((p, i) => {
      const f = p.kind === 'forecast';
      const bridge = win === 'all' && i === lastPast;
      return {
        t: Date.parse(p.time),
        aqi: f ? null : p.aqi,
        pm25: f ? null : p.pm25,
        pm10: f ? null : p.pm10,
        aqiF: f || bridge ? p.aqi : null,
        pm25F: f || bridge ? p.pm25 : null,
        pm10F: f || bridge ? p.pm10 : null,
        isForecast: f,
      };
    });
  }, [snapshot, useStation, past, ahead, win]); // eslint-disable-line react-hooks/exhaustive-deps

  // Build dynamic vertical AQI color stops matching the visible data range
  const aqiStops = useMemo(() => {
    const vals = data
      .flatMap((d) => [d.aqi, d.aqiF])
      .filter((v): v is number => v != null);
    if (!vals.length) return [{ offset: '0%', color: COLORS.aqiFallback }];
    const min = Math.min(...vals);
    const max = Math.max(...vals, min + 1);
    const cats = CATEGORIES[snapshot.standard];
    const stops: { offset: string; color: string }[] = [];
    // Top of SVG = max value (0%), Bottom = min value (100%)
    for (const c of [...cats].reverse()) {
      const mid = Math.min(max, Math.max(min, (c.min + Math.min(c.max, max)) / 2));
      const pct = Math.round(((max - mid) / (max - min)) * 100);
      stops.push({ offset: `${Math.max(0, Math.min(100, pct))}%`, color: c.color });
    }
    return stops;
  }, [data, snapshot.standard]);

  const keys = metric === 'aqi' ? (['aqi'] as const) : (['pm25', 'pm10'] as const);
  const hasData = data.some((d) => keys.some((k) => d[k] != null || d[`${k}F`] != null));
  const names = { aqi: STANDARD_SHORT[snapshot.standard], pm25: 'PM2.5', pm10: 'PM10' };
  const unit = metric === 'aqi' ? 'index points' : 'µg/m³, hourly';
  const label = snapshot.illustrative
    ? 'Illustrative, not live'
    : useStation
      ? 'OpenAQ measurement'
      : past > 0 && ahead > 0
        ? 'Model estimate + Forecast'
        : ahead > 0
          ? 'Forecast'
          : 'Model estimate';
  const showFuture = ahead > 0 && !useStation && win !== 'past';
  const multiDay = past + ahead > 60;
  const canFilterWindow = past > 0 && ahead > 0 && !useStation;
  const chartReading = snapshot.reading
    ? {
        ...snapshot.reading,
        sourceKind: snapshot.illustrative
          ? ('sample' as const)
          : useStation
            ? ('openaq' as const)
            : past === 0 && ahead > 0
              ? ('forecast' as const)
              : ('model' as const),
        sourceLabel: label,
        retrievedAt: snapshot.reading.retrievedAt ?? snapshot.fetchedAt,
      }
    : null;

  const pinnedAqi = pinned ? (pinned.aqi ?? pinned.aqiF) : null;
  const pinnedCat = pinnedAqi != null ? categoryFor(Math.round(pinnedAqi), snapshot.standard) : null;

  return (
    <Card>
      <CardTitle
        icon={<ChartLine />}
        action={
          <Segmented<Metric>
            label={`${title}: measure`}
            value={metric}
            onChange={(m) => { setMetric(m); setPinned(null); }}
            options={[['aqi', 'AQI'], ['pm', 'PM2.5 & PM10']]}
          />
        }
      >
        {title}
      </CardTitle>

      <div className="mb-3 space-y-1">
        {chartReading ? (
          <ReadingMeta reading={chartReading} timeZone={tz} units={unit} />
        ) : (
          <p className="text-xs text-muted">
            {label} · {unit} · {STANDARD_LABEL[snapshot.standard]} · times in {tz ?? 'local time'} · retrieved{' '}
            {fmtHour(snapshot.fetchedAt, tz)}
          </p>
        )}
        {showFuture && <p className="text-xs text-muted">Dashed line = forecast.</p>}
      </div>

      {/* Interactive source & time-window controls */}
      {(hasStation || canFilterWindow) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          {hasStation && (
            <div className="flex flex-wrap gap-1.5">
              {(['station', 'model'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={source === s}
                  onClick={() => { setSource(s); setPinned(null); }}
                  className={`rounded-full border px-3 py-1 font-medium transition-colors ${
                    source === s ? 'border-primary bg-mint text-primary-dark' : 'border-line text-muted hover:bg-bg'
                  }`}
                >
                  {s === 'station' ? 'Station measurements' : 'Model & forecast'}
                </button>
              ))}
            </div>
          )}
          {canFilterWindow && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time window">
              {([['all', 'All'], ['past', 'Past'], ['forecast', 'Forecast']] as const).map(([k, txt]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={win === k}
                  onClick={() => { setWin(k); setPinned(null); }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    win === k ? 'border-primary bg-mint text-primary-dark' : 'border-line text-muted hover:bg-bg'
                  }`}
                >
                  {txt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live pinned/tapped point summary (great for mobile touch!) */}
      {pinned && !table && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-bg/70 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">
              {fmtHour(new Date(pinned.t).toISOString(), tz, true)}
            </span>
            {metric === 'aqi' && pinnedAqi != null && pinnedCat ? (
              <>
                <span className="font-bold tabular-nums text-ink">{Math.round(pinnedAqi)}</span>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{ background: pinnedCat.color, color: pinnedCat.textOn }}
                >
                  {pinnedCat.label}
                </span>
              </>
            ) : (
              <span className="tabular-nums text-ink">
                PM2.5: <strong>{Math.round(pinned.pm25 ?? pinned.pm25F ?? 0)}</strong> · PM10:{' '}
                <strong>{Math.round(pinned.pm10 ?? pinned.pm10F ?? 0)}</strong> µg/m³
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPinned(null)}
            className="font-medium text-primary-dark underline"
          >
            Clear
          </button>
        </div>
      )}

      {!hasData ? (
        <EmptyState title="No data for this chart">
          {metric === 'aqi'
            ? 'There are not enough hourly values to calculate an index for this period.'
            : 'The source returned no particulate values for this period.'}
        </EmptyState>
      ) : table ? (
        <div className="relative max-h-72 overflow-auto" tabIndex={0} role="region" aria-label={`${title} data table`}>
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface">
              <tr>
                <th className="py-1">Time</th>
                <th>Type</th>
                {keys.map((k) => <th key={k}>{names[k]}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => {
                const f = keys.every((k) => d[k] == null);
                return (
                  <tr key={d.t} className="border-t border-line">
                    <td className="py-1">{fmtHour(new Date(d.t).toISOString(), tz, true)}</td>
                    <td>{f ? 'Forecast' : useStation ? 'Measured' : 'Estimate'}</td>
                    {keys.map((k) => (
                      <td key={k} className="tabular-nums">{d[k] ?? d[`${k}F`] ?? '—'}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="h-64 w-full sm:h-72"
          role="img"
          aria-label={`${title}. ${names[keys[0]]} over time. Hover or tap points to inspect values, or use “Show as table”.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 16, right: 10, bottom: 0, left: -12 }}
              onClick={(state) => {
                const idx = state?.activeTooltipIndex;
                if (typeof idx === 'number' && data[idx]) setPinned(data[idx]!);
              }}
            >
              <defs>
                <linearGradient id={`aqi-stroke-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  {aqiStops.map((s, i) => (
                    <stop key={i} offset={s.offset} stopColor={s.color} />
                  ))}
                </linearGradient>
                <linearGradient id={`aqi-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  {aqiStops.map((s, i) => (
                    <stop key={i} offset={s.offset} stopColor={s.color} stopOpacity={0.32} />
                  ))}
                  <stop offset="100%" stopColor={aqiStops[aqiStops.length - 1]?.color ?? COLORS.aqiFallback} stopOpacity={0.04} />
                </linearGradient>
                <linearGradient id={`pm25-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS.pm25} stopOpacity={0.38} />
                  <stop offset="100%" stopColor={COLORS.pm25} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`pm10-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS.pm10} stopOpacity={0.32} />
                  <stop offset="100%" stopColor={COLORS.pm10} stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid stroke="#e5ebe8" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={['dataMin', 'dataMax']}
                scale="time"
                tickFormatter={(t: number) =>
                  multiDay
                    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: tz }).format(t)
                    : fmtHour(new Date(t).toISOString(), tz)
                }
                tick={{ fontSize: 11, fill: '#51655d' }}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis tick={{ fontSize: 11, fill: '#51655d' }} tickLine={false} axisLine={false} width={44} />
              <Tooltip
                cursor={{ stroke: '#16845b', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                content={<CustomTooltip tz={tz} standard={snapshot.standard} metric={metric} />}
              />
              {metric === 'pm' && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
              {past > 0 && ahead > 0 && !useStation && win === 'all' && (
                <ReferenceLine
                  x={now}
                  stroke="#263b34"
                  strokeDasharray="3 3"
                  label={{ value: 'Now', position: 'top', fontSize: 11, fontWeight: 600, fill: '#263b34' }}
                />
              )}

              {metric === 'aqi' ? (
                <>
                  <Area
                    type="monotone"
                    dataKey="aqi"
                    name={names.aqi}
                    stroke={`url(#aqi-stroke-${uid})`}
                    strokeWidth={3}
                    fill={`url(#aqi-fill-${uid})`}
                    dot={false}
                    activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: '#16845b' }}
                    isAnimationActive
                    animationDuration={450}
                    connectNulls={false}
                  />
                  {showFuture && (
                    <Area
                      type="monotone"
                      dataKey="aqiF"
                      name={`${names.aqi} forecast`}
                      stroke={`url(#aqi-stroke-${uid})`}
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      fill={`url(#aqi-fill-${uid})`}
                      fillOpacity={0.55}
                      dot={false}
                      activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: '#16845b' }}
                      isAnimationActive
                      animationDuration={450}
                      legendType="none"
                    />
                  )}
                </>
              ) : (
                <>
                  <Area
                    type="monotone"
                    dataKey="pm25"
                    name={names.pm25}
                    stroke={COLORS.pm25}
                    strokeWidth={2.5}
                    fill={`url(#pm25-fill-${uid})`}
                    dot={false}
                    activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: COLORS.pm25 }}
                    isAnimationActive
                    animationDuration={450}
                    connectNulls={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="pm10"
                    name={names.pm10}
                    stroke={COLORS.pm10}
                    strokeWidth={2.5}
                    fill={`url(#pm10-fill-${uid})`}
                    dot={false}
                    activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: COLORS.pm10 }}
                    isAnimationActive
                    animationDuration={450}
                    connectNulls={false}
                  />
                  {showFuture && (
                    <>
                      <Area
                        type="monotone"
                        dataKey="pm25F"
                        name={`${names.pm25} forecast`}
                        stroke={COLORS.pm25}
                        strokeWidth={2}
                        strokeDasharray="6 4"
                        fill={`url(#pm25-fill-${uid})`}
                        fillOpacity={0.5}
                        dot={false}
                        activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: COLORS.pm25 }}
                        isAnimationActive
                        animationDuration={450}
                        legendType="none"
                      />
                      <Area
                        type="monotone"
                        dataKey="pm10F"
                        name={`${names.pm10} forecast`}
                        stroke={COLORS.pm10}
                        strokeWidth={2}
                        strokeDasharray="6 4"
                        fill={`url(#pm10-fill-${uid})`}
                        fillOpacity={0.5}
                        dot={false}
                        activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: COLORS.pm10 }}
                        isAnimationActive
                        animationDuration={450}
                        legendType="none"
                      />
                    </>
                  )}
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {hasData && (
          <button
            type="button"
            className="text-sm font-medium text-primary-dark underline"
            onClick={() => setTable((t) => !t)}
          >
            {table ? 'Show as chart' : 'Show as table'}
          </button>
        )}
        {!table && hasData && (
          <span className="text-xs text-muted">Hover or tap any point to inspect</span>
        )}
      </div>
    </Card>
  );
}
