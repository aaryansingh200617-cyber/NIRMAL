import { Download, Pencil, Plus, ShieldAlert, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { Disclaimer, EmptyState, Notice, PageHeader, ReadingMeta, Tag } from '../components/common';
import { RatingBadge } from '../components/dashboard/ActivityAdvisor';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { Dialog, DialogContent } from '../components/ui/dialog';
import { Chips, Field, Input, Select, Switch } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';
import { ACTIVITIES, SENSITIVITIES, toggle } from '../data/options';
import type { FamilyMember, SeverityLevel } from '../types';
import { activityVerdicts, effectiveLevel, healthRisk, type ActivityKey } from '../utils/advice';
import { STANDARD_LABEL } from '../utils/aqi/categories';
import { dayKey, fmtDateTime, fmtDateTimeFull, uid } from '../utils/format';

const TYPES = [['parent', 'Parent'], ['child', 'Child'], ['senior', 'Senior'], ['adult', 'Adult']] as const;
const blank = (): FamilyMember => ({ id: '', name: '', type: 'adult', activity: 'general', sensitivities: [] });

function profileOf(m: FamilyMember) {
  return { audience: m.type, activity: m.activity, sensitivities: m.sensitivities };
}

function relevantKeys(m: FamilyMember): ActivityKey[] {
  if (m.type === 'child') return ['play', 'commute', 'jogging'];
  if (m.activity === 'outdoor-work') return ['outdoorWork', 'commute', 'ventilate'];
  return ['jogging', 'commute', 'ventilate'];
}

function memberChecklist(m: FamilyMember, level: SeverityLevel | null): string[] {
  const high = level != null && effectiveLevel(level, profileOf(m)) >= 3;
  const list = ['Check the air before outdoor plans', high ? 'Keep a well-fitted mask ready (adult or child size)' : 'Enjoy outdoor time and stay hydrated'];
  if (m.type === 'child') list.push(high ? 'Ask school about indoor recess' : 'Pack water for school and play');
  if (m.type === 'senior') list.push('Take routine medicines as prescribed');
  if (m.type === 'parent') list.push('Run kitchen exhaust while cooking');
  if (m.sensitivities.includes('asthma-lung')) list.push('Keep reliever medicine and action plan handy');
  if (m.sensitivities.includes('heart')) list.push('Avoid heavy exertion if unwell; seek care for chest pain');
  return list;
}

const SMOG = [
  'Postpone outdoor exercise and outdoor play', 'Keep windows and doors closed except to clear cooking or heating fumes',
  'Run a HEPA purifier in the room people sleep in, if you have one', 'Wear well-fitted N95-type masks for essential trips',
  'Do not burn anything indoors or outdoors; skip incense and coils', 'Check on children, older relatives and anyone with heart or lung conditions',
  'Keep prescribed medicines stocked and know the nearest clinic', 'Seek urgent medical care for severe breathlessness, chest pain or bluish lips',
];

function TickList({ items, scope }: { items: string[]; scope: string }) {
  const { data, update } = useApp();
  const key = `${dayKey(new Date().toISOString())}~${scope}`;
  const done = data.checklist[key] ?? [];
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item}><label className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={done.includes(item)}
          onChange={(e) => update((d) => {
            const cur = d.checklist[key] ?? [];
            return { checklist: { ...d.checklist, [key]: e.target.checked ? [...cur, item] : cur.filter((x) => x !== item) } };
          })} /><span>{item}</span></label></li>
      ))}
    </ul>
  );
}

