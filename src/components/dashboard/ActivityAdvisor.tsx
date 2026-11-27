import { Activity as ActivityIcon, Clock } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Audience, EnvironmentSnapshot, SeverityLevel } from '../../types';
import { activityVerdicts, bestWindows, RATING_LABEL, windowLabel, type Rating } from '../../utils/advice';
import { CATEGORIES } from '../../utils/aqi/categories';
import { fmtDateTime, fmtNum } from '../../utils/format';
import { CategoryBadge, ReadingMeta, Tag } from '../common';
import { Card, CardTitle } from '../ui/card';
import { Segmented } from '../ui/tabs';

export const RATING_STYLE: Record<Rating, { icon: string; cls: string }> = {
  good: { icon: '✓', cls: 'bg-mint text-primary-dark' },
  caution: { icon: '!', cls: 'bg-warning-soft border border-warning' },
  limit: { icon: '▲', cls: 'bg-warning border border-[#d9a23b]' },
  avoid: { icon: '✕', cls: 'bg-danger-soft text-danger-ink border border-danger' },
};

export function RatingBadge({ rating }: { rating: Rating }) {
  const { prefs } = useApp();
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${RATING_STYLE[rating].cls}`}><span aria-hidden>{RATING_STYLE[rating].icon}</span>{RATING_LABEL[rating][prefs.language]}</span>;
}

type Who = 'me' | 'child' | 'senior';

export function ActivityAdvisor({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const { prefs } = useApp();
  const [who, setWho] = useState<Who>('me');
  const r = snapshot.reading!;
  const audience: Audience = who === 'me' ? prefs.audience : who;
  const profile = { audience, activity: prefs.activity, sensitivities: who === 'me' ? prefs.sensitivities : [] };
  const verdicts = activityVerdicts(r.category!.level as SeverityLevel, profile, snapshot.weather, prefs.language)
    .filter((v) => who !== 'senior' || (v.key !== 'outdoorWork' && v.key !== 'play'))
    .filter((v) => who !== 'child' || v.key !== 'outdoorWork');
  return (
    <Card>
      <CardTitle icon={<ActivityIcon />} action={
        <Segmented<Who> label="Advice for" value={who} onChange={setWho} options={[['me', 'Me'], ['child', 'Children'], ['senior', 'Older adults']]} />
      }>Activity advisor</CardTitle>
      <ul className="divide-y divide-line">
        {verdicts.map((v) => (
          <li key={v.key} className="py-3">
            <div className="flex items-start justify-between gap-3"><h3 className="text-sm">{v.title}</h3><RatingBadge rating={v.rating} /></div>
            <p className="mt-1 text-sm">{v.advice}</p>
            <p className="mt-0.5 text-xs text-muted">{v.why}</p>
          </li>
        ))}
      </ul>
      <div className="mt-2"><ReadingMeta reading={r} timeZone={snapshot.location.timezone} /></div>
    </Card>
  );
}

export function BestTimes({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const tz = snapshot.location.timezone;
  const windows = bestWindows(snapshot);
  const noneClear = windows.length > 0 && windows.every((w) => w.band >= 3);
  return (
    <Card>
      <CardTitle icon={<Clock />}>Best times outdoors, next 24 hours</CardTitle>
      {windows.length === 0 ? (
        <p className="text-sm text-muted">No hourly forecast is available, so no time can be suggested.</p>
      ) : (
        <>
          {noneClear && <p className="mb-2 rounded-xl bg-warning-soft p-3 text-sm">Forecast particles stay high all day. These are only the least polluted hours, not clean ones.</p>}
          <ul className="space-y-2">
            {windows.map((w) => (
              <li key={w.time} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line px-3 py-2 text-sm">
                <span className="font-semibold">{windowLabel(w, tz)}</span>
                <span className="text-muted">PM2.5 {w.pm25} µg/m³{w.temperature != null ? ` · ${fmtNum(w.temperature)} °C` : ''}{w.rainChance != null ? ` · rain ${w.rainChance}%` : ''}</span>
                <CategoryBadge category={CATEGORIES.cpcb[w.band]!} className="text-xs" />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            <Tag tone={snapshot.illustrative ? 'warning' : 'neutral'}>{snapshot.illustrative ? 'Illustrative, not live' : 'Forecast'}</Tag>{' '}
            Ranked from forecast PM2.5, heat and rain; it changes with each forecast. Colour bands apply CPCB PM2.5 breakpoints to single hours, so they are indicative, not an official 24-hour AQI.{' '}Loaded {fmtDateTime(snapshot.fetchedAt, tz)}.
          </p>
        </>
      )}
    </Card>
  );
}
