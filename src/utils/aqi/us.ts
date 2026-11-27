/** US EPA AQI for particulate matter only (2024 PM2.5 breakpoints, 24-hour). */
type Row = readonly [number, number, number, number];
const PM25: Row[] = [
  [0, 9.0, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200], [125.5, 225.4, 201, 300], [225.5, 325.4, 301, 500],
];
const PM10: Row[] = [
  [0, 54, 0, 50], [55, 154, 51, 100], [155, 254, 101, 150],
  [255, 354, 151, 200], [355, 424, 201, 300], [425, 604, 301, 500],
];

export function usPmSubIndex(pollutant: 'pm25' | 'pm10', concentration: number): number | null {
  if (!Number.isFinite(concentration) || concentration < 0) return null;
  // EPA truncates (does not round) before applying breakpoints.
  const f = pollutant === 'pm25' ? 10 : 1;
  const c = Math.floor(concentration * f + 1e-9) / f;
  const row = (pollutant === 'pm25' ? PM25 : PM10).find((r) => c <= r[1]);
  if (!row) return 500;
  const [bLo, bHi, iLo, iHi] = row;
  return Math.round(((iHi - iLo) / (bHi - bLo)) * (c - bLo) + iLo);
}
