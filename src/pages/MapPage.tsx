import { Crosshair, Globe, Loader2, LocateFixed, MapPin, Trees } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CategoryBadge, PageHeader, ReadingMeta, Tag } from '../components/common';
import { CompareCard } from '../components/common/Compare';
import { LocationSearch } from '../components/common/Location';
import { NeedsData } from '../components/common/NeedsData';
import MapView, { type MapPoint } from '../components/map/MapView';
import { herePoint, ReadingPopup, stationPoints } from '../components/map/stationPoints';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';
import { useComparison } from '../hooks/useComparison';
import { defaultStandard, getOpenAqStation, getSnapshot } from '../services/airQuality';
import { describeCoordinates, findParks, type Park } from '../services/geolocation';
import { cpcbReading } from '../services/sources/cpcb';
import { cpcbAllStationsDirect, cpcbDirectConfigured } from '../services/sources/cpcbDirect';
import type { AqiReading, EnvironmentSnapshot, GeoLocation, StationSummary } from '../types';
import { CATEGORIES, POLLUTANTS, STANDARD_LABEL, STANDARD_SHORT } from '../utils/aqi/categories';

const INDIA_CENTER: [number, number] = [22.5, 79.0];
const INDIA_ZOOM = 5;
const LOCAL_ZOOM = 11;

