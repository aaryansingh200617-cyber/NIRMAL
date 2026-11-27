import { Bus, CalendarCheck, Check, Lightbulb, Plus, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { Disclaimer, PageHeader, Tag } from '../components/common';
import { NeedsData } from '../components/common/NeedsData';
import { BestTimes } from '../components/dashboard/ActivityAdvisor';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { Field, Input, Select } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { MODES } from '../data/options';
import type { EnvironmentSnapshot, TravelMode, Trip } from '../types';
import { upcomingHours } from '../utils/advice';
import { EMISSION_FACTORS } from '../utils/emissions';
import { dayKey, fmtDateTime, fmtHour, fmtNum, uid } from '../utils/format';
import { consolidationTips, planTrip } from '../utils/planner';
import { Checklist } from './Dashboard';

const blank = (): Omit<Trip, 'id'> => ({ label: '', time: '08:00', distanceKm: 3, usualMode: 'two-wheeler', flexible: false });

function TripForm() {
  const { update } = useApp();
  const [t, setT] = useState(blank);
  return (
    <form className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-6" onSubmit={(e) => {
      e.preventDefault();
      if (!t.label.trim() || !(t.distanceKm > 0)) return;
      update((d) => ({ trips: [...d.trips, { ...t, label: t.label.trim(), id: uid() }] }));
      setT(blank());
    }}>
      <div className="min-[360px]:col-span-2"><Field label="Trip">{(id) => <Input id={id} required maxLength={60} placeholder="School, office, market…" value={t.label} onChange={(e) => setT({ ...t, label: e.target.value })} />}</Field></div>
      <Field label="Time">{(id) => <Input id={id} type="time" required value={t.time} onChange={(e) => setT({ ...t, time: e.target.value })} />}</Field>
      <Field label="Distance (km)">{(id) => <Input id={id} type="number" min={0.1} max={500} step={0.1} required value={t.distanceKm || ''} onChange={(e) => setT({ ...t, distanceKm: Number(e.target.value) })} />}</Field>
      <div className="min-[360px]:col-span-2"><Field label="Usual way">{(id) => <Select<TravelMode> id={id} value={t.usualMode} onValue={(usualMode) => setT({ ...t, usualMode })} options={MODES} />}</Field></div>
      <label className="flex items-center gap-2 text-sm min-[360px]:col-span-2 md:col-span-4"><input type="checkbox" className="size-4 accent-primary" checked={t.flexible} onChange={(e) => setT({ ...t, flexible: e.target.checked })} />The time is flexible</label>
      <Button type="submit" className="min-[360px]:col-span-2"><Plus />Add trip</Button>
    </form>
  );
}

