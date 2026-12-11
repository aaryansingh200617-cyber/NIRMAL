import { AlertTriangle, CircleAlert, CircleCheck, Clock, Info, OctagonAlert, TriangleAlert, Wind, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { AqiCategory, AqiReading, EnvironmentSnapshot, SeverityLevel } from '../../types';
import { useApp } from '../../context/AppContext';
import { HI_CATEGORY } from '../../utils/advice';
import { STANDARD_LABEL } from '../../utils/aqi/categories';
import { fmtDateTime, fmtTimeTz, freshness } from '../../utils/format';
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
    <div role="status" aria-label="Loading air quality data" className="grid gap-4 md:grid-cols-4">
      <Skeleton className="h-72 md:col-span-4" />
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
      <Skeleton className="h-64 md:col-span-4" />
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

/** Shows how the current source was chosen, including the ones that were skipped. */
export function SourceTrail({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const names = { cpcb: 'CPCB station', openaq: 'OpenAQ measurement', model: 'Model estimate', forecast: 'Forecast', sample: 'Sample data' };
  return (
    <details className="text-sm">
      <summary className="font-medium text-primary-dark">Why this data source?</summary>
      <ol className="mt-2 space-y-1.5">
        {snapshot.attempts.map((a) => (
          <li key={a.source} className="flex flex-wrap items-baseline gap-2">
            <Tag tone={a.status === 'used' ? 'green' : 'neutral'}>{a.status === 'used' ? '✓ Used' : a.status.replace('-', ' ')}</Tag>
            <span className="font-medium">{names[a.source]}</span>
            <span className="text-muted">{a.message}</span>
          </li>
        ))}
      </ol>
      {snapshot.reading && <p className="mt-2 text-xs text-muted">{snapshot.reading.sourceDetail}</p>}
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
