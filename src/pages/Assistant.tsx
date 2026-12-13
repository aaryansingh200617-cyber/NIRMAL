import { Bot, Loader2, Mic, Send, Trash2, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Disclaimer, Notice, PageHeader, Tag } from '../components/common';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/ui/dialog';
import { Input, Select } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';
import { findCityInText } from '../data/cities';
import { LANGUAGES } from '../i18n';
import { defaultStandard, getSnapshot } from '../services/airQuality';
import { aiConfigured, askAi } from '../services/gemini';
import { searchLocations } from '../services/geolocation';
import type { ChatMessage, EnvironmentSnapshot, GeoLocation, Language } from '../types';
import { buildAdvisorInput } from '../utils/aiInput';
import { CATEGORIES, STANDARD_SHORT } from '../utils/aqi/categories';
import { fmtDateTime, staleBannerMessage, uid } from '../utils/format';
import { guideReply } from '../utils/guide';
import { useOnlineStatus } from '../utils/pwa';

interface Recognition {
  lang: string;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}
const SpeechCtor = (): (new () => Recognition) | null => {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => Recognition) | null;
};

const NOT_PLACES = new Set(['the', 'india', 'morning', 'evening', 'winter', 'summer', 'pm', 'aqi', 'my', 'this', 'delhi ncr', 'hindi', 'english']);

