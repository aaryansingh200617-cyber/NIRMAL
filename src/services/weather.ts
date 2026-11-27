import type { Weather, WeatherHour } from '../types';
import { fetchJson } from './http';

interface Response {
  current?: { time: number; temperature_2m?: number; relative_humidity_2m?: number; wind_speed_10m?: number; wind_direction_10m?: number; weather_code?: number };
  hourly?: { time: number[]; temperature_2m?: (number | null)[]; relative_humidity_2m?: (number | null)[]; wind_speed_10m?: (number | null)[]; precipitation_probability?: (number | null)[] };
}

export const iso = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString();

export async function getWeather(lat: number, lon: number, force = false): Promise<{ current: Weather | null; hours: WeatherHour[] }> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code',
    hourly: 'temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation_probability',
    forecast_days: '3',
    timeformat: 'unixtime',
    timezone: 'auto',
  });
  const r = await fetchJson<Response>(`https://api.open-meteo.com/v1/forecast?${q}`, { force });
  const c = r.current;
  const h = r.hourly;
  return {
    current: c
      ? {
          temperature: c.temperature_2m ?? null,
          humidity: c.relative_humidity_2m ?? null,
          windSpeed: c.wind_speed_10m ?? null,
          windDirection: c.wind_direction_10m ?? null,
          weatherCode: c.weather_code ?? null,
          timestamp: iso(c.time),
          sourceLabel: 'Open-Meteo weather model',
          illustrative: false,
        }
      : null,
    hours: h
      ? h.time.map((t, i) => ({
          time: iso(t),
          temperature: h.temperature_2m?.[i] ?? null,
          humidity: h.relative_humidity_2m?.[i] ?? null,
          windSpeed: h.wind_speed_10m?.[i] ?? null,
          rainChance: h.precipitation_probability?.[i] ?? null,
        }))
      : [],
  };
}
