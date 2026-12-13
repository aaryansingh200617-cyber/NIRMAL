import { Check, Copy, HelpCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AqiReading, EnvironmentSnapshot } from '../../types';
import { healthRisk } from '../../utils/advice';
import { CATEGORIES, POLLUTANTS, SCALE_MAX, STANDARD_LABEL, STANDARD_SHORT } from '../../utils/aqi/categories';
import { buildCitation, staleBannerMessage } from '../../utils/format';
import { useReducedMotion } from '../../utils/motion';
import { useApp } from '../../context/AppContext';
import { CategoryBadge, Notice, ReadingMeta, SourceTrail, Tag } from '../common';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Dialog, DialogContent, DialogTrigger } from '../ui/dialog';

const polar = (frac: number, r: number) => {
  const a = Math.PI * (1 - frac);
  return [100 + r * Math.cos(a), 100 - r * Math.sin(a)] as const;
};
const arc = (from: number, to: number, r = 82) => {
  const [x1, y1] = polar(from, r);
  const [x2, y2] = polar(to, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
};

export function Gauge({ reading, stale = false }: { reading: AqiReading; stale?: boolean }) {
  const max = SCALE_MAX[reading.standard];
  const aqi = reading.aqi ?? 0;
  const cats = CATEGORIES[reading.standard];
  const targetFrac = Math.min(1, aqi / max);
  const reduced = useReducedMotion();
  const [frac, setFrac] = useState(reduced ? targetFrac : 0);
  const currentFrac = useRef(reduced ? targetFrac : 0);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (reduced || typeof requestAnimationFrame === 'undefined') {
      currentFrac.current = targetFrac;
      setFrac(targetFrac);
      hasAnimated.current = true;
      return;
    }
    const from = hasAnimated.current ? currentFrac.current : 0;
    const duration = hasAnimated.current ? 240 : 700;
    hasAnimated.current = true;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = from + (targetFrac - from) * eased;
      currentFrac.current = next;
      setFrac(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetFrac, reduced]);

  const [mx, my] = polar(frac, 82);
  return (
    <div className="relative flex w-full max-w-sm flex-col items-center">
      <svg
        viewBox="0 0 200 112"
        className={`w-full ${stale ? 'opacity-55' : ''}`}
        role="img"
        aria-label={`${STANDARD_SHORT[reading.standard]} ${aqi}, ${reading.category?.label}, on a scale of 0 to ${max}${stale ? ' (stale reading)' : ''}`}
      >
        {cats.map((c) => {
          const a = Math.min(1, Math.max(0, c.min - 1) / max);
          const b = Math.min(1, c.max / max);
          return b > a ? <path key={c.label} d={arc(a + 0.004, b - 0.004)} stroke={c.color} strokeWidth={14} fill="none" opacity={c.level === reading.category?.level ? 1 : 0.4} /> : null;
        })}
        <circle cx={mx} cy={my} r={8} fill="#fff" stroke="#263b34" strokeWidth={4} />
        <text x="100" y="86" textAnchor="middle" fontSize="40" fontWeight="700" fill="#263b34">{reading.aqi ?? '—'}</text>
        <text x="100" y="102" textAnchor="middle" fontSize="10" fill="#51655d">{STANDARD_SHORT[reading.standard]}</text>
        <text x="18" y="112" textAnchor="middle" fontSize="8" fill="#51655d">0</text>
        <text x="182" y="112" textAnchor="middle" fontSize="8" fill="#51655d">{max}{reading.standard === 'eu' ? '+' : ''}</text>
      </svg>
      {stale && (
        <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-warning bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-ink">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          Stale reading
        </span>
      )}
    </div>
  );
}

