import { Check, FlaskConical, X } from 'lucide-react';
import { useState } from 'react';
import { CategoryBadge, Disclaimer, PageHeader, Tag } from '../components/common';
import { Card, CardTitle } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import type { PollutantId } from '../types';
import { CATEGORIES, categoryFor, POLLUTANTS } from '../utils/aqi/categories';
import { cpcbSubIndex } from '../utils/aqi/cpcb';

const ARTICLES: [string, string[]][] = [
  ['What is AQI?', ['An Air Quality Index converts pollutant concentrations into a single number and category so conditions are easier to understand.', 'Different countries use different breakpoints and averaging periods. The same air can get a different number under India’s National AQI, the US AQI and the European AQI, so always check which one you are reading.', 'In India’s method each pollutant gets a sub-index from its 24-hour average (8-hour for CO and ozone). The highest sub-index is the AQI, and it needs at least three pollutants including PM2.5 or PM10.']],
  ['PM2.5: fine particles', [POLLUTANTS.pm25.about, `Sources: ${POLLUTANTS.pm25.sources}`, 'Long-term exposure is linked with heart and lung disease. That is a population-level finding and says nothing about one person’s risk on one day.']],
  ['PM10: coarse particles', [POLLUTANTS.pm10.about, `Sources: ${POLLUTANTS.pm10.sources}`, 'PM10 includes PM2.5. A large gap between them often points to dust.']],
  ['How smog forms', ['Smog is a haze of particles and gases.', 'Some particles are emitted directly. Others form in the air from gases such as nitrogen oxides, sulphur dioxide and ammonia.', 'Sunlight acting on nitrogen oxides and volatile organic compounds produces ground-level ozone, the main ingredient of summer-type smog.']],
  ['Why winter is often worse in north India', ['Cooler air near the ground and light winds can trap pollution close to where people breathe (a temperature inversion).', 'Seasonal sources add to the everyday ones, including crop residue burning, fires lit for warmth and festival fireworks.', 'The mix differs between cities and days, so check current readings instead of assuming.']],
  ['Where pollution comes from', ['Transport, industry, power generation, construction and road dust, burning of waste and biomass, household cooking and heating, and natural dust all contribute.', 'Their shares vary widely by place and season. Local source studies are the reliable guide.']],
];

const MYTHS: [string, boolean, string][] = [
  ['Mornings are always the cleanest time to exercise.', false, 'Pollution can peak in the morning, especially in still winter air. Check the current reading and forecast.'],
  ['Indoor plants can clean the air in my home.', false, 'Plants alone have no meaningful effect on particle levels in a normal room. Source control, ventilation and filtration matter far more.'],
  ['Any cloth mask blocks PM2.5.', false, 'Loose cloth masks let many fine particles through. A well-fitted N95-type respirator performs much better, though no mask blocks everything.'],
  ['Staying indoors removes all exposure.', false, 'Outdoor particles get inside and homes have their own sources. Indoors can reduce exposure but does not eliminate it.'],
  ['Particle pollution can be high on a clear-looking day.', true, 'Fine particles and gases are not always visible.'],
  ['A HEPA purifier can lower indoor particle levels.', true, 'When correctly sized, maintained and run with windows closed, it reduces particles. It does not remove all pollutants.'],
];

const MAX: Record<PollutantId, number> = { pm25: 400, pm10: 600, no2: 500, so2: 2000, co: 40, o3: 800, nh3: 2200 };
const START: Record<PollutantId, number> = { pm25: 75, pm10: 150, no2: 60, so2: 30, co: 1.5, o3: 80, nh3: 100 };

