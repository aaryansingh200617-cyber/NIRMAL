import { Bike, Bot, HeartPulse, House, Leaf, Loader2, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AdviceItem, AdvisorOutput } from '../../../supabase/functions/_shared/ai.ts';
import { useApp } from '../../context/AppContext';
import { aiConfigured, getAiAdvice } from '../../services/gemini';
import type { EnvironmentSnapshot } from '../../types';
import { ruleAdvice } from '../../utils/advice';
import { buildAdvisorInput } from '../../utils/aiInput';
import { fmtDateTime, staleBannerMessage } from '../../utils/format';
import { Disclaimer, Notice, ReadingMeta, Skeleton, Tag } from '../common';
import { Button } from '../ui/button';
import { Card, CardTitle } from '../ui/card';

export function AdviceList({ items }: { items: AdviceItem[] }) {
  const { prefs } = useApp();
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.action} className="text-sm">
          <p className="font-medium">{i.action}</p>
          <p className="text-muted"><span className="font-semibold">{prefs.language === 'hi' ? 'क्यों: ' : 'Why: '}</span>{i.why}</p>
        </li>
      ))}
    </ul>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm [&_svg]:size-4 [&_svg]:text-primary">{icon}{title}</h3>
      {children}
    </div>
  );
}

type State = { status: 'loading' } | { status: 'ai'; output: AdvisorOutput; removed: number } | { status: 'rules'; reason: string };

export function AdvisoryCard({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const { prefs, syncing } = useApp();
  const hi = prefs.language === 'hi';
  const input = useMemo(() => buildAdvisorInput(snapshot, prefs, prefs.language), [snapshot, prefs.activity, prefs.audience, prefs.sensitivities, prefs.language]); // eslint-disable-line react-hooks/exhaustive-deps
  const rules = useMemo(() => ruleAdvice(snapshot, prefs), [snapshot, prefs]);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(input);

  useEffect(() => {
    if (!input || syncing) return;
    if (!aiConfigured) { setState({ status: 'rules', reason: 'AI is not configured, so this is rule-based guidance.' }); return; }
    let live = true;
    setState({ status: 'loading' });
    getAiAdvice(input, attempt > 0)
      .then((r) => live && setState({ status: 'ai', ...r }))
      .catch((e: Error) => live && setState({ status: 'rules', reason: `AI advice is unavailable (${e.message}) Showing rule-based guidance.` }));
    return () => { live = false; };
  }, [key, attempt, syncing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rules) return null;
  const advice = state.status === 'ai' ? state.output : rules;
  const r = snapshot.reading!;
  const staleMsg = staleBannerMessage(r);
  const basedOn = `Based on ${r.sourceLabel} reading from ${fmtDateTime(r.timestamp, snapshot.location.timezone)}.`;
  // Data limitations known to the app are always shown, whatever the model says.
  const limitations = [...new Set([
    ...(staleMsg ? [staleMsg] : []),
    ...(state.status === 'ai' ? state.output.data_limitations : []),
    ...rules.data_limitations,
  ])];

  return (
    <Card aria-live="polite">
      <CardTitle icon={<Sparkles />} action={
        <span className="flex items-center gap-2">
          {state.status === 'ai' && <Tag tone="green"><Bot className="size-3.5" aria-hidden />Gemini, checked against your data</Tag>}
          {state.status === 'rules' && <Tag><ShieldCheck className="size-3.5" aria-hidden />Rule-based</Tag>}
          {aiConfigured && <Button variant="ghost" size="icon" aria-label="Refresh AI advice" onClick={() => setAttempt((a) => a + 1)}><RefreshCw /></Button>}
        </span>
      }>{hi ? 'आपके लिए सलाह' : 'Your advisory'}</CardTitle>
      {state.status === 'loading' ? (
        <div role="status" className="space-y-3"><p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />Preparing advice from validated data…</p><Skeleton className="h-20" /><Skeleton className="h-32" /></div>
      ) : (
        <>
          {staleMsg && <Notice tone="warning" className="mb-3">{staleMsg}</Notice>}
          <p className="mb-2 text-xs font-medium text-primary-dark">{basedOn}</p>
          {state.status === 'rules' && <p className="mb-3 text-xs text-muted">{state.reason}</p>}
          <p className="mb-4 text-base">{advice.air_quality_summary}</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <Section icon={<Bike aria-hidden />} title={hi ? 'बाहरी गतिविधि' : 'Outdoor activity'}><p className="text-sm">{advice.outdoor_activity_advice}</p></Section>
            <Section icon={<HeartPulse aria-hidden />} title={hi ? 'स्वास्थ्य सावधानियाँ' : 'Health precautions'}><AdviceList items={advice.health_precautions} /></Section>
            <Section icon={<House aria-hidden />} title={hi ? 'घर के अंदर' : 'Indoors'}><AdviceList items={advice.indoor_recommendations} /></Section>
            <Section icon={<Leaf aria-hidden />} title={hi ? 'टिकाऊ विकल्प' : 'Sustainable choices'}><AdviceList items={advice.sustainable_alternatives} /></Section>
          </div>
          {limitations.length > 0 && (
            <div className="mt-3 rounded-2xl bg-bg p-4">
              <h3 className="mb-1 text-sm">{hi ? 'डेटा की सीमाएँ' : 'Data limitations'}</h3>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted">{limitations.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          )}
          {state.status === 'ai' && state.removed > 0 && <p className="mt-2 text-xs text-muted">{state.removed} AI item(s) were removed or replaced because their figures did not match the data.</p>}
          <div className="mt-3 space-y-2"><ReadingMeta reading={snapshot.reading!} timeZone={snapshot.location.timezone} /><Disclaimer /></div>
        </>
      )}
    </Card>
  );
}