function Schedule({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const { data, update } = useApp();
  const tz = snapshot.location.timezone;
  const today = dayKey(new Date().toISOString(), tz);
  const trips = [...data.trips].sort((a, b) => a.time.localeCompare(b.time));
  const hasForecast = upcomingHours(snapshot).length > 0;
  if (!trips.length) return <p className="mt-4 text-sm text-muted">Add the trips you expect to make. Each one gets a suggestion based on the forecast for that hour.</p>;
  return (
    <>
      {!hasForecast && <p className="mt-3 rounded-xl bg-warning-soft p-3 text-sm">No hourly forecast is available, so suggestions use distance only.</p>}
      <ol className="mt-4 space-y-3">
        {trips.map((trip) => {
          const p = planTrip(trip, snapshot);
          const c = p.conditions;
          const logId = `${trip.label} ${today}`;
          const logged = data.activities.some((a) => a.date === today && a.mode === p.mode && a.distanceKm === trip.distanceKm);
          return (
            <li key={trip.id} className="rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-base"><span className="tabular-nums">{trip.time}</span> · {trip.label} <span className="text-sm font-normal text-muted">({trip.distanceKm} km)</span></h3>
                <Button variant="ghost" size="icon" aria-label={`Delete trip ${trip.label}`} onClick={() => update((d) => ({ trips: d.trips.filter((x) => x.id !== trip.id) }))}><Trash2 /></Button>
              </div>
              <p className="mt-1 text-sm"><Tag tone="green"><Bus className="size-3.5" aria-hidden />Suggested: {EMISSION_FACTORS[p.mode].label}</Tag></p>
              <p className="mt-2 text-sm"><span className="font-semibold">Why: </span>{p.why}</p>
              {c && <p className="mt-1 text-xs text-muted"><Tag tone={snapshot.illustrative ? 'warning' : 'neutral'}>{snapshot.illustrative ? 'Illustrative, not live' : 'Forecast'}</Tag> {fmtHour(c.time, tz, true)}: PM2.5 {c.pm25} µg/m³ (CPCB-breakpoint hourly band, indicative){c.temperature != null && `, ${fmtNum(c.temperature)} °C`}{c.rainChance != null && `, rain ${c.rainChance}%`}</p>}
              {p.betterTime && <p className="mt-2 rounded-xl bg-sky p-2 text-sm">Flexible? Forecast conditions look better around <strong>{fmtHour(p.betterTime.time, tz, true)}</strong> (PM2.5 {p.betterTime.pm25} µg/m³).</p>}
              {p.avoidedKg > 0 && <p className="mt-2 text-xs text-muted">Estimated {p.avoidedKg.toFixed(2)} kg CO₂ avoided compared with your usual way. Assumption: {p.assumption}.</p>}
              {p.mode !== trip.usualMode && (
                <Button variant="outline" size="sm" className="mt-3" disabled={logged} aria-label={`Log ${logId} as done`}
                  onClick={() => update((d) => ({ activities: [...d.activities, { id: uid(), date: today, mode: p.mode, baseline: trip.usualMode, distanceKm: trip.distanceKm, occupancy: 1, illustrative: snapshot.illustrative || undefined }] }))}>
                  {logged ? <><Check />Logged in My Impact</> : 'I did this — log it'}
                </Button>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-muted">Forecast loaded {fmtDateTime(snapshot.fetchedAt, tz)}. Suggestions and route choices are estimates, not guaranteed clean routes. Check that walking or cycling is safe for your route.</p>
    </>
  );
}

export default function Planner() {
  const { data } = useApp();
  const tips = consolidationTips(data.trips);
  return (
    <>
      <PageHeader title="Sustainable Daily Planner" subtitle="A schedule that adapts to the forecast for each hour, with lower-emission choices." />
      <NeedsData>
        {(s) => (
          <>
            <Card><CardTitle icon={<CalendarCheck />}>Your trips</CardTitle><TripForm /><Schedule snapshot={s} /></Card>
            {tips.length > 0 && <Card><CardTitle icon={<Lightbulb />}>Combine trips</CardTitle><ul className="list-disc space-y-1 pl-5 text-sm">{tips.map((t) => <li key={t}>{t}</li>)}</ul><p className="mt-2 text-xs text-muted">Why: one combined outing usually means less distance travelled.</p></Card>}
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card><CardTitle icon={<Check />}>Daily checklist</CardTitle><Checklist snapshot={s} /></Card>
              <div className="space-y-4">
                <BestTimes snapshot={s} />
                <Card>
                  <CardTitle icon={<Zap />}>Energy and travel habits</CardTitle>
                  <ul className="space-y-2 text-sm">
                    {[
                      ['Share regular rides with neighbours or colleagues.', 'Fewer vehicles for the same number of people.'],
                      ['Keep tyres inflated and vehicles serviced.', 'Well-maintained engines burn less fuel.'],
                      ['Choose efficient appliances and LED lighting when replacing.', 'Lower electricity demand.'],
                      ['Compost garden waste instead of burning it.', 'Avoids local smoke.'],
                    ].map(([a, w]) => <li key={a}><span className="font-medium">{a}</span><span className="block text-muted">Why: {w}</span></li>)}
                  </ul>
                </Card>
              </div>
            </div>
            <Disclaimer />
          </>
        )}
      </NeedsData>
    </>
  );
}