function Legend({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs text-muted">
        {STANDARD_LABEL[snapshot.standard]} scale. Every dot is colored by its AQI category; move the map to check the AQI under the center pin.
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {CATEGORIES[snapshot.standard].map((c) => (
          <li key={c.label}>
            <CategoryBadge category={c} className="text-xs" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PinnedAqiCard({
  pinned,
  onUseLocation,
}: {
  pinned: { loc: GeoLocation; snap: EnvironmentSnapshot | null; loading: boolean; error: string | null };
  onUseLocation: (loc: GeoLocation) => void;
}) {
  const r = pinned.snap?.reading;
  return (
    <Card className="border-primary/30 bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-dark">
            <Crosshair className="size-3.5 shrink-0" aria-hidden />
            Area under center pin
          </p>
          <h2 className="mt-0.5 truncate text-base font-semibold">
            {pinned.loc.name}
            <span className="ml-2 text-xs font-normal text-muted">
              ({pinned.loc.latitude.toFixed(3)}, {pinned.loc.longitude.toFixed(3)})
            </span>
          </h2>
        </div>
        <Button variant="outline" size="sm" onClick={() => onUseLocation(pinned.loc)}>
          <MapPin className="size-3.5" />
          Set as my location
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {pinned.loading ? (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="size-4 animate-spin text-primary" />
            Checking AQI for this area…
          </p>
        ) : pinned.error ? (
          <p className="text-sm text-danger-ink" role="alert">{pinned.error}</p>
        ) : r?.category ? (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums">{r.aqi}</span>
              <span className="text-xs font-medium text-muted">{STANDARD_SHORT[r.standard]}</span>
            </div>
            <CategoryBadge category={r.category} />
            {r.dominant && <Tag tone="green">Main: {POLLUTANTS[r.dominant].label}</Tag>}
            {r.stationName && (
              <Tag>
                {r.stationName}
                {r.distanceKm != null ? ` · ${r.distanceKm} km` : ''}
              </Tag>
            )}
            <ReadingMeta reading={r} timeZone={pinned.loc.timezone} className="w-full" />
          </>
        ) : (
          <p className="text-sm text-muted">No AQI reading available at this pin.</p>
        )}
      </div>
    </Card>
  );
}

function MapBody({ snapshot }: { snapshot: EnvironmentSnapshot }) {
  const { prefs, demo } = useApp();
  const { setLocation } = useEnvironment();
  const comparison = useComparison();
  const [loaded, setLoaded] = useState<Record<string, { reading: AqiReading | null; error?: string; busy?: boolean }>>({});
  const [parks, setParks] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; list: Park[] }>({ status: 'idle', list: [] });

  // Default to All-India view so the entire country's AQI stations appear colored on the map
  const [viewMode, setViewMode] = useState<'india' | 'local'>('india');
  const [focus, setFocus] = useState<[number, number]>(INDIA_CENTER);
  const [zoom, setZoom] = useState<number>(INDIA_ZOOM);

  // All-India CPCB stations state
  const [indiaPoints, setIndiaPoints] = useState<MapPoint[]>([]);
  const [indiaLoading, setIndiaLoading] = useState(false);

  const [pinned, setPinned] = useState<{
    loc: GeoLocation;
    snap: EnvironmentSnapshot | null;
    loading: boolean;
    error: string | null;
  }>({
    loc: snapshot.location,
    snap: snapshot,
    loading: false,
    error: null,
  });

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqIdRef = useRef(0);

  // Load all India CPCB stations once (cached for 10 min in cpcbDirect)
  useEffect(() => {
    if (!cpcbDirectConfigured || demo) return;
    let alive = true;
    setIndiaLoading(true);
    cpcbAllStationsDirect()
      .then((all) => {
        if (!alive) return;
        const pts: MapPoint[] = [];
        for (const s of all) {
          const c = cpcbReading(s);
          if (!c.reading) continue;
          pts.push({
            id: `india:${s.id}`,
            latitude: s.latitude,
            longitude: s.longitude,
            title: `${s.station}${s.city ? `, ${s.city}` : ''}`,
            reading: c.reading,
            kind: 'station',
            popup: (
              <ReadingPopup
                title={`${s.station}${s.city ? ` (${s.city})` : ''}`}
                reading={c.reading}
                timeZone="Asia/Kolkata"
              />
            ),
          });
        }
        setIndiaPoints(pts);
      })
      .catch(() => { /* Keep local stations fallback */ })
      .finally(() => { if (alive) setIndiaLoading(false); });
    return () => { alive = false; };
  }, [demo]);

  useEffect(() => {
    setParks({ status: 'idle', list: [] });
    setLoaded({});
    setPinned({ loc: snapshot.location, snap: snapshot, loading: false, error: null });
    if (viewMode === 'local') {
      setFocus([snapshot.location.latitude, snapshot.location.longitude]);
      setZoom(LOCAL_ZOOM);
    }
  }, [snapshot, viewMode]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const showAllIndia = () => {
    setViewMode('india');
    setFocus(INDIA_CENTER);
    setZoom(INDIA_ZOOM);
  };

  const showNearMe = () => {
    setViewMode('local');
    setFocus([snapshot.location.latitude, snapshot.location.longitude]);
    setZoom(LOCAL_ZOOM);
  };

  const handleCenterChange = useCallback(
    (lat: number, lon: number) => {
      const loc = describeCoordinates(lat, lon);
      if (timerRef.current) clearTimeout(timerRef.current);
      setPinned((prev) => ({ ...prev, loc, loading: true, error: null }));

      timerRef.current = setTimeout(() => {
        if (demo) {
          setPinned({ loc, snap: snapshot, loading: false, error: null });
          return;
        }
        const id = ++reqIdRef.current;
        const std = prefs.standard ?? defaultStandard(loc);
        getSnapshot(loc, std)
          .then((snap) => {
            if (id !== reqIdRef.current) return;
            setPinned({ loc, snap, loading: false, error: null });
          })
          .catch((e: Error) => {
            if (id !== reqIdRef.current) return;
            setPinned({ loc, snap: null, loading: false, error: e.message || 'Could not fetch AQI for this area.' });
          });
      }, 450);
    },
    [demo, prefs.standard, snapshot],
  );

  const activeSnap = pinned.snap ?? snapshot;
  const stations: StationSummary[] = activeSnap.stations.map((s) => ({ ...s, reading: loaded[s.id]?.reading ?? s.reading }));

  function open(s: StationSummary) {
    setViewMode('local');
    setFocus([s.latitude, s.longitude]);
    setZoom(12);
    if (s.reading || s.source !== 'openaq' || activeSnap.illustrative || loaded[s.id]?.busy) return;
    setLoaded((l) => ({ ...l, [s.id]: { reading: null, busy: true } }));
    getOpenAqStation(s, activeSnap.location, activeSnap.standard)
      .then((r) => setLoaded((l) => ({ ...l, [s.id]: { reading: r.reading, error: r.problem?.message } })))
      .catch((e: Error) => setLoaded((l) => ({ ...l, [s.id]: { reading: null, error: e.message } })));
  }

  const points: MapPoint[] = useMemo(() => [
    herePoint(snapshot),
    ...(viewMode === 'local' ? stationPoints({ ...activeSnap, stations }) : []),
    ...comparison.map((c) => ({
      id: `cmp:${c.location.latitude},${c.location.longitude}`, latitude: c.location.latitude, longitude: c.location.longitude, title: c.location.name, reading: c.reading, kind: 'place' as const,
      popup: <ReadingPopup title={c.location.name} reading={c.reading} timeZone={c.location.timezone} />,
    })),
    ...parks.list.map((p) => ({
      id: `park:${p.id}`, latitude: p.latitude, longitude: p.longitude, title: p.name, reading: null, kind: 'park' as const,
      popup: <div><strong>{p.name}</strong><div>Park · {p.distanceKm} km</div><div>No air reading for this park.</div></div>,
    })),
  ], [snapshot, activeSnap, loaded, comparison, parks.list, viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PinnedAqiCard pinned={pinned} onUseLocation={setLocation} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={viewMode === 'india' ? 'default' : 'outline'}
                size="sm"
                onClick={showAllIndia}
              >
                <Globe className="size-3.5" />
                All India AQI
              </Button>
              <Button
                variant={viewMode === 'local' ? 'default' : 'outline'}
                size="sm"
                onClick={showNearMe}
              >
                <LocateFixed className="size-3.5" />
                My Location
              </Button>
            </div>
            {indiaLoading ? (
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin" />
                Loading India stations…
              </span>
            ) : indiaPoints.length > 0 ? (
              <Tag tone="green">{indiaPoints.length} India stations live</Tag>
            ) : null}
          </div>

          <MapView
            className="h-[58vh] min-h-80"
            center={focus}
            zoom={zoom}
            points={points}
            circlePoints={indiaPoints}
            centerPin
            onCenterChange={handleCenterChange}
            onSelect={(p) => { const s = stations.find((x) => x.id === p.id); if (s) open(s); }}
          />
          <Legend snapshot={activeSnap} />
        </Card>
        <div className="space-y-4">
          <Card>
            <CardTitle>Stations near pin</CardTitle>
            {stations.length === 0 ? (
              <>
                <p className="text-sm text-muted">No station markers are available near this pin.</p>
                <ul className="mt-2 space-y-1 text-xs text-muted">{activeSnap.attempts.filter((a) => a.source === 'cpcb' || a.source === 'openaq').map((a) => <li key={a.source}><strong>{a.source === 'cpcb' ? 'CPCB' : 'OpenAQ'}:</strong> {a.message}</li>)}</ul>
                {activeSnap.reading && <ReadingMeta reading={activeSnap.reading} timeZone={activeSnap.location.timezone} className="mt-3" />}
              </>
            ) : (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {stations.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="w-full py-2.5 text-left hover:bg-bg" onClick={() => open(s)}>
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium">{s.name}<span className="block text-xs font-normal text-muted">{s.distanceKm} km</span></span>
                        {loaded[s.id]?.busy ? <Loader2 className="size-4 animate-spin" aria-label="Loading" /> : s.reading?.category ? <span className="flex shrink-0 items-center gap-1"><strong className="text-sm">{s.reading.aqi}</strong><CategoryBadge category={s.reading.category} className="text-xs" /></span> : <Tag>{s.source === 'openaq' ? 'Load' : 'No data'}</Tag>}
                      </span>
                      {s.reading && <ReadingMeta reading={s.reading} timeZone={activeSnap.location.timezone} units="index points" className="mt-1" />}
                      {loaded[s.id]?.error && <span role="alert" className="mt-1 block text-xs text-danger-ink">{loaded[s.id]!.error}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardTitle icon={<Trees />}>Nearby parks</CardTitle>
            {parks.status === 'done' && parks.list.length === 0 ? <p className="text-sm text-muted">No named parks found within 3 km in OpenStreetMap.</p> : (
              <ul className="space-y-1 text-sm">{parks.list.map((p) => <li key={p.id}><button type="button" className="text-left text-primary-dark underline" onClick={() => { setViewMode('local'); setFocus([p.latitude, p.longitude]); setZoom(14); }}>{p.name}</button> <span className="text-muted">{p.distanceKm} km</span></li>)}</ul>
            )}
            {parks.status !== 'done' && (
              <Button variant="outline" size="sm" disabled={parks.status === 'loading'} onClick={() => {
                setParks({ status: 'loading', list: [] });
                findParks(pinned.loc.latitude, pinned.loc.longitude).then((list) => setParks({ status: 'done', list })).catch(() => setParks({ status: 'error', list: [] }));
              }}>{parks.status === 'loading' ? 'Searching…' : 'Find parks within 3 km'}</Button>
            )}
            {parks.status === 'error' && <p role="alert" className="mt-2 text-sm text-danger-ink">Park search is unavailable right now.</p>}
            <p className="mt-2 text-xs text-muted">From OpenStreetMap. A park is not necessarily cleaner than elsewhere; check current conditions.</p>
          </Card>
        </div>
      </div>
      <CompareCard rows={comparison} />
    </>
  );
}

export default function MapPage() {
  const { setLocation } = useEnvironment();
  return (
    <>
      <PageHeader title="Pollution Map" subtitle="Live India AQI map colored by category scale. Move the map to check AQI under the center pin." action={<LocationSearch className="w-full md:hidden" onSelect={setLocation} />} />
      <NeedsData>{(s) => <MapBody snapshot={s} />}</NeedsData>
    </>
  );
}