function Explorer() {
  const [id, setId] = useState<PollutantId>('pm25');
  const [values, setValues] = useState(START);
  const v = values[id];
  const sub = cpcbSubIndex(id, v)!;
  const info = POLLUTANTS[id];
  const unit = id === 'co' ? 'mg/m³' : 'µg/m³';
  const window = id === 'co' || id === 'o3' ? '8-hour' : '24-hour';
  return (
    <Card>
      <CardTitle icon={<FlaskConical />}>Pollutant explainer</CardTitle>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a pollutant">
        {(Object.keys(POLLUTANTS) as PollutantId[]).map((p) => (
          <button key={p} type="button" aria-pressed={p === id} onClick={() => setId(p)} className={`min-h-9 rounded-full border px-3 text-sm font-medium ${p === id ? 'border-primary bg-primary text-white' : 'border-line hover:bg-mint/50'}`}>{POLLUTANTS[p].label}</button>
        ))}
      </div>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div className="space-y-2 text-sm">
          <h3 className="text-lg">{info.label}: {info.name}</h3>
          <p>{info.about}</p>
          <p><strong>Sources:</strong> {info.sources}</p>
          <p><strong>What helps:</strong> {info.protect}</p>
        </div>
        <div className="rounded-2xl bg-bg p-4">
          <p className="mb-2"><Tag tone="warning">Try it: not a reading</Tag></p>
          <label htmlFor="conc" className="text-sm font-medium">Imagine a {window} average of <span className="tabular-nums">{v} {unit}</span></label>
          <input id="conc" type="range" min={0} max={MAX[id]} step={id === 'co' ? 0.1 : 1} value={v} onChange={(e) => setValues({ ...values, [id]: Number(e.target.value) })} className="mt-2 w-full accent-primary" />
          <p className="mt-3 text-sm" role="status">India NAQI sub-index: <strong className="text-2xl tabular-nums">{sub}</strong></p>
          <CategoryBadge category={categoryFor(sub, 'cpcb')} className="mt-1" />
          <p className="mt-2 text-sm text-muted">{categoryFor(sub, 'cpcb').meaning}</p>
        </div>
      </div>
    </Card>
  );
}

export default function Learn() {
  return (
    <>
      <PageHeader title="Learn & Explore" subtitle="Plain-language explanations of air pollution." />
      <Tabs defaultValue="basics">
        <TabsList aria-label="Learning sections"><TabsTrigger value="basics">Basics</TabsTrigger><TabsTrigger value="explorer">Pollutant explainer</TabsTrigger><TabsTrigger value="myths">Myths and facts</TabsTrigger><TabsTrigger value="scale">AQI scale</TabsTrigger></TabsList>
        <TabsContent value="basics" className="mt-4 space-y-3">
          {ARTICLES.map(([title, paras], i) => (
            <details key={title} open={i === 0} className="rounded-card border border-line bg-surface p-5 shadow-card">
              <summary className="font-semibold">{title}</summary>
              <div className="mt-3 max-w-3xl space-y-2 text-sm">{paras.map((p) => <p key={p}>{p}</p>)}</div>
            </details>
          ))}
        </TabsContent>
        <TabsContent value="explorer" className="mt-4"><Explorer /></TabsContent>
        <TabsContent value="myths" className="mt-4 grid gap-3 md:grid-cols-2">
          {MYTHS.map(([claim, fact, why]) => (
            <Card key={claim}>
              <Tag tone={fact ? 'green' : 'danger'}>{fact ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}{fact ? 'Fact' : 'Myth'}</Tag>
              <p className="mt-2 font-semibold">“{claim}”</p><p className="mt-1 text-sm text-muted">{why}</p>
            </Card>
          ))}
        </TabsContent>
        <TabsContent value="scale" className="mt-4">
          <Card>
            <CardTitle>India National AQI categories (CPCB)</CardTitle>
            <ul className="divide-y divide-line">{CATEGORIES.cpcb.map((c) => <li key={c.label} className="flex flex-wrap items-center gap-3 py-3 text-sm"><CategoryBadge category={c} /><span className="font-medium tabular-nums">{c.min}–{c.max}</span><span className="text-muted">{c.meaning}</span></li>)}</ul>
          </Card>
        </TabsContent>
      </Tabs>
      <Disclaimer className="mt-4" />
    </>
  );
}