export default function Family() {
  const { data, update, prefs } = useApp();
  const { snapshot } = useEnvironment();
  const [editing, setEditing] = useState<FamilyMember | null>(null);
  const reading = snapshot?.reading ?? null;
  const level = reading?.category?.level ?? null;
  const members = data.family;
  const mostSensitive = level != null ? [...members].sort((a, b) => effectiveLevel(level, profileOf(b)) - effectiveLevel(level, profileOf(a)))[0] : undefined;
  const lang = prefs.language;

  const exportPdf = () => import('../utils/report').then(({ downloadReport }) => downloadReport(
    'NIRMAL family plan',
    reading ? [`${reading.illustrative ? 'ILLUSTRATIVE, NOT LIVE. ' : ''}${snapshot!.location.name}: ${STANDARD_LABEL[reading.standard]} ${reading.aqi} (${reading.category?.label})`, `Source: ${reading.sourceLabel}, ${fmtDateTime(reading.timestamp, snapshot!.location.timezone)}`] : ['Current air data was unavailable.'],
    [
      ...members.map((m) => ({
        heading: `${m.name} (${m.type})`.replace(/[^\x20-\x7E]/g, ''),
        lines: [
          ...(level != null ? activityVerdicts(level, profileOf(m), snapshot!.weather, 'en').filter((v) => relevantKeys(m).includes(v.key)).map((v) => `${v.title}: ${v.advice} Why: ${v.why}`) : []),
          ...memberChecklist(m, level).map((c) => `[ ] ${c}`),
        ],
      })),
      { heading: 'Emergency smog checklist', lines: SMOG.map((c) => `[ ] ${c}`) },
    ],
    'nirmal-family-plan.pdf',
    reading && snapshot
      ? {
          source: reading.sourceLabel,
          station: reading.stationName,
          measuredAt: fmtDateTimeFull(reading.timestamp, snapshot.location.timezone),
          retrievedAt: fmtDateTimeFull(reading.retrievedAt ?? snapshot.fetchedAt, snapshot.location.timezone),
          standard: STANDARD_LABEL[reading.standard],
        }
      : undefined,
  ));

  return (
    <>
      <PageHeader title="Family Protection Center" subtitle="Advice and checklists for each person. Nicknames are enough."
        action={<div className="flex flex-wrap gap-2">{members.length > 0 && <Button variant="outline" onClick={() => void exportPdf()}><Download />PDF</Button>}<Button onClick={() => setEditing(blank())}><Plus />Add person</Button></div>} />
      <div className="space-y-4">
        <Card>
          <CardTitle icon={<Users />}>Family daily summary</CardTitle>
          {!reading ? (
            <Notice tone="warning">Current air data is unavailable, so there is no air-based summary. Set a location on the Overview page.</Notice>
          ) : (
            <>
              <p className="text-sm">{snapshot!.location.name}: <strong>{reading.category?.label} ({reading.aqi})</strong>. {reading.category?.meaning}</p>
              {mostSensitive ? (
                <p className="mt-2 text-sm">Plan around <strong>{mostSensitive.name}</strong>, who needs the most care today ({healthRisk(level!, profileOf(mostSensitive), lang).title.toLowerCase()}). {effectiveLevel(level!, profileOf(mostSensitive)) >= 3 ? 'Choose indoor activities for shared plans, because it lowers everyone’s exposure.' : 'Normal family plans are reasonable; watch for symptoms.'}</p>
              ) : <p className="mt-2 text-sm text-muted">Add family members to tailor the summary.</p>}
              <ReadingMeta reading={reading} timeZone={snapshot!.location.timezone} units="index points" className="mt-2" />
            </>
          )}
        </Card>

        <Card className={data.smogMode ? 'border-2 border-danger' : ''}>
          <CardTitle icon={<ShieldAlert />}>Emergency Smog Mode</CardTitle>
          <Switch label="Turn on Emergency Smog Mode" hint="A strict checklist for very high pollution days." checked={data.smogMode} onChange={(smogMode) => update(() => ({ smogMode }))} />
          {!data.smogMode && level != null && level >= 4 && <Notice tone="danger" className="mt-3">Air is {reading!.category!.label.toLowerCase()}. Consider turning on Emergency Smog Mode.</Notice>}
          {data.smogMode && <div className="mt-4"><TickList items={SMOG} scope="smog" /><p className="mt-3 text-xs text-muted">These steps lower exposure but cannot remove it. Follow official local advisories.</p></div>}
        </Card>

        {members.length === 0 ? (
          <Card><EmptyState icon={Users} title="No family profiles yet" action={<Button className="mt-2" onClick={() => setEditing(blank())}><Plus />Add the first person</Button>}>Add a parent, child, senior or adult to get tailored advice.</EmptyState></Card>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {members.map((m) => (
              <Card key={m.id}>
                <CardTitle action={<span><Button variant="ghost" size="icon" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Remove ${m.name}`} onClick={() => window.confirm(`Remove ${m.name}?`) && update((d) => ({ family: d.family.filter((x) => x.id !== m.id) }))}><Trash2 /></Button></span>}>
                  {m.name} <Tag>{TYPES.find((x) => x[0] === m.type)![1]}</Tag>
                </CardTitle>
                {level != null && (
                  <ul className="mb-3 divide-y divide-line">
                    {activityVerdicts(level, profileOf(m), snapshot!.weather, lang).filter((v) => relevantKeys(m).includes(v.key)).map((v) => (
                      <li key={v.key} className="py-2"><div className="flex justify-between gap-2"><h3 className="text-sm">{v.title}</h3><RatingBadge rating={v.rating} /></div><p className="text-sm">{v.advice}</p><p className="text-xs text-muted">{v.why}</p></li>
                    ))}
                  </ul>
                )}
                <h3 className="mb-2 text-sm">Today’s checklist</h3>
                <TickList items={memberChecklist(m, level)} scope={m.id} />
              </Card>
            ))}
          </div>
        )}
        <Disclaimer />
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title={editing.id ? 'Edit profile' : 'Add person'}>
            <form className="space-y-4" onSubmit={(e) => {
              e.preventDefault();
              const m = { ...editing, name: editing.name.trim() };
              if (!m.name) return;
              update((d) => ({ family: m.id ? d.family.map((x) => (x.id === m.id ? m : x)) : [...d.family, { ...m, id: uid() }] }));
              setEditing(null);
            }}>
              <Field label="Name or nickname">{(id) => <Input id={id} required maxLength={40} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />}</Field>
              <Field label="Profile type">{(id) => <Select id={id} value={editing.type} onValue={(type) => setEditing({ ...editing, type })} options={TYPES} />}</Field>
              <Field label="Typical activity">{(id) => <Select id={id} value={editing.activity} onValue={(activity) => setEditing({ ...editing, activity })} options={ACTIVITIES} />}</Field>
              <Chips legend="Sensitivities (optional)" options={SENSITIVITIES} selected={editing.sensitivities} onToggle={(v) => setEditing({ ...editing, sensitivities: toggle(editing.sensitivities, v) })} />
              <p className="text-xs text-muted">Optional, used only to make advice more cautious. Family profiles are not sent to the AI.</p>
              <Button type="submit">Save</Button>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
