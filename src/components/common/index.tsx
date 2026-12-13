import { AlertTriangle, CircleAlert, CircleCheck, Clock, Info, OctagonAlert, TriangleAlert, Wind, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { AqiCategory, AqiReading, EnvironmentSnapshot, SeverityLevel } from '../../types';
import { useApp } from '../../context/AppContext';
import { HI_CATEGORY } from '../../utils/advice';
import { STANDARD_LABEL } from '../../utils/aqi/categories';
import { fmtDateTime, fmtDateTimeFull, fmtTimeTz, freshness } from '../../utils/format';
import { cn } from '@/utils/cn';
import { Card } from '../ui/card';

export const LEVEL_ICON: Record<SeverityLevel, LucideIcon> = {
  0: CircleCheck, 1: Info, 2: CircleAlert, 3: TriangleAlert, 4: AlertTriangle, 5: OctagonAlert,
};

/** Category shown with colour, icon and words, so colour is never the only cue. */
export function CategoryBadge({ category, className }: { category: AqiCategory; className?: string }) {
  const { prefs } = useApp();
  const Icon = LEVEL_ICON[category.level];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1 text-sm font-semibold', className)} style={{ background: category.color, color: category.textOn }}>
      <Icon className="size-4 shrink-0" aria-hidden />
      {prefs.language === 'hi' ? (HI_CATEGORY[category.label] ?? category.label) : category.label}
    </span>
  );
}

export function Tag({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warning' | 'green' | 'danger' }) {
  const tones = { neutral: 'bg-sky text-ink', warning: 'bg-warning-soft text-ink border border-warning', green: 'bg-mint text-primary-dark', danger: 'bg-danger-soft text-danger-ink border border-danger' };
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>;
}

function useMinuteTick() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const FRESHNESS_ICON = {
  fresh: CircleCheck,
  ageing: Clock,
  stale: TriangleAlert,
} as const;

const FRESHNESS_TONE = {
  fresh: 'text-primary-dark',
  ageing: 'text-ink',
  stale: 'text-danger-ink font-semibold',
} as const;

/** Source, station, relative age, measured/retrieved timestamps, standard & units: required next to every reading. */
export function ReadingMeta({ reading, timeZone, units, className }: { reading: AqiReading; timeZone?: string; units?: string; className?: string }) {
  const now = useMinuteTick();
  const f = freshness(reading, now, timeZone);
  const FreshIcon = FRESHNESS_ICON[f.level];
  const isModelOrForecast = reading.sourceKind === 'model' || reading.sourceKind === 'forecast';
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted', className)}>
      <Tag tone={reading.illustrative ? 'warning' : 'neutral'}>{reading.sourceLabel}</Tag>
      {reading.stationName && (
        <span>
          {reading.stationName}
          {reading.distanceKm != null ? ` (${reading.distanceKm} km)` : ''}
        </span>
      )}
      <span className={cn('inline-flex items-center gap-1', FRESHNESS_TONE[f.level])}>
        <FreshIcon className="size-3.5 shrink-0" aria-hidden />
        <span>{f.label}</span>
      </span>
      <span>
        · {isModelOrForecast ? 'Valid' : 'Measured'}{' '}
        <time dateTime={reading.timestamp}>{fmtDateTime(reading.timestamp, timeZone)}</time>
      </span>
      {reading.retrievedAt && (
        <span>
          · Retrieved <time dateTime={reading.retrievedAt}>{fmtTimeTz(reading.retrievedAt, timeZone)}</time>
        </span>
      )}
      <span>· {STANDARD_LABEL[reading.standard]}</span>
      {units && <span>· {units}</span>}
    </div>
  );
}

export const Provenance = ReadingMeta;

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-2xl bg-line/70', className)} aria-hidden />;

