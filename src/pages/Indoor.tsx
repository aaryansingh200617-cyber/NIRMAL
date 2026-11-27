import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { Disclaimer, Notice, PageHeader, ReadingMeta, Tag } from '../components/common';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { Field, Select, Switch } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';
import type { IndoorAnswers } from '../types';
import { fmtDateTime } from '../utils/format';
import { DEFAULT_ANSWERS, indoorPlan, indoorRisk } from '../utils/indoor';

type K = 'cooking' | 'kitchenExhaust' | 'road' | 'purifier' | 'dust' | 'ventilation';
const QUESTIONS: { key: K; label: string; options: [string, string][] }[] = [
  { key: 'cooking', label: 'Main cooking fuel', options: [['electric', 'Electric / induction'], ['gas', 'LPG or piped gas'], ['kerosene', 'Kerosene'], ['solid', 'Wood, coal, dung or other biomass']] },
  { key: 'kitchenExhaust', label: 'Kitchen ventilation', options: [['chimney', 'Chimney that vents outside'], ['fan', 'Exhaust fan'], ['none', 'Neither']] },
  { key: 'road', label: 'Distance to a busy road', options: [['near', 'Less than about 50 m'], ['medium', 'About 50–200 m'], ['far', 'Farther away']] },
  { key: 'purifier', label: 'Air purifier', options: [['hepa-daily', 'HEPA purifier, used daily'], ['hepa-sometimes', 'HEPA purifier, used sometimes'], ['other', 'Another type or not sure'], ['none', 'None']] },
  { key: 'dust', label: 'Dust at home', options: [['low', 'Little'], ['medium', 'Moderate'], ['high', 'A lot']] },
  { key: 'ventilation', label: 'How often do you air out rooms?', options: [['daily-multiple', 'Several times a day'], ['daily-once', 'About once a day'], ['rarely', 'Rarely']] },
];

export default function Indoor() {
  const { data, update } = useApp();
  const { snapshot } = useEnvironment();
  const [draft, setDraft] = useState<IndoorAnswers>(data.indoor ?? DEFAULT_ANSWERS);
  const saved = data.indoor;
  const [editing, setEditing] = useState(!saved);
  const reading = snapshot?.reading ?? null;
  const risk = saved ? indoorRisk(saved) : null;
  const plan = saved ? indoorPlan(saved, reading?.category?.level ?? null, snapshot?.weather ?? null) : [];

  return (
    <>
      <PageHeader title="Indoor Air Optimizer" subtitle="Answer a few questions for a plan suited to your home. This is not a measurement of your indoor air."
        action={saved && !editing && <Button variant="outline" onClick={() => { setDraft(saved); setEditing(true); }}>Edit answers</Button>} />
      {editing ? (
        <Card className="max-w-2xl">
          <CardTitle icon={<ClipboardList />}>About your home</CardTitle>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); update(() => ({ indoor: draft })); setEditing(false); }}>
            {QUESTIONS.map((q) => (
              <Field key={q.key} label={q.label}>
                {(id) => <Select<string> id={id} value={draft[q.key]} onValue={(v) => setDraft({ ...draft, [q.key]: v })} options={q.options} />}
              </Field>
            ))}
            <Switch label="Does anyone smoke indoors?" checked={draft.smoke} onChange={(smoke) => setDraft({ ...draft, smoke })} />
            <Switch label="Do you often burn incense or mosquito coils?" checked={draft.incense} onChange={(incense) => setDraft({ ...draft, incense })} />
            <Switch label="Any damp patches or mould?" checked={draft.damp} onChange={(damp) => setDraft({ ...draft, damp })} />
            <div className="flex gap-2">
              <Button type="submit">Create my plan</Button>
              {saved && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
          </form>
        </Card>
      ) : (
        risk && (
          <div className="space-y-4">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Estimated risk assessment</p>
              <p className="mt-1 text-2xl font-bold">{risk.level} indoor pollution risk</p>
              <p className="text-sm text-muted">Based only on your answers (score {risk.score}). There is no indoor sensor, so this is not an indoor AQI.</p>
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="What affects the estimate">
                {risk.factors.map((f) => <li key={f.label}><Tag tone={f.points > 0 ? (f.points >= 4 ? 'danger' : 'warning') : 'green'}>{f.points > 0 ? '+' : ''}{f.points} {f.label}</Tag></li>)}
                {risk.factors.length === 0 && <li><Tag tone="green">No major risk factors reported</Tag></li>}
              </ul>
            </Card>
            {reading ? (
              <Notice>
                Ventilation advice uses outdoor air in {snapshot!.location.name}: <strong>{reading.category?.label} ({reading.aqi})</strong>.
                <ReadingMeta reading={reading} timeZone={snapshot!.location.timezone} units="index points" className="mt-1" />
                {snapshot!.weather && <span className="mt-1 block text-xs">Humidity from {snapshot!.weather.sourceLabel}, {fmtDateTime(snapshot!.weather.timestamp, snapshot!.location.timezone)}.</span>}
              </Notice>
            ) : <Notice tone="warning">Outdoor air data is unavailable, so ventilation timing cannot be tailored. Set a location on the Overview page.</Notice>}
            <div className="grid gap-4 md:grid-cols-2">
              {plan.map((section) => (
                <Card key={section.id}>
                  <CardTitle>{section.title}</CardTitle>
                  <ul className="space-y-3 text-sm">
                    {section.items.map((i) => <li key={i.action}><p className="font-medium">{i.action}</p><p className="text-muted"><span className="font-semibold">Why: </span>{i.why}</p></li>)}
                  </ul>
                </Card>
              ))}
            </div>
            <Disclaimer />
          </div>
        )
      )}
    </>
  );
}
