/**
 * Floating AI-assistant button (bottom-right).
 * On mobile it slides up as a bottom sheet; on desktop it opens as a floating card.
 * Hidden when the user is already on the /app/assistant page.
 */
import { Bot, Loader2, Mic, Send, Trash2, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Tag } from '../common';
import { Button } from '../ui/button';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../ui/dialog';
import { Input, Select } from '../ui/form';
import { useApp } from '../../context/AppContext';
import { useEnvironment } from '../../context/EnvironmentContext';
import { findCityInText } from '../../data/cities';
import { LANGUAGES } from '../../i18n';
import { defaultStandard, getSnapshot } from '../../services/airQuality';
import { aiConfigured, askAi } from '../../services/gemini';
import { searchLocations } from '../../services/geolocation';
import type { ChatMessage, EnvironmentSnapshot, GeoLocation, Language } from '../../types';
import { buildAdvisorInput } from '../../utils/aiInput';
import { CATEGORIES, STANDARD_SHORT } from '../../utils/aqi/categories';
import { fmtDateTime, staleBannerMessage, uid } from '../../utils/format';
import { guideReply } from '../../utils/guide';
import { useOnlineStatus } from '../../utils/pwa';
import { cn } from '../../utils/cn';

/* ------------------------------------------------------------------ types */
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

const NOT_PLACES = new Set([
  'the', 'india', 'morning', 'evening', 'winter', 'summer',
  'pm', 'aqi', 'my', 'this', 'delhi ncr', 'hindi', 'english',
]);