export default function Assistant() {
  const { data, prefs, update, setPrefs, t, demo } = useApp();
  const { location, snapshot, standard } = useEnvironment();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const lang = prefs.language;
  const online = useOnlineStatus();

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [data.chat.length, busy]);
  useEffect(() => () => recognition.current?.stop(), []);

  /** Always resolves current data before answering. */
  async function currentData(question: string): Promise<{ snapshot: EnvironmentSnapshot | null; reason: string | null }> {
    let asked: GeoLocation | null = findCityInText(question);
    if (!asked) {
      const name = question.match(/\b(?:in|at)\s+([A-Z][a-zA-Z]{2,}(?:\s[A-Z][a-zA-Z]+)?)/)?.[1];
      if (name && !NOT_PLACES.has(name.toLowerCase())) {
        asked = (await searchLocations(name).catch(() => []))[0] ?? null;
        if (!asked) return { snapshot: null, reason: `I could not find data for “${name}”.` };
      }
    }
    const sameAsCurrent = asked && location && Math.abs(asked.latitude - location.latitude) < 0.2 && Math.abs(asked.longitude - location.longitude) < 0.2;
    const target = asked && !sameAsCurrent ? asked : location;
    if (!target) return { snapshot: null, reason: 'No location is selected.' };
    if (demo) {
      return asked && !sameAsCurrent
        ? { snapshot: null, reason: `Demo mode has no data for ${asked.name}.` }
        : { snapshot, reason: snapshot ? null : 'Sample data is still loading.' };
    }
    if (target === location && snapshot?.reading && Date.now() - Date.parse(snapshot.fetchedAt) < 10 * 60_000) return { snapshot, reason: null };
    const fresh = await getSnapshot(target, target === location ? standard : (prefs.standard ?? defaultStandard(target)));
    return fresh.reading ? { snapshot: fresh, reason: null } : { snapshot: null, reason: `Current data for ${target.name} is unavailable.` };
  }

  async function send(question: string) {
    const q = question.trim().slice(0, 800);
    if (!q || busy) return;
    const history = data.chat.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    const userMessage: ChatMessage = { id: uid(), role: 'user', content: q, createdAt: new Date().toISOString() };
    update((d) => ({ chat: [...d.chat, userMessage].slice(-100) }));
    setText('');
    setBusy(true);
    let snap: EnvironmentSnapshot | null = null;
    let reason: string | null = null;
    try {
      ({ snapshot: snap, reason } = await currentData(q));
    } catch {
      reason = 'The data request failed.';
    }
    const r = snap?.reading;
    const context = r && snap
      ? `${snap.location.name} · ${r.sourceLabel} · ${fmtDateTime(r.timestamp, snap.location.timezone)} · ${STANDARD_SHORT[r.standard]} ${r.aqi}`
      : (reason ?? 'No current data');
    let reply: Pick<ChatMessage, 'content' | 'followUps' | 'mode'>;
    const fallback = () => {
      const g = guideReply(q, snap, prefs, lang);
      return { content: reason ? `${reason}\n\n${g.reply}` : g.reply, followUps: g.followUps, mode: 'guide' as const };
    };
    if (!aiConfigured) reply = fallback();
    else {
      try {
        const input = snap ? buildAdvisorInput(snap, prefs, lang) : null;
        const a = await askAi({
          message: q, language: lang, history, context: input, unavailable_reason: input ? null : reason,
          reference_categories: CATEGORIES[snap?.standard ?? standard].map(({ label, min, max }) => ({ label, min, max })),
        });
        reply = { content: a.reply.replace(/\*\*/g, ''), followUps: a.followUps, mode: 'gemini' };
      } catch (e) {
        const f = fallback();
        reply = { ...f, content: `${lang === 'hi' ? 'AI अभी उपलब्ध नहीं है' : 'The AI is unavailable'} (${(e as Error).message})\n\n${f.content}` };
      }
    }
    const basedOn = r && snap
      ? `Based on ${r.sourceLabel} reading from ${fmtDateTime(r.timestamp, snap.location.timezone)}.${staleBannerMessage(r) ? ` (${staleBannerMessage(r)})` : ''}`
      : null;
    if (basedOn) {
      reply = { ...reply, content: `${basedOn}\n\n${reply.content}` };
    }
    update((d) => ({ chat: [...d.chat, { id: uid(), role: 'assistant' as const, createdAt: new Date().toISOString(), context, ...reply }].slice(-100) }));
    setBusy(false);
  }

  function toggleVoice() {
    if (listening) { recognition.current?.stop(); return; }
    const Ctor = SpeechCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = LANGUAGES.find((l) => l.code === lang)!.speech;
    rec.onresult = (e) => setText(e.results[0]?.[0]?.transcript ?? '');
    rec.onerror = (e) => setVoiceError(e.error === 'not-allowed' ? 'Microphone permission was declined.' : 'Voice input did not work. Please type instead.');
    rec.onend = () => setListening(false);
    recognition.current = rec;
    setVoiceError('');
    setListening(true);
    rec.start();
  }

  const last = data.chat[data.chat.length - 1];
  const prompts = (['chat.p1', 'chat.p2', 'chat.p3', 'chat.p4'] as const).map(t);
  // Follow-ups written in the other language are dropped after a language switch.
  const followUps = last?.role === 'assistant' ? (last.followUps ?? []).filter((f) => /[\u0900-\u097F]/.test(f) === (lang === 'hi')) : [];
  const suggestions = followUps.length ? followUps : prompts;

  return (
    <>
      <PageHeader title={t('chat.title')} subtitle={location ? `Answers use current data for ${location.name}, or a city you name.` : 'Name a city in your question, or set a location.'}
        action={
          <div className="flex items-center gap-2">
            <Select<Language> aria-label="Language" className="w-32" value={lang} onValue={(language) => setPrefs({ language })} options={LANGUAGES.map((l) => [l.code, l.label] as const)} />
            <Dialog>
              <DialogTrigger asChild><Button variant="outline" size="icon" aria-label={t('chat.clear')} disabled={!data.chat.length || busy}><Trash2 /></Button></DialogTrigger>
              <DialogContent title={t('chat.clear')} description="This permanently removes the conversation.">
                <div className="flex gap-2"><DialogClose asChild><Button variant="danger" onClick={() => update(() => ({ chat: [] }))}>Delete conversation</Button></DialogClose><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose></div>
              </DialogContent>
            </Dialog>
          </div>
        } />
      {!aiConfigured && <Notice className="mb-4">The AI is not configured, so answers come from the built-in rule-based guide. Add Supabase and a Gemini key to enable it (see README).</Notice>}
      <Card className="flex h-[min(70vh,44rem)] min-h-96 flex-col p-0">
        <div ref={log} className="flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-label="Conversation" aria-live="polite" tabIndex={0}>
          {data.chat.length === 0 && <div className="grid h-full place-items-center text-center"><div><Bot className="mx-auto mb-2 size-10 text-primary" aria-hidden /><p className="max-w-sm text-muted">{t('chat.empty')}</p></div></div>}
          {data.chat.map((m) => (
            <div key={m.id} className={`flex gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full ${m.role === 'user' ? 'bg-sky' : 'bg-mint'}`} aria-hidden>{m.role === 'user' ? <User className="size-4" /> : <Bot className="size-4" />}</span>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${m.role === 'user' ? 'bg-primary text-white' : 'bg-bg'}`}>
                <span className="sr-only">{m.role === 'user' ? 'You: ' : 'Assistant: '}</span>
                <p className="whitespace-pre-line break-words">{m.content}</p>
                {m.role === 'assistant' && <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted"><Tag tone={m.mode === 'gemini' ? 'green' : 'neutral'}>{m.mode === 'gemini' ? 'Gemini' : 'Rule-based guide'}</Tag>{m.context}</p>}
              </div>
            </div>
          ))}
          {busy && <p className="flex items-center gap-2 text-sm text-muted" role="status"><Loader2 className="size-4 animate-spin" />{t('chat.thinking')}</p>}
        </div>
        <div className="border-t border-line p-3">
          {!online && (
            <p role="status" className="mb-2 rounded-xl border border-warning bg-warning-soft px-3 py-1.5 text-xs text-ink">
              You are offline — live AI answers and city lookups require a connection.
            </p>
          )}
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1" aria-label="Suggested questions" role="group">
            {suggestions.map((s) => <Button key={s} variant="secondary" size="sm" className="shrink-0" disabled={busy || !online} onClick={() => void send(s)}>{s}</Button>)}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('chat.placeholder')} aria-label={t('chat.placeholder')} maxLength={800} className="rounded-full" disabled={!online} />
            {SpeechCtor() && <Button variant={listening ? 'danger' : 'outline'} size="icon" aria-label={t('chat.voice')} aria-pressed={listening} onClick={toggleVoice} disabled={!online}><Mic /></Button>}
            <Button type="submit" size="icon" aria-label={t('chat.send')} disabled={busy || !text.trim() || !online}><Send /></Button>
          </form>
          {listening && <p className="mt-1 text-xs text-muted" role="status">Listening… your browser may send audio to its speech service.</p>}
          {voiceError && <p role="alert" className="mt-1 text-xs text-danger-ink">{voiceError}</p>}
        </div>
      </Card>
      <Disclaimer className="mt-3" />
    </>
  );
}
