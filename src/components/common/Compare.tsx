import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useEnvironment } from '../../context/EnvironmentContext';
import { placeKey, type ComparedPlace } from '../../hooks/useComparison';
import { STANDARD_SHORT } from '../../utils/aqi/categories';
import { fmtDateTime } from '../../utils/format';
import { Button } from '../ui/button';
import { Card, CardTitle } from '../ui/card';
import { CategoryBadge, Tag } from '.';
import { LocationSearch } from './Location';

export function CompareCard({ rows }: { rows: ComparedPlace[] }) {
  const { prefs, setPrefs, demo } = useApp();
  const { snapshot, location } = useEnvironment();
  const here = location && snapshot ? [{ location, reading: snapshot.reading, status: 'ready' as const, current: true }] : [];
  const demoRows = demo && snapshot
    ? snapshot.stations.slice(0, 4).map((s) => ({ location: { ...snapshot.location, name: s.name, latitude: s.latitude, longitude: s.longitude }, reading: s.reading, status: 'ready' as const, current: false }))
    : [];
  const all = [...here, ...demoRows, ...rows.map((r) => ({ ...r, current: false }))];
  const full = prefs.comparePlaces.length >= 4;
  return (
    <Card>
      <CardTitle>Compare places</CardTitle>
      {demo ? (
        <p className="mb-3 text-sm text-muted">Demo mode compares sample stations. Turn demo mode off to compare real cities.</p>
      ) : full ? (
        <p className="mb-3 text-sm text-muted">Four places added. Remove one to add another.</p>
      ) : (
        <LocationSearch className="mb-3 max-w-md" placeholder="Add a city or locality to compare" onSelect={(l) => {
          if (![...prefs.comparePlaces, ...(location ? [location] : [])].some((p) => placeKey(p) === placeKey(l))) setPrefs({ comparePlaces: [...prefs.comparePlaces, l] });
        }} />
      )}
      {all.length === 0 ? (
        <p className="text-sm text-muted">Choose a location first.</p>
      ) : (
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead><tr className="text-muted"><th className="py-1 font-medium">Place</th><th className="font-medium">AQI</th><th className="font-medium">PM2.5 / PM10</th><th className="font-medium">Source and time</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {all.map((row) => {
                const r = row.reading;
                const pm = (id: string) => { const p = r?.pollutants.find((x) => x.id === id); return p && p.quality === 'ok' ? `${Math.round(p.value)} ${p.unit === 'sub-index' ? 'idx' : p.unit}` : '—'; };
                return (
                  <tr key={`${row.location.name}${placeKey(row.location)}`} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pr-2 font-medium">{row.location.name}{row.current && <span className="block text-xs font-normal text-muted">current</span>}</th>
                    <td className="py-2 pr-2">
                      {row.status === 'loading' ? 'Loading…' : r?.category ? <><span className="mr-2 font-bold tabular-nums">{r.aqi}</span><CategoryBadge category={r.category} className="text-xs" /><span className="mt-1 block text-xs text-muted">{STANDARD_SHORT[r.standard]}</span></> : <span className="text-muted">No data</span>}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">{pm('pm25')}<br />{pm('pm10')}</td>
                    <td className="py-2 pr-2 text-xs">{r ? <><Tag tone={r.illustrative ? 'warning' : 'neutral'}>{r.sourceLabel}</Tag><span className="mt-1 block text-muted">{fmtDateTime(r.timestamp, row.location.timezone)}</span></> : '—'}</td>
                    <td className="py-2">{!row.current && !demo && <Button variant="ghost" size="icon" aria-label={`Remove ${row.location.name}`} onClick={() => setPrefs({ comparePlaces: prefs.comparePlaces.filter((p) => placeKey(p) !== placeKey(row.location)) })}><X /></Button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Sources can differ between places, and station and model values are not directly equivalent. Nearby places may share one model grid cell.</p>
    </Card>
  );
}
