import { Leaf, Plus, Target, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, PageHeader, Tag } from '../components/common';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { Field, Input, Select } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { MODES } from '../data/options';
import type { ActivityLog, TravelMode } from '../types';
import { EMISSION_FACTORS, estimateSavings, weekStats } from '../utils/emissions';
import { dayKey, uid } from '../utils/format';

export default function Impact() {
  const { data, update, demo } = useApp();
  const today = dayKey(new Date().toISOString());
  const [form, setForm] = useState<Omit<ActivityLog, 'id'>>({ date: today, mode: 'metro', baseline: 'car', distanceKm: 8, occupancy: 2 });
  const stats = weekStats(data.activities);
  const preview = estimateSavings(form);
  const needsPeople = EMISSION_FACTORS[form.mode].perVehicle;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86_400_000);
    const key = dayKey(d.toISOString());
    return {
      day: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(d),
      kg: Math.round(data.activities.filter((a) => a.date === key).reduce((s, a) => s + estimateSavings(a).avoidedKg, 0) * 100) / 100,
    };
  });

  return (
    <>
      <PageHeader title="My Impact" subtitle="Estimated emissions you avoided on your own trips. It does not measure any change in your city’s air." />
      <div className="space-y-4">
        {demo && <Tag tone="warning">Illustrative, not live: sample trip log</Tag>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><h2 className="text-sm font-normal text-muted">Estimated CO₂ avoided, 7 days</h2><p className="text-3xl font-bold tabular-nums">{stats.avoidedKg.toFixed(2)} <span className="text-base text-muted">kg</span></p></Card>
          <Card><h2 className="text-sm font-normal text-muted">Weekly score</h2><p className="text-3xl font-bold tabular-nums">{stats.score} <span className="text-base text-muted">/ 100</span></p><p className="text-xs text-muted">Walk or cycle 10, metro or bus 8, carpool 5, auto 1 point per trip.</p></Card>
          <Card><h2 className="text-sm font-normal text-muted">Lower-emission days</h2><p className="text-3xl font-bold tabular-nums">{stats.activeDays} <span className="text-base text-muted">of 7</span></p></Card>
        </div>
        <Card>
          <CardTitle icon={<Plus />}>Log a trip</CardTitle>
          <form className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-5" onSubmit={(e) => { e.preventDefault(); if (form.distanceKm > 0) update((d) => ({ activities: [...d.activities, { ...form, occupancy: needsPeople ? Math.max(form.mode === 'carpool' ? 2 : 1, form.occupancy) : 1, id: uid(), illustrative: demo || undefined }].slice(-200) })); }}>
            <Field label="Date">{(id) => <Input id={id} type="date" required max={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />}</Field>
            <Field label="How you travelled">{(id) => <Select<TravelMode> id={id} value={form.mode} onValue={(mode) => setForm({ ...form, mode })} options={MODES} />}</Field>
            <Field label="Instead of">{(id) => <Select<TravelMode> id={id} value={form.baseline} onValue={(baseline) => setForm({ ...form, baseline })} options={MODES} />}</Field>
            <Field label="Distance (km)">{(id) => <Input id={id} type="number" required min={0.1} max={2000} step={0.1} value={form.distanceKm || ''} onChange={(e) => setForm({ ...form, distanceKm: Number(e.target.value) })} />}</Field>
            {needsPeople ? <Field label="People on board">{(id) => <Input id={id} type="number" min={form.mode === 'carpool' ? 2 : 1} max={8} value={form.occupancy} onChange={(e) => setForm({ ...form, occupancy: Number(e.target.value) })} />}</Field> : <div className="hidden md:block" />}
            <div className="flex flex-wrap items-center gap-3 min-[360px]:col-span-2 md:col-span-5">
              <Button type="submit">Add trip</Button>
              <p className="text-sm" role="status">Estimate: <strong>{preview.avoidedKg.toFixed(2)} kg CO₂</strong> avoided. <span className="text-muted">Assumption: {preview.assumption}.</span></p>
            </div>
          </form>
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle icon={<Leaf />}>Estimated CO₂ avoided per day</CardTitle>
            <p className="mb-2 text-xs text-muted">kg CO₂, from your log and the factors below</p>
            <div className="h-52" role="img" aria-label={`Estimated kilograms of CO2 avoided: ${days.map((d) => `${d.day} ${d.kg}`).join(', ')}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={days} margin={{ left: -16, right: 4 }}>
                  <CartesianGrid stroke="#e5ebe8" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#51655d' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#51655d' }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v) => [`${v} kg CO₂`, 'Avoided']} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
                  <Bar dataKey="kg" fill="#16845B" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <CardTitle icon={<Target />}>This week’s challenges</CardTitle>
            <ul className="space-y-3">
              {stats.challenges.map((c) => {
                const done = c.progress >= c.target;
                return (
                  <li key={c.id} className="text-sm">
                    <div className="flex justify-between gap-2"><span className="font-medium">{done && <Trophy className="mr-1 inline size-4 text-primary" aria-hidden />}{c.title}</span><span className="tabular-nums text-muted">{done ? 'Done' : `${c.progress} / ${c.target}`}</span></div>
                    <progress className="mt-1 h-2 w-full accent-primary" max={c.target} value={Math.min(c.progress, c.target)} aria-label={c.title} />
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
        <Card>
          <CardTitle>Trip log</CardTitle>
          {data.activities.length === 0 ? <EmptyState icon={Leaf} title="No trips logged yet">Add a walk, ride share or transit trip above.</EmptyState> : (
            <ul className="divide-y divide-line">
              {[...data.activities].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50).map((a) => {
                const s = estimateSavings(a);
                return (
                  <li key={a.id} className="flex items-start justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-medium">{a.date} · {EMISSION_FACTORS[a.mode].label} instead of {EMISSION_FACTORS[a.baseline].label} {a.illustrative && <Tag tone="warning">Illustrative</Tag>}</p>
                      <p><strong className="tabular-nums">{s.avoidedKg.toFixed(2)} kg CO₂</strong> estimated avoided</p>
                      <p className="text-xs text-muted">Assumption: {s.assumption}.</p>
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Delete trip on ${a.date}`} onClick={() => update((d) => ({ activities: d.activities.filter((x) => x.id !== a.id) }))}><Trash2 /></Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle>Emission factors and assumptions</CardTitle>
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Emission factors">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead><tr className="text-muted"><th className="py-1 font-medium">Mode</th><th className="font-medium">kg CO₂ per km</th><th className="font-medium">Per</th><th className="font-medium">Basis</th></tr></thead>
              <tbody>{Object.entries(EMISSION_FACTORS).map(([k, f]) => <tr key={k} className="border-t border-line align-top"><th scope="row" className="py-2 pr-2 font-medium">{f.label}</th><td className="pr-2 tabular-nums">{f.kgPerKm}</td><td className="pr-2">{f.perVehicle ? 'vehicle' : 'passenger'}</td><td className="text-xs text-muted">{f.basis}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">Tailpipe CO₂ only, approximate. Real emissions vary with vehicle, fuel, traffic and occupancy. Negative differences count as zero.</p>
        </Card>
      </div>
    </>
  );
}