/* --------------------------------------------------------------- ChatPanel */
function ChatPanel({ onClose }: { onClose: () => void }) {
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

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [data.chat.length, busy]);
  useEffect(() => () => recognition.current?.stop(), []);

  async function currentData(
    question: string,
  ): Promise<{ snapshot: EnvironmentSnapshot | null; reason: string | null }> {
    let asked: GeoLocation | null = findCityInText(question);
    if (!asked) {
      const name = question.match(
        /\b(?:in|at)\s+([A-Z][a-zA-Z]{2,}(?:\s[A-Z][a-zA-Z]+)?)/,
      )?.[1];
      if (name && !NOT_PLACES.has(name.toLowerCase())) {
        asked = (await searchLocations(name).catch(() => []))[0] ?? null;
        if (!asked) return { snapshot: null, reason: `I could not find data for "${name}".` };
      }
    }
    const sameAsCurrent =
      asked &&
      location &&
      Math.abs(asked.latitude - location.latitude) < 0.2 &&
      Math.abs(asked.longitude - location.longitude) < 0.2;
    const target = asked && !sameAsCurrent ? asked : location;
    if (!target) return { snapshot: null, reason: 'No location is selected.' };
    if (demo) {
      return asked && !sameAsCurrent
        ? { snapshot: null, reason: `Demo mode has no data for ${asked.name}.` }
        : { snapshot, reason: snapshot ? null : 'Sample data is still loading.' };
    }
    if (
      target === location &&
      snapshot?.reading &&
      Date.now() - Date.parse(snapshot.fetchedAt) < 10 * 60_000
    )
      return { snapshot, reason: null };
    const fresh = await getSnapshot(
      target,
      target === location ? standard : (prefs.standard ?? defaultStandard(target)),
    );
    return fresh.reading
      ? { snapshot: fresh, reason: null }
      : { snapshot: null, reason: `Current data for ${target.name} is unavailable.` };
  }

  async function send(question: string) {
    const q = question.trim().slice(0, 800);
    if (!q || busy) return;
    const history = data.chat
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    const userMsg: ChatMessage = {
      id: uid(), role: 'user', content: q, createdAt: new Date().toISOString(),
    };
    update((d) => ({ chat: [...d.chat, userMsg].slice(-100) }));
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
    const context =
      r && snap
        ? `${snap.location.name} · ${r.sourceLabel} · ${fmtDateTime(r.timestamp, snap.location.timezone)} · ${STANDARD_SHORT[r.standard]} ${r.aqi}`
        : (reason ?? 'No current data');
    let reply: Pick<ChatMessage, 'content' | 'followUps' | 'mode'>;
    const fallback = () => {
      const g = guideReply(q, snap, prefs, lang);
      return {
        content: reason ? `${reason}\n\n${g.reply}` : g.reply,
        followUps: g.followUps,
        mode: 'guide' as const,
      };
    };
    if (!aiConfigured) {
      reply = fallback();
    } else {
      try {
        const input = snap ? buildAdvisorInput(snap, prefs, lang) : null;
        const a = await askAi({
          message: q, language: lang, history, context: input,
          unavailable_reason: input ? null : reason,
          reference_categories: CATEGORIES[snap?.standard ?? standard].map(
            ({ label, min, max }) => ({ label, min, max }),
          ),
        });
        reply = { content: a.reply.replace(/\*\*/g, ''), followUps: a.followUps, mode: 'gemini' };
      } catch (e) {
        const f = fallback();
        reply = {
          ...f,
          content: `${lang === 'hi' ? 'AI अभी उपलब्ध नहीं है' : 'The AI is unavailable'} (${(e as Error).message})\n\n${f.content}`,
        };
      }
    }
    const basedOn = r && snap
      ? `Based on ${r.sourceLabel} reading from ${fmtDateTime(r.timestamp, snap.location.timezone)}.${staleBannerMessage(r) ? ` (${staleBannerMessage(r)})` : ''}`
      : null;
    if (basedOn) {
      reply = { ...reply, content: `${basedOn}\n\n${reply.content}` };
    }
    update((d) => ({
      chat: [
        ...d.chat,
        { id: uid(), role: 'assistant' as const, createdAt: new Date().toISOString(), context, ...reply },
      ].slice(-100),
    }));
    setBusy(false);
  }

  function toggleVoice() {
    if (listening) { recognition.current?.stop(); return; }
    const Ctor = SpeechCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = LANGUAGES.find((l) => l.code === lang)!.speech;
    rec.onresult = (e) => setText(e.results[0]?.[0]?.transcript ?? '');
    rec.onerror = (e) =>
      setVoiceError(
        e.error === 'not-allowed'
          ? 'Microphone permission was declined.'
          : 'Voice input did not work. Please type instead.',
      );
    rec.onend = () => setListening(false);
    recognition.current = rec;
    setVoiceError('');
    setListening(true);
    rec.start();
  }

  const last = data.chat[data.chat.length - 1];
  const prompts = (['chat.p1', 'chat.p2', 'chat.p3', 'chat.p4'] as const).map(t);
  const followUps =
    last?.role === 'assistant'
      ? (last.followUps ?? []).filter(
          (f) => /[\u0900-\u097F]/.test(f) === (lang === 'hi'),
        )
      : [];
  const suggestions = followUps.length ? followUps : prompts;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* ── Header ── */}
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
        <Bot className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">AI Assistant</span>
        <Select<Language>
          aria-label="Language"
          className="h-8 w-auto min-w-[5.25rem] text-xs"
          value={lang}
          onValue={(language) => setPrefs({ language })}
          options={LANGUAGES.map((l) => [l.code, l.label] as const)}
        />
        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label={t('chat.clear')}
              disabled={!data.chat.length || busy}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </DialogTrigger>
          <DialogContent
            title={t('chat.clear')}
            description="This permanently removes the conversation."
          >
            <div className="flex gap-2">
              <DialogClose asChild>
                <Button variant="danger" onClick={() => update(() => ({ chat: [] }))}>
                  Delete conversation
                </Button>
              </DialogClose>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>
        <button
          type="button"
          onClick={onClose}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-bg hover:text-ink"
          aria-label="Close assistant"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* ── Chat log ── */}
      <div
        ref={log}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3"
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        tabIndex={0}
      >
        {data.chat.length === 0 && (
          <div className="grid h-full place-items-center text-center">
            <div>
              <Bot className="mx-auto mb-2 size-9 text-primary" aria-hidden />
              <p className="max-w-[16rem] text-sm text-muted">{t('chat.empty')}</p>
            </div>
          </div>
        )}
        {data.chat.map((m) => (
          <div key={m.id} className={`flex gap-2 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full ${m.role === 'user' ? 'bg-sky' : 'bg-mint'}`}
              aria-hidden
            >
              {m.role === 'user' ? <User className="size-3.5" /> : <Bot className="size-3.5" />}
            </span>
            <div
              className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.role === 'user' ? 'bg-primary text-white' : 'bg-bg'}`}
            >
              <span className="sr-only">{m.role === 'user' ? 'You: ' : 'Assistant: '}</span>
              <p className="whitespace-pre-line break-words">{m.content}</p>
              {m.role === 'assistant' && (
                <p className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                  <Tag tone={m.mode === 'gemini' ? 'green' : 'neutral'}>
                    {m.mode === 'gemini' ? 'Gemini' : 'Guide'}
                  </Tag>
                  {m.context}
                </p>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="size-4 animate-spin" />
            {t('chat.thinking')}
          </p>
        )}
      </div>

      {/* ── Input area ── */}
      <div className="shrink-0 border-t border-line p-3">
        {!online && (
          <p role="status" className="mb-2 rounded-xl border border-warning bg-warning-soft px-3 py-1.5 text-xs text-ink">
            You are offline — AI chat requires a connection.
          </p>
        )}
        <div
          className="mb-2 flex gap-1.5 overflow-x-auto pb-1"
          aria-label="Suggested questions"
          role="group"
        >
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="shrink-0 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-bg disabled:opacity-50"
              disabled={busy || !online}
              onClick={() => void send(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('chat.placeholder')}
            aria-label={t('chat.placeholder')}
            maxLength={800}
            className="min-w-0 flex-1 rounded-full text-sm"
            disabled={!online}
          />
          {SpeechCtor() && (
            <Button
              type="button"
              variant={listening ? 'danger' : 'outline'}
              size="icon"
              className="shrink-0"
              aria-label={t('chat.voice')}
              aria-pressed={listening}
              onClick={toggleVoice}
              disabled={!online}
            >
              <Mic />
            </Button>
          )}
          <Button
            type="submit"
            size="icon"
            className="shrink-0"
            aria-label={t('chat.send')}
            disabled={busy || !text.trim() || !online}
          >
            <Send />
          </Button>
        </form>
        {listening && (
          <p className="mt-1 text-xs text-muted" role="status">
            Listening… your browser may send audio to its speech service.
          </p>
        )}
        {voiceError && (
          <p role="alert" className="mt-1 text-xs text-danger-ink">
            {voiceError}
          </p>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------- AiAssistantFab */
export function AiAssistantFab() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  // The full-page assistant already shows the chat; no need for the FAB there.
  if (pathname === '/app/assistant') return null;

  return (
    <>
      {/* Mobile backdrop — tap to close */}
      {open && (
        <div
          className="fixed inset-0 z-[955] bg-ink/30 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      {/* Chat panel */}
      <div
        role="dialog"
        aria-label="AI Assistant"
        aria-modal={open}
        aria-hidden={!open}
        inert={!open || undefined}
        className={cn(
          'fixed z-[960] flex flex-col border border-line bg-surface shadow-card',
          'transition-all duration-300 ease-in-out',
          /* Mobile: full-width bottom sheet with safe-area bottom padding */
          'inset-x-0 bottom-0 rounded-t-3xl pb-[env(safe-area-inset-bottom)]',
          /* Desktop: floating card, capped to viewport height */
          'lg:inset-x-auto lg:bottom-24 lg:right-6 lg:w-[23rem] lg:rounded-3xl lg:pb-0',
          /* Height */
          'h-[82dvh] max-h-[calc(100dvh-1rem)] lg:h-[min(36rem,calc(100dvh-7.5rem))]',
          /* Visibility */
          open
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'max-lg:translate-y-full lg:translate-y-4 opacity-0 pointer-events-none',
        )}
      >
        {/* Drag handle — visual cue on mobile */}
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line lg:hidden" aria-hidden />
        {/* Only render chat when open (saves memory / network calls) */}
        {open && <ChatPanel onClose={() => setOpen(false)} />}
      </div>

      {/* FAB button — hidden on mobile when chat is open so it never overlaps the Send button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={open}
        className={cn(
          'fixed z-[965] flex size-14 items-center justify-center rounded-full',
          'bg-primary text-white shadow-lg',
          'transition-all duration-300 hover:bg-primary-dark active:scale-95',
          /* Above bottom nav on mobile */
          'bottom-20 right-4',
          /* Desktop: larger gap, no bottom nav conflict */
          'lg:bottom-6 lg:right-6',
          open && 'max-lg:hidden',
        )}
      >
        {open
          ? <X className="size-6" />
          : <Bot className="size-6" />}
      </button>
    </>
  );
}

