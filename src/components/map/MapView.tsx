import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { AqiReading } from '../../types';
import { useOnlineStatus } from '../../utils/pwa';
import { cn } from '@/utils/cn';

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  reading: AqiReading | null;
  kind: 'station' | 'place' | 'park' | 'you';
  popup: ReactNode;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function icon(p: MapPoint) {
  const c = p.reading?.category;
  const text = p.kind === 'park' ? '🌳' : p.reading?.aqi != null ? String(p.reading.aqi) : '?';
  const bg = p.kind === 'park' ? '#ddf4e8' : (c?.color ?? '#ffffff');
  // Number plus category initial: the marker does not depend on colour alone.
  const tag = c ? c.label.split(' ').map((w) => w[0]).join('').toUpperCase() : '';
  const shape = p.kind === 'place' ? '8px' : '999px';
  return L.divIcon({
    className: '',
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    html: `<span title="${esc(p.title)}${c ? `: ${esc(c.label)}` : ''}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:42px;height:42px;border-radius:${shape};background:${bg};color:${c?.textOn ?? '#10231d'};border:3px ${p.kind === 'park' ? 'solid #16845b' : 'solid #fff'};box-shadow:0 1px 6px rgba(0,0,0,.35);font:700 13px/1 Inter,sans-serif">${text}${tag ? `<small style="font-size:8px;margin-top:1px">${tag}</small>` : ''}</span>`,
  });
}

function Recenter({ lat, lon, zoom }: { lat: number; lon: number; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    const cur = map.getCenter();
    const curZ = map.getZoom();
    if (
      Math.abs(cur.lat - lat) > 0.0001 ||
      Math.abs(cur.lng - lon) > 0.0001 ||
      (zoom != null && curZ !== zoom)
    ) {
      map.setView([lat, lon], zoom ?? curZ);
    }
  }, [map, lat, lon, zoom]);
  return null;
}

function CenterWatcher({
  onMoveState,
  onCenterChange,
}: {
  onMoveState: (moving: boolean) => void;
  onCenterChange?: (lat: number, lon: number) => void;
}) {
  const map = useMapEvents({
    movestart: () => onMoveState(true),
    moveend: () => {
      onMoveState(false);
      const c = map.getCenter();
      onCenterChange?.(c.lat, c.lng);
    },
  });
  return null;
}

export default function MapView({
  center,
  points,
  circlePoints = [],
  zoom = 11,
  className,
  onSelect,
  centerPin = false,
  onCenterChange,
}: {
  center: [number, number];
  points: MapPoint[];
  circlePoints?: MapPoint[];
  zoom?: number;
  className?: string;
  onSelect?: (p: MapPoint) => void;
  centerPin?: boolean;
  onCenterChange?: (lat: number, lon: number) => void;
}) {
  const [moving, setMoving] = useState(false);
  const [tileError, setTileError] = useState(false);
  const online = useOnlineStatus();

  useEffect(() => {
    if (online) setTileError(false);
  }, [online]);

  return (
    <div
      className={cn('relative overflow-hidden rounded-2xl border border-line', className)}
      role="region"
      aria-label="Air quality map. Move the map to check AQI at the center pin."
    >
      {(!online || tileError) && (
        <div
          role="status"
          className="absolute inset-x-3 top-3 z-[600] flex items-center gap-2 rounded-xl border border-warning bg-warning-soft/95 px-3 py-2 text-xs font-medium text-ink shadow"
        >
          <WifiOff className="size-4 shrink-0" aria-hidden />
          <span>Map tiles unavailable offline — OpenStreetMap tiles are not cached.</span>
        </div>
      )}
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={centerPin}
        preferCanvas
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          eventHandlers={{ tileerror: () => setTileError(true) }}
        />
        <Recenter lat={center[0]} lon={center[1]} zoom={zoom} />
        {(centerPin || onCenterChange) && (
          <CenterWatcher onMoveState={setMoving} onCenterChange={onCenterChange} />
        )}
        {circlePoints.map((p) => {
          const color = p.reading?.category?.color ?? '#94a3b8';
          return (
            <CircleMarker
              key={`c:${p.id}:${p.reading?.aqi}`}
              center={[p.latitude, p.longitude]}
              radius={8}
              pathOptions={{
                fillColor: color,
                color: '#ffffff',
                weight: 1.5,
                opacity: 1,
                fillOpacity: 0.9,
              }}
              eventHandlers={onSelect ? { click: () => onSelect(p) } : undefined}
            >
              <Popup>{p.popup}</Popup>
            </CircleMarker>
          );
        })}
        {points.map((p) => (
          <Marker
            key={`${p.id}:${p.reading?.aqi}`}
            position={[p.latitude, p.longitude]}
            icon={icon(p)}
            title={p.title}
            alt={`${p.title}${p.reading?.category ? `, ${p.reading.category.label}` : ''}`}
            eventHandlers={onSelect ? { click: () => onSelect(p) } : undefined}
          >
            <Popup>{p.popup}</Popup>
          </Marker>
        ))}
      </MapContainer>

      {centerPin && (
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-1/2"
          aria-hidden="true"
        >
          {/* Exact center dot */}
          <span className="block size-2.5 rounded-full border-2 border-white bg-primary-dark shadow" />
          {/* Pin lifted above the center dot */}
          <div
            className={cn(
              'absolute bottom-1 left-1/2 -translate-x-1/2 transition-transform duration-150',
              moving && '-translate-y-2 scale-110',
            )}
          >
            <MapPin className="size-9 fill-primary text-white drop-shadow-md" strokeWidth={2} />
          </div>
        </div>
      )}
    </div>
  );
}
