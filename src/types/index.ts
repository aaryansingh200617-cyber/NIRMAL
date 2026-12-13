/** Shared domain types for readings, sources, user data and the AI schema. */
export type PollutantId = 'pm25' | 'pm10' | 'no2' | 'so2' | 'co' | 'o3' | 'nh3';
export type AqiStandard = 'cpcb' | 'us' | 'eu';
export type SourceKind = 'cpcb' | 'openaq' | 'model' | 'forecast' | 'sample';
/** `sub-index` marks values the provider already converted to index points. */
export type Unit = 'µg/m³' | 'mg/m³' | 'sub-index';

export interface GeoLocation {
  name: string;
  region?: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  via: 'search' | 'device' | 'preset';
}

export interface PollutantValue {
  id: PollutantId;
  /** The value the AQI is based on. */
  value: number;
  unit: Unit;
  averaging: string;
  /** Latest single-hour value, when it differs from the averaged one. */
  latest?: number;
  subIndex: number | null;
  quality: 'ok' | 'suspect';
  issues: string[];
}

/** 0 = best category ... 5 = worst, comparable across standards. */
export type SeverityLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface AqiCategory {
  level: SeverityLevel;
  label: string;
  min: number;
  max: number;
  color: string;
  textOn: string;
  meaning: string;
}

export interface AqiReading {
  sourceKind: SourceKind;
  sourceLabel: string;
  sourceDetail: string;
  stationId?: string;
  stationName?: string;
  distanceKm?: number;
  /** ISO 8601 observation (or model valid) time ("measured at"). */
  timestamp: string;
  /** ISO 8601 time the app retrieved this snapshot ("retrieved at"). */
  retrievedAt?: string;
  /** True when loaded from the browser's saved-snapshot fallback. */
  fromSavedFallback?: boolean;
  standard: AqiStandard;
  aqi: number | null;
  category: AqiCategory | null;
  dominant: PollutantId | null;
  pollutants: PollutantValue[];
  missing: PollutantId[];
  notes: string[];
  illustrative: boolean;
}

export type SourceStatus = 'used' | 'not-configured' | 'unavailable' | 'stale' | 'insufficient' | 'unsupported' | 'not-applicable';

export interface SourceAttempt {
  source: SourceKind;
  status: SourceStatus;
  message: string;
}

export interface Weather {
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  weatherCode: number | null;
  timestamp: string;
  sourceLabel: string;
  illustrative: boolean;
}

export interface WeatherHour {
  time: string;
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  rainChance: number | null;
}

export interface SeriesPoint {
  time: string;
  kind: 'model' | 'forecast' | 'openaq' | 'sample';
  /** Single-hour concentrations in µg/m³ (CO in mg/m³). */
  pm25: number | null;
  pm10: number | null;
  o3: number | null;
  /** AQI under the active standard; null when not computable. */
  aqi: number | null;
}

export interface StationSummary {
  id: string;
  name: string;
  source: 'cpcb' | 'openaq';
  latitude: number;
  longitude: number;
  distanceKm: number;
  reading: AqiReading | null;
}

export interface EnvironmentSnapshot {
  location: GeoLocation;
  standard: AqiStandard;
  reading: AqiReading | null;
  attempts: SourceAttempt[];
  weather: Weather | null;
  weatherHours: WeatherHour[];
  /** Hourly model/forecast series (always labelled as such). */
  series: SeriesPoint[];
  /** Hourly measurements from the active station, when the provider has them. */
  stationSeries: SeriesPoint[];
  stations: StationSummary[];
  errors: string[];
  fetchedAt: string;
  illustrative: boolean;
}

/* ------------------------------------------------------------------ user -- */
export type Audience = 'adult' | 'parent' | 'child' | 'senior' | 'student' | 'professional' | 'outdoor-worker';
export type Activity = 'general' | 'jogging' | 'commuting' | 'outdoor-work' | 'outdoor-play' | 'walking';
export type Sensitivity = 'asthma-lung' | 'heart' | 'pregnancy' | 'allergy';
export type Language = 'en' | 'hi';

export interface Preferences {
  displayName: string;
  audience: Audience;
  activity: Activity;
  sensitivities: Sensitivity[];
  language: Language;
  /** null = automatic (CPCB in India, US AQI elsewhere). */
  standard: AqiStandard | null;
  largeText: boolean;
  /** null/undefined = follow OS prefers-reduced-motion; true = always reduce; false = allow motion. */
  reduceMotion?: boolean | null;
  alertsEnabled: boolean;
  alertThreshold: number;
  location: GeoLocation | null;
  comparePlaces: GeoLocation[];
  onboarded: boolean;
}

export interface FamilyMember {
  id: string;
  name: string;
  type: 'parent' | 'child' | 'senior' | 'adult';
  activity: Activity;
  sensitivities: Sensitivity[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode?: 'gemini' | 'guide';
  followUps?: string[];
  /** e.g. "Pune · Model estimate · 27 Nov, 07:00" */
  context?: string;
}

export interface AlertItem {
  id: string;
  createdAt: string;
  title: string;
  body: string;
  read: boolean;
}

export type TravelMode = 'walk' | 'cycle' | 'metro' | 'bus' | 'carpool' | 'auto' | 'two-wheeler' | 'car';

export interface ActivityLog {
  id: string;
  date: string;
  mode: TravelMode;
  baseline: TravelMode;
  distanceKm: number;
  occupancy: number;
  illustrative?: boolean;
}

export interface IndoorAnswers {
  cooking: 'electric' | 'gas' | 'kerosene' | 'solid';
  kitchenExhaust: 'chimney' | 'fan' | 'none';
  road: 'near' | 'medium' | 'far';
  purifier: 'hepa-daily' | 'hepa-sometimes' | 'other' | 'none';
  dust: 'low' | 'medium' | 'high';
  ventilation: 'daily-multiple' | 'daily-once' | 'rarely';
  smoke: boolean;
  incense: boolean;
  damp: boolean;
}

export interface Trip {
  id: string;
  label: string;
  time: string;
  distanceKm: number;
  usualMode: TravelMode;
  flexible: boolean;
}