export function LoadingCards() {
  return (
    <div aria-busy="true" className="space-y-4">
      <p role="status" className="sr-only">Loading air quality data</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-72 md:col-span-2" />
      </div>
      <div className="grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
      </div>
      <Skeleton className="h-72" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-6xl space-y-4 p-4 lg:p-8">
      <p role="status" className="sr-only">Loading page</p>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-72" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

export function EmptyState({ title, children, icon: Icon = Wind, action, className }: { title: string; children?: ReactNode; icon?: LucideIcon; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-bg/60 px-5 py-8 text-center', className)}>
      <Icon className="size-8 text-primary" aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-md text-sm text-muted">{children}</div>}
      {action}
    </div>
  );
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warning' | 'danger'; children: ReactNode; className?: string }) {
  const Icon = tone === 'info' ? Info : TriangleAlert;
  const tones = { info: 'bg-sky border-sky', warning: 'bg-warning-soft border-warning', danger: 'bg-danger-soft border-danger' };
  return (
    <div role={tone === 'danger' ? 'alert' : 'note'} className={cn('flex gap-2 rounded-2xl border px-4 py-3 text-sm', tones[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Disclaimer({ className }: { className?: string }) {
  const { t } = useApp();
  return <p className={cn('text-xs text-muted', className)}>{t('disclaimer')}</p>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

const PROVIDER_INFO = {
  cpcb: {
    provider: 'Central Pollution Control Board (CPCB) via data.gov.in',
    dataset: 'Real-Time Air Quality Index (resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69)',
    url: 'https://www.data.gov.in/resource/real-time-air-quality-index-various-locations',
  },
  openaq: {
    provider: 'OpenAQ',
    dataset: 'OpenAQ v3 Hourly Station Measurements (/v3/locations, /v3/sensors/hours)',
    url: 'https://openaq.org/',
  },
  model: {
    provider: 'Open-Meteo & Copernicus Atmosphere Monitoring Service (CAMS)',
    dataset: 'Open-Meteo Air Quality API (/v1/air-quality)',
    url: 'https://open-meteo.com/',
  },
  forecast: {
    provider: 'Open-Meteo & Copernicus Atmosphere Monitoring Service (CAMS)',
    dataset: 'Open-Meteo Air Quality Forecast (/v1/air-quality)',
    url: 'https://open-meteo.com/',
  },
  sample: {
    provider: 'NIRMAL Demo Mode',
    dataset: 'Seeded illustrative sample (no live provider contacted)',
    url: '',
  },
} as const;

const STANDARD_METHOD = {
  cpcb: 'India NAQI: highest sub-index across at least 3 pollutants (including PM2.5 or PM10).',
  us: 'US EPA AQI: highest sub-index across available criteria pollutants (24-h PM / 8-h O₃, CO).',
  eu: 'European AQI: Copernicus CAMS index across PM2.5, PM10, NO₂, O₃ and SO₂.',
} as const;

/** Clear "Where this came from" provenance panel showing provider, timestamps, method, validation and skipped sources. */
export function SourceTrail({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const names = { cpcb: 'CPCB station', openaq: 'OpenAQ measurement', model: 'Model estimate', forecast: 'Forecast', sample: 'Sample data' };
  const r = snapshot.reading;
  const tz = snapshot.location.timezone;
  const info = r ? PROVIDER_INFO[r.sourceKind] : null;
  const suspect = r?.pollutants.filter((p) => p.quality === 'suspect') ?? [];
  const staleAttempts = snapshot.attempts.filter((a) => a.status === 'stale' || a.status === 'insufficient');
  const windows = r
    ? [...new Set(r.pollutants.map((p) => `${p.id.toUpperCase()}: ${p.averaging}`))]
    : [];

  return (
    <details className="rounded-2xl border border-line bg-bg/50 p-3 text-sm">
      <summary className="cursor-pointer font-medium text-primary-dark focus-visible:outline-none">
        Where this came from
      </summary>
      <div className="mt-3 space-y-3 text-xs sm:text-sm">
        {r && info && (
          <dl className="grid gap-2 sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-ink">Provider & dataset</dt>
              <dd className="text-muted">
                {info.provider} — {info.dataset}{' '}
                {info.url && (
                  <a className="font-medium text-primary-dark underline" href={info.url} target="_blank" rel="noreferrer">
                    Provider page
                  </a>
                )}
              </dd>
            </div>
            {(r.stationName || r.stationId) && (
              <div>
                <dt className="font-semibold text-ink">Station</dt>
                <dd className="text-muted">
                  {r.stationName ?? 'Unnamed station'}
                  {r.distanceKm != null ? ` · ${r.distanceKm} km away` : ''}
                  {r.stationId ? ` · ID: ${r.stationId}` : ''}
                </dd>
              </div>
            )}
            <div>
              <dt className="font-semibold text-ink">{r.sourceKind === 'model' || r.sourceKind === 'forecast' ? 'Valid / model time' : 'Measured at'}</dt>
              <dd className="text-muted">
                <time dateTime={r.timestamp}>{fmtDateTimeFull(r.timestamp, tz)}</time>
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">Retrieved at</dt>
              <dd className="text-muted">
                <time dateTime={r.retrievedAt ?? snapshot.fetchedAt}>{fmtDateTimeFull(r.retrievedAt ?? snapshot.fetchedAt, tz)}</time>
                {r.fromSavedFallback && ' (saved-snapshot fallback)'}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">AQI standard & method</dt>
              <dd className="text-muted">{STANDARD_LABEL[snapshot.standard]} — {STANDARD_METHOD[snapshot.standard]}</dd>
            </div>
            {windows.length > 0 && (
              <div>
                <dt className="font-semibold text-ink">Averaging windows</dt>
                <dd className="text-muted">{windows.join(' · ')}</dd>
              </div>
            )}
          </dl>
        )}

        <div>
          <p className="font-semibold text-ink">Validation checks</p>
          <p className="text-muted">
            Checks run: timestamp freshness (≤ 3 h), physical range/unit bounds, and cross-pollutant consistency (e.g. PM2.5 vs PM10).
          </p>
          {suspect.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-danger-ink">
              {suspect.map((p) => (
                <li key={p.id}>
                  <strong>{p.id.toUpperCase()}</strong> flagged as suspect: {p.issues.join(' ')}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-primary-dark">No pollutants flagged as suspect.</p>
          )}
          {staleAttempts.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-danger-ink">
              {staleAttempts.map((a) => (
                <li key={`${a.source}:${a.status}`}>
                  <strong>{names[a.source]}</strong> ({a.status}): {a.message}
                </li>
              ))}
            </ul>
          )}
          {r?.notes.map((n) => (
            <p key={n} className="mt-1 text-muted">{n}</p>
          ))}
        </div>

        <div>
          <p className="mb-1 font-semibold text-ink">Source priority trail</p>
          <ol className="space-y-1.5">
            {snapshot.attempts.map((a) => (
              <li key={a.source} className="flex flex-wrap items-baseline gap-2">
                <Tag tone={a.status === 'used' ? 'green' : a.status === 'stale' || a.status === 'insufficient' ? 'warning' : 'neutral'}>
                  {a.status === 'used' ? '✓ Used' : a.status.replace('-', ' ')}
                </Tag>
                <span className="font-medium">{names[a.source]}</span>
                <span className="text-muted">{a.message}</span>
              </li>
            ))}
          </ol>
        </div>
        {r && <p className="text-xs text-muted">{r.sourceDetail}</p>}
      </div>
    </details>
  );
}

export function NoData({ snapshot, notice, onRetry }: { snapshot: EnvironmentSnapshot | null; notice: string | null; onRetry: () => void }) {
  return (
    <Card>
      <EmptyState title="No current air quality data" action={<button type="button" className="mt-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-white" onClick={onRetry}>Try again</button>}>
        <p>We could not get a trustworthy reading for this place, so none is shown.</p>
        {notice && <p className="mt-1">{notice}</p>}
        {snapshot?.errors.map((e) => <p key={e} className="mt-1">{e}</p>)}
      </EmptyState>
      {snapshot && <div className="mt-3"><SourceTrail snapshot={snapshot} /></div>}
    </Card>
  );
}
