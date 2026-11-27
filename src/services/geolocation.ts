import type { GeoLocation } from '../types';
import { CITIES } from '../data/cities';
import { distanceKm, isInIndia } from '../utils/geo';
import { fetchJson } from './http';

interface GeoResponse {
  results?: { name: string; latitude: number; longitude: number; country_code?: string; country?: string; admin1?: string; timezone?: string }[];
}

/** City / locality search (Open-Meteo Geocoding). */
export async function searchLocations(query: string, language = 'en'): Promise<GeoLocation[]> {
  const name = query.trim();
  if (name.length < 2) return [];
  const q = new URLSearchParams({ name, count: '8', language, format: 'json' });
  const r = await fetchJson<GeoResponse>(`https://geocoding-api.open-meteo.com/v1/search?${q}`, { ttlMs: 60 * 60_000, retries: 1 });
  return (r.results ?? [])
    .map<GeoLocation>((x) => ({
      name: x.name,
      region: [x.admin1, x.country].filter(Boolean).join(', '),
      countryCode: x.country_code,
      latitude: x.latitude,
      longitude: x.longitude,
      timezone: x.timezone,
      via: 'search',
    }))
    .sort((a, b) => Number(b.countryCode === 'IN') - Number(a.countryCode === 'IN'));
}

/** Names device coordinates using the bundled city list (no third-party reverse geocoder). */
export function describeCoordinates(latitude: number, longitude: number): GeoLocation {
  const nearest = CITIES.map((c) => ({ c, d: distanceKm(latitude, longitude, c.latitude, c.longitude) })).sort((a, b) => a.d - b.d)[0];
  const near = nearest && nearest.d <= 30 ? nearest.c : null;
  const inIndia = isInIndia({ latitude, longitude });
  return {
    name: near ? `Near ${near.name}` : 'Your location',
    region: near?.region ?? `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
    countryCode: inIndia ? 'IN' : undefined,
    timezone: inIndia ? 'Asia/Kolkata' : Intl.DateTimeFormat().resolvedOptions().timeZone,
    latitude,
    longitude,
    via: 'device',
  };
}

/** Asks the browser for the position. Call only after explaining why. */
export function detectLocation(): Promise<GeoLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser cannot detect location. Search for your city instead.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      // Rounded to about 1 km: precise enough for air data, less revealing.
      (p) => resolve(describeCoordinates(Math.round(p.coords.latitude * 100) / 100, Math.round(p.coords.longitude * 100) / 100)),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? 'Location permission was declined. You can search for your city instead.'
              : 'Your location could not be determined. Search for your city instead.',
          ),
        ),
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  });
}

export interface Park { id: number; name: string; latitude: number; longitude: number; distanceKm: number }

/** Nearby parks from OpenStreetMap via the public Overpass API (on demand only). */
export async function findParks(lat: number, lon: number): Promise<Park[]> {
  const ql = `[out:json][timeout:10];(way["leisure"="park"]["name"](around:3000,${lat},${lon});relation["leisure"="park"]["name"](around:3000,${lat},${lon}););out center 30;`;
  const r = await fetchJson<{ elements?: { id: number; center?: { lat: number; lon: number }; tags?: { name?: string } }[] }>(
    `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(ql)}`,
    { ttlMs: 24 * 60 * 60_000, retries: 0, timeoutMs: 15_000 },
  );
  return (r.elements ?? [])
    .filter((e) => e.center && e.tags?.name)
    .map((e) => ({
      id: e.id, name: e.tags!.name!, latitude: e.center!.lat, longitude: e.center!.lon,
      distanceKm: Math.round(distanceKm(lat, lon, e.center!.lat, e.center!.lon) * 10) / 10,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 12);
}
