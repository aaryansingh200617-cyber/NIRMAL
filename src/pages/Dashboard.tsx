import { Link } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { MapPin, Target } from 'lucide-react';
import { AdvisoryCard } from '../components/ai/Advisory';
import { TrendChart } from '../components/charts/TrendChart';
import { CategoryBadge, PageHeader, Skeleton, Tag } from '../components/common';
import { NeedsData } from '../components/common/NeedsData';
import { ActivityAdvisor, BestTimes } from '../components/dashboard/ActivityAdvisor';
import { AqiCard } from '../components/dashboard/AqiCard';
import { ComparisonCard, HumidityCard, PollutantCard, TemperatureCard, WindCard } from '../components/dashboard/Readings';
import { herePoint, stationPoints } from '../components/map/stationPoints';
import { Card, CardTitle } from '../components/ui/card';
import { useApp } from '../context/AppContext';
import type { EnvironmentSnapshot, PollutantId } from '../types';
import { STANDARD_SHORT } from '../utils/aqi/categories';
import { dayKey, fmtDateTime } from '../utils/format';
import { dailyChecklist } from '../utils/planner';

const MapView = lazy(() => import('../components/map/MapView'));

export function Checklist({ snapshot, limit }: { snapshot: EnvironmentSnapshot; limit?: number }) {
  const { data, update } = useApp();
  const today = dayKey(new Date().toISOString(), snapshot.location.timezone);
  const done = data.checklist[today] ?? [];
  const all = dailyChecklist(snapshot);
  const items = limit ? all.slice(0, limit) : all;
  const count = items.filter((i) => done.includes(i.id)).length;
  return (
    <>
      <p className="mb-2 text-sm text-muted" role="status">{count} of {items.length} done today</p>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.id}>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-3 text-sm has-checked:bg-mint/50">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={done.includes(i.id)}
                onChange={(e) => update((d) => {
                  const current = d.checklist[today] ?? [];
                  // Keep only recent days so stored data stays small.
                  const recent = Object.fromEntries(Object.entries(d.checklist).sort().slice(-14));
                  return { checklist: { ...recent, [today]: e.target.checked ? [...current, i.id] : current.filter((x) => x !== i.id) } };
                })} />
              <span><span className="font-medium">{i.label}</span><span className="block text-xs text-muted">Why: {i.why}</span></span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Dashboard() {
  const { prefs } = useApp();
  return (
    <>
      <PageHeader title={prefs.displayName ? `Hello, ${prefs.displayName}` : 'Your air today'} subtitle="What the air is like, what it means for your day, and what you can do." />
      <NeedsData>
        {(s) => {
          const gases = (['no2', 'so2', 'co', 'o3', 'nh3'] as PollutantId[]).filter((id) => id !== 'nh3' || s.reading!.pollutants.some((p) => p.id === id));
          return (
            <>
              <AqiCard snapshot={s} />
              <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2 xl:grid-cols-4">
                <PollutantCard snapshot={s} id="pm25" /><PollutantCard snapshot={s} id="pm10" />
                <TemperatureCard snapshot={s} /><HumidityCard snapshot={s} />
              </div>
              <TrendChart snapshot={s} title="Daily trend" past={24} ahead={24} />
              <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2 xl:grid-cols-5">
                {gases.map((id) => <PollutantCard key={id} snapshot={s} id={id} />)}
                <WindCard snapshot={s} />
              </div>
              <ComparisonCard snapshot={s} />
              <AdvisoryCard snapshot={s} />
              <div className="grid items-start gap-4 xl:grid-cols-2"><ActivityAdvisor snapshot={s} /><BestTimes snapshot={s} /></div>
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                  <CardTitle icon={<MapPin />} action={<Link className="text-sm font-medium text-primary-dark underline" to="/app/map">Open map</Link>}>Nearby stations</CardTitle>
                  <Suspense fallback={<Skeleton className="h-64" />}>
                    <MapView className="h-64" zoom={10} center={[s.location.latitude, s.location.longitude]} points={s.stations.length ? stationPoints(s) : [herePoint(s)]} />
                  </Suspense>
                  {s.stations.length === 0 ? (
                    <p className="mt-3 text-sm text-muted">No station list is available ({s.attempts.find((a) => a.source === 'cpcb' || a.source === 'openaq')?.message ?? 'no stations found'}). The marker shows your selected place.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-line text-sm">
                      {s.stations.slice(0, 4).map((st) => (
                        <li key={st.id} className="flex items-center justify-between gap-2 py-2">
                          <span className="min-w-0"><span className="block truncate font-medium">{st.name}</span><span className="text-xs text-muted">{st.distanceKm} km{st.reading && <> · {st.reading.sourceLabel} · {fmtDateTime(st.reading.timestamp, s.location.timezone)}</>}</span></span>
                          {st.reading?.category ? <span className="flex shrink-0 flex-col items-end"><CategoryBadge category={st.reading.category} className="text-xs" /><span className="text-xs text-muted">{STANDARD_SHORT[st.reading.standard]} {st.reading.aqi}</span></span> : <Tag>No reading</Tag>}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card>
                  <CardTitle icon={<Target />} action={<Link className="text-sm font-medium text-primary-dark underline" to="/app/planner">Open planner</Link>}>Today’s sustainable goals</CardTitle>
                  <Checklist snapshot={s} limit={4} />
                </Card>
              </div>
            </>
          );
        }}
      </NeedsData>
    </>
  );
}
