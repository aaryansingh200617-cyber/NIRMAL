import type { EnvironmentSnapshot, StationSummary } from '../../types';
import { STANDARD_LABEL, STANDARD_SHORT } from '../../utils/aqi/categories';
import { fmtDateTime, fmtTimeTz, freshness } from '../../utils/format';
import type { MapPoint } from './MapView';
import type { AqiReading } from '../../types';

export function ReadingPopup({ title, reading, timeZone, note }: { title: string; reading: AqiReading | null; timeZone?: string; note?: string }) {
  const f = reading ? freshness(reading, Date.now(), timeZone) : null;
  return (
    <div style={{ minWidth: 200 }}>
      <strong>{title}</strong>
      {reading ? (
        <>
          <div>{STANDARD_SHORT[reading.standard]}: <strong>{reading.aqi}</strong> — {reading.category?.label} (index points)</div>
          {reading.pollutants.filter((p) => p.id === 'pm25' || p.id === 'pm10').map((p) => (
            <div key={p.id}>{p.id === 'pm25' ? 'PM2.5' : 'PM10'}: {Math.round(p.value)} {p.unit}{p.quality === 'suspect' ? ' (suspect)' : ''}</div>
          ))}
          <div style={{ marginTop: 4, fontSize: 11 }}>
            <div><strong>{reading.sourceLabel}</strong>{reading.distanceKm != null ? ` · ${reading.distanceKm} km` : ''}</div>
            <div>{f?.label} · <time dateTime={reading.timestamp}>{fmtDateTime(reading.timestamp, timeZone)}</time></div>
            {reading.retrievedAt && <div>Retrieved <time dateTime={reading.retrievedAt}>{fmtTimeTz(reading.retrievedAt, timeZone)}</time> · {STANDARD_LABEL[reading.standard]}</div>}
          </div>
        </>
      ) : (
        <div>{note ?? 'No current reading.'}</div>
      )}
    </div>
  );
}

export function stationPoints(snapshot: EnvironmentSnapshot): MapPoint[] {
  return snapshot.stations.map((s: StationSummary) => ({
    id: s.id, latitude: s.latitude, longitude: s.longitude, title: s.name, reading: s.reading, kind: 'station',
    popup: <ReadingPopup title={s.name} reading={s.reading} timeZone={snapshot.location.timezone} note={s.source === 'openaq' ? 'Select this station in the list to load its readings.' : 'No current, valid reading from this station.'} />,
  }));
}

/** The selected location, shown with whatever reading the app is using. */
export function herePoint(snapshot: EnvironmentSnapshot): MapPoint {
  const { latitude, longitude, name } = snapshot.location;
  return {
    id: 'here', latitude, longitude, title: name, reading: snapshot.reading, kind: 'place',
    popup: <ReadingPopup title={`${name} (selected place)`} reading={snapshot.reading} timeZone={snapshot.location.timezone} />,
  };
}
