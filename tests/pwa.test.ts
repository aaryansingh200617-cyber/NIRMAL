import { describe, expect, it } from 'vitest';
import {
  classifyRequest,
  initialUpdateState,
  reduceUpdatePrompt,
  shouldShowUpdatePrompt,
} from '../src/utils/pwa';

describe('PWA request routing', () => {
  const origin = 'https://nirmal.vercel.app';

  it('always uses network-only for all API hosts and /api routes', () => {
    const apiUrls = [
      'https://xyz.supabase.co/rest/v1/preferences',
      'https://xyz.supabase.co/functions/v1/env-data',
      'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=28.6',
      'https://api.open-meteo.com/v1/forecast',
      'https://geocoding-api.open-meteo.com/v1/search?name=Delhi',
      'https://api.openaq.org/v3/locations',
      'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69',
      'https://overpass-api.de/api/interpreter',
      'https://tile.openstreetmap.org/10/732/424.png',
      'https://api.allorigins.win/raw?url=test',
      'https://corsproxy.io/?url=test',
      'https://generativelanguage.googleapis.com/v1beta/models',
      `${origin}/api/cpcb?limit=100`,
      `${origin}/api/openaq/locations`,
    ];

    for (const url of apiUrls) {
      expect(classifyRequest(url, 'cors', 'GET', origin)).toBe('network-only');
    }
  });

  it('routes navigation requests to navigate and same-origin static assets to cache-first', () => {
    expect(classifyRequest(`${origin}/app/air`, 'navigate', 'GET', origin)).toBe('navigate');
    expect(classifyRequest(`${origin}/assets/index-123.js`, 'cors', 'GET', origin)).toBe('cache-first');
    expect(classifyRequest(`${origin}/icon-192.png`, 'no-cors', 'GET', origin)).toBe('cache-first');
    expect(classifyRequest(`${origin}/clean-air.mp4`, 'cors', 'GET', origin)).toBe('network-only');
    expect(classifyRequest(`${origin}/app`, 'cors', 'POST', origin)).toBe('network-only');
  });
});

describe('PWA update prompt state', () => {
  it('shows prompt on update found, hides on dismiss, resets on applied', () => {
    let s = initialUpdateState();
    expect(shouldShowUpdatePrompt(s)).toBe(false);

    s = reduceUpdatePrompt(s, { type: 'UPDATE_FOUND' });
    expect(shouldShowUpdatePrompt(s)).toBe(true);

    s = reduceUpdatePrompt(s, { type: 'DISMISS' });
    expect(shouldShowUpdatePrompt(s)).toBe(false);

    s = reduceUpdatePrompt(s, { type: 'UPDATE_FOUND' });
    expect(shouldShowUpdatePrompt(s)).toBe(true);

    s = reduceUpdatePrompt(s, { type: 'APPLIED' });
    expect(shouldShowUpdatePrompt(s)).toBe(false);
  });
});