export function Explanation({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const r = snapshot.reading!;
  return (
    <div className="space-y-4 text-sm">
      <p>An Air Quality Index turns pollutant readings into one number with a category. Higher means more polluted. It describes the outdoor air, not your personal health.</p>
      <p>
        <strong>Right now: {r.aqi} — {r.category?.label}.</strong> {r.category?.meaning}
        {r.dominant && <> The number is driven mainly by <strong>{POLLUTANTS[r.dominant].label}</strong> ({POLLUTANTS[r.dominant].name.toLowerCase()}). {POLLUTANTS[r.dominant].about}</>}
      </p>
      {r.standard === 'cpcb' && <p>India’s CPCB method gives every pollutant a sub-index and reports the highest. It needs at least three pollutants, including PM2.5 or PM10.</p>}
      <table className="w-full text-left">
        <caption className="mb-1 text-left font-semibold">{STANDARD_LABEL[r.standard]} categories</caption>
        <thead className="sr-only"><tr><th>Category</th><th>Range</th></tr></thead>
        <tbody>
          {CATEGORIES[r.standard].map((c) => (
            <tr key={c.label} className="border-t border-line">
              <td className="py-1.5"><CategoryBadge category={c} className="text-xs" /></td>
              <td className="py-1.5 tabular-nums">{c.min}{c.max === 500 && r.standard === 'eu' ? '+' : `–${c.max}`}</td>
              <td className="py-1.5 pl-2 text-muted">{c.level === r.category?.level ? '← now' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.notes.length > 0 && <ul className="list-disc space-y-1 pl-5 text-muted">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <ReadingMeta reading={r} timeZone={snapshot.location.timezone} units="index points" />
    </div>
  );
}

export function AqiCard({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const { prefs } = useApp();
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const r = snapshot.reading!;
  const risk = r.category ? healthRisk(r.category.level, prefs, prefs.language) : null;
  const staleMsg = staleBannerMessage(r);
  const isStale = staleMsg !== null;
  const failedStations = snapshot.attempts.filter(
    (a) => (a.source === 'cpcb' || a.source === 'openaq') && (a.status === 'stale' || a.status === 'insufficient'),
  );

  async function copyCitation() {
    const text = buildCitation(snapshot, typeof window !== 'undefined' ? window.location.origin : undefined);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 3000);
    } catch {
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 3000);
    }
  }
  return (
    <Card className="grid gap-4 sm:gap-6 md:grid-cols-2" aria-label="Current air quality">
      {staleMsg && (
        <Notice tone="warning" className="md:col-span-2">
          <strong>{staleMsg}</strong>
        </Notice>
      )}
      {failedStations.length > 0 && (
        <Notice tone="info" className="md:col-span-2">
          <span className="font-semibold">Station validation note: </span>
          {failedStations.map((a) => `${a.source === 'cpcb' ? 'CPCB' : 'OpenAQ'}: ${a.message}`).join(' · ')}
        </Notice>
      )}
      <div className="flex flex-col items-center text-center">
        <h2 className="mb-2 self-start text-base">Air quality now · {snapshot.location.name}</h2>
        <Dialog>
          <DialogTrigger asChild>
            <button type="button" className="flex w-full flex-col items-center rounded-2xl p-2 hover:bg-bg" aria-label="Explain this air quality reading">
              <Gauge reading={r} stale={isStale} />
              {r.category && <CategoryBadge category={r.category} className="mt-2" />}
              <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary-dark"><HelpCircle className="size-4" aria-hidden />What does this mean?</span>
            </button>
          </DialogTrigger>
          <DialogContent title="Understanding this reading"><Explanation snapshot={snapshot} /></DialogContent>
        </Dialog>
      </div>
      <div className="flex flex-col justify-center gap-3">
        {risk && (
          <div className="rounded-2xl bg-sky p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Health risk summary for your profile</p>
            <p className="mt-1 text-lg font-semibold">{risk.title}</p>
            <p className="text-sm">{r.category!.meaning}</p>
            <p className="mt-1 text-xs text-muted">{risk.detail}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2 text-sm">
          {r.dominant && <Tag tone="green">Main pollutant: {POLLUTANTS[r.dominant].label}</Tag>}
          {r.stationName && <Tag>{r.stationName}{r.distanceKm != null ? ` · ${r.distanceKm} km` : ''}</Tag>}
          {r.pollutants.some((p) => p.quality === 'suspect') && <Tag tone="warning">Some values flagged as suspect</Tag>}
        </div>
        <ReadingMeta reading={r} timeZone={snapshot.location.timezone} units="index points" />
        {r.sourceKind === 'model' && <p className="text-xs text-muted">Modelled over a wide area (about 45 km grid outside Europe). Not a street-level measurement.</p>}
        <SourceTrail snapshot={snapshot} />
        <div className="flex flex-wrap items-center gap-2">
          <Dialog>
            <DialogTrigger asChild><Button variant="outline" size="sm">How is this calculated?</Button></DialogTrigger>
            <DialogContent title="Calculation details">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[20rem] text-left text-sm">
                  <thead><tr className="text-muted"><th className="py-1 pr-2">Pollutant</th><th className="pr-2">Value used</th><th className="pr-2">Basis</th><th>Sub-index</th></tr></thead>
                  <tbody>
                    {r.pollutants.map((p) => (
                      <tr key={p.id} className="border-t border-line">
                        <td className="py-1.5 pr-2 font-medium">{POLLUTANTS[p.id].label}</td>
                        <td className="pr-2 tabular-nums">{Math.round(p.value * 10) / 10} {p.unit === 'sub-index' ? 'index' : p.unit}</td>
                        <td className="pr-2 text-muted">{p.averaging}</td>
                        <td className="tabular-nums">{p.quality === 'suspect' ? 'excluded' : (p.subIndex ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {r.notes.map((n) => <p key={n} className="mt-2 text-sm text-muted">{n}</p>)}
              <div className="mt-3"><ReadingMeta reading={r} timeZone={snapshot.location.timezone} /></div>
            </DialogContent>
          </Dialog>
          <Button variant="outline" size="sm" onClick={() => void copyCitation()}>
            {copyStatus === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copyStatus === 'copied' ? 'Copied' : 'Copy citation'}
          </Button>
          <span role="status" aria-live="polite" className="text-xs text-muted">
            {copyStatus === 'copied'
              ? 'Citation copied to clipboard.'
              : copyStatus === 'error'
                ? 'Could not access clipboard.'
                : ''}
          </span>
        </div>
      </div>
    </Card>
  );
}
