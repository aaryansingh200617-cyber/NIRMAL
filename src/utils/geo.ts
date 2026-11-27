export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Coarse outline of India, used only to choose a default standard and source
 * when no country code is known (device location). Not a legal boundary.
 */
const INDIA: [number, number][] = [
  [68.1, 23.6], [70.1, 20.8], [72.6, 20.6], [72.7, 18.9], [73.4, 15.9], [74.8, 12.8], [76.3, 9.3], [77.5, 7.9],
  [78.3, 8.9], [79.4, 9.2], [79.9, 10.3], [80.4, 13.2], [80.1, 15.7], [82.3, 16.6], [85.1, 19.4], [87.0, 20.7],
  [88.2, 21.5], [89.0, 21.7], [88.8, 24.3], [88.1, 24.8], [88.4, 26.4], [89.8, 25.9], [89.9, 25.3], [92.0, 25.1],
  [91.2, 23.6], [91.6, 22.9], [92.3, 23.7], [92.7, 22.0], [93.4, 22.3], [94.2, 23.9], [95.2, 26.1], [97.4, 27.9],
  [96.2, 29.4], [94.0, 29.2], [91.7, 27.8], [89.0, 26.9], [88.8, 28.1], [88.1, 27.9], [88.1, 26.6], [85.0, 26.8],
  [80.1, 28.8], [81.0, 30.2], [78.9, 31.3], [79.5, 32.6], [78.4, 32.6], [80.3, 35.5], [77.8, 35.5], [74.9, 34.8],
  [73.8, 34.4], [74.0, 33.2], [75.4, 32.3], [74.5, 31.1], [73.4, 29.9], [70.4, 28.0], [69.5, 26.9], [71.0, 24.4],
];

export function isInIndia(loc: { latitude: number; longitude: number; countryCode?: string }): boolean {
  if (loc.countryCode) return loc.countryCode.toUpperCase() === 'IN';
  const { longitude: x, latitude: y } = loc;
  // Island territories.
  if (x > 92 && x < 94.4 && y > 6.5 && y < 13.8) return true;
  if (x > 71.5 && x < 74 && y > 8 && y < 12.5) return true;
  let inside = false;
  for (let i = 0, j = INDIA.length - 1; i < INDIA.length; j = i++) {
    const [xi, yi] = INDIA[i]!;
    const [xj, yj] = INDIA[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
