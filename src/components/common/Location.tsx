import { LocateFixed, Loader2, MapPin, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { CITIES } from '../../data/cities';
import { detectLocation, searchLocations } from '../../services/geolocation';
import type { GeoLocation } from '../../types';
import { useOnlineStatus } from '../../utils/pwa';
import { cn } from '@/utils/cn';
import { Button } from '../ui/button';
import { Input } from '../ui/form';

export function LocationSearch({ onSelect, placeholder = 'Search city or locality', className }: { onSelect: (l: GeoLocation) => void; placeholder?: string; className?: string }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GeoLocation[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();

  useEffect(() => {
    setActive(-1);
    if (q.trim().length < 2) { setResults([]); setStatus('idle'); return; }
    let live = true;
    setStatus('loading');
    const timer = setTimeout(() => {
      searchLocations(q)
        .then((r) => { if (live) { setResults(r); setStatus('done'); } })
        .catch(() => {
          if (!live) return;
          // Search service unreachable: fall back to the bundled city list.
          const t = q.trim().toLowerCase();
          setResults(CITIES.filter((c) => c.aliases.some((a) => a.includes(t))).map(({ aliases: _a, ...c }) => c));
          setStatus('error');
        });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [q]);

  const choose = (l: GeoLocation) => { onSelect(l); setQ(''); setOpen(false); };

  return (
    <div className={cn('relative', className)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <Input
        role="combobox" aria-expanded={open && results.length > 0} aria-controls={listId} aria-label={placeholder} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className="rounded-full pl-9" placeholder={placeholder} value={q} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && results.length) { e.preventDefault(); choose(results[Math.max(active, 0)]!); }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && status !== 'idle' && (
        <div className="absolute z-[1000] mt-1 w-full min-w-0 sm:min-w-64 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
          {status === 'loading' && <p className="flex items-center gap-2 p-3 text-sm text-muted" role="status"><Loader2 className="size-4 animate-spin" />Searching…</p>}
          {status === 'error' && <p className="border-b border-line p-3 text-xs text-muted">Search is unreachable. Showing built-in Indian cities.</p>}
          {status !== 'loading' && results.length === 0 && <p className="p-3 text-sm text-muted">No matching place found.</p>}
          <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto">
            {status !== 'loading' && results.map((r, i) => (
              <li key={`${r.latitude},${r.longitude}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(r)} className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-mint', i === active && 'bg-mint')}>
                  <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
                  <span><span className="font-medium">{r.name}</span> <span className="text-muted">{r.region}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Explains why location is wanted before the browser prompt, with manual search. */
export function LocationPicker({ onSelect }: { onSelect: (l: GeoLocation) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const online = useOnlineStatus();
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-mint/60 p-4 text-sm">
        <p className="font-semibold">Why we ask for your location</p>
        <p className="mt-1">It is used to find nearby air quality stations and local weather. It is rounded to about 1 km, saved with your preferences, and sent to the data services. The AI receives only a place name. You can skip this and search instead.</p>
      </div>
      {!online && (
        <p role="status" className="rounded-xl border border-warning bg-warning-soft px-3 py-2 text-xs font-medium text-ink">
          You are offline — city search and live location updates require an internet connection.
        </p>
      )}
      <Button disabled={busy || !online} onClick={() => { setBusy(true); setError(null); detectLocation().then(onSelect).catch((e: Error) => setError(e.message)).finally(() => setBusy(false)); }}>
        {busy ? <Loader2 className="animate-spin" /> : <LocateFixed />}Use my location
      </Button>
      {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      <div>
        <p className="mb-2 text-sm font-medium">Or search</p>
        <LocationSearch onSelect={onSelect} />
        <div className="mt-3 flex flex-wrap gap-2">
          {CITIES.slice(0, 6).map(({ aliases: _a, ...c }) => (
            <Button key={c.name} variant="outline" size="sm" onClick={() => onSelect(c)}>{c.name}</Button>
          ))}
        </div>
      </div>
    </div>
  );
}
