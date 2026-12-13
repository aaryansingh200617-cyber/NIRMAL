import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Gauge } from '../src/components/dashboard/AqiCard';
import type { AqiReading } from '../src/types';
import { categoryFor } from '../src/utils/aqi/categories';
import { isMotionReduced } from '../src/utils/motion';

describe('isMotionReduced()', () => {
  it('follows OS preference when unset (null or undefined, e.g. old saved data)', () => {
    expect(isMotionReduced(undefined, false)).toBe(false);
    expect(isMotionReduced(undefined, true)).toBe(true);
    expect(isMotionReduced(null, false)).toBe(false);
    expect(isMotionReduced(null, true)).toBe(true);
  });

  it('honours explicit user preference over OS setting', () => {
    expect(isMotionReduced(true, false)).toBe(true);
    expect(isMotionReduced(false, true)).toBe(false);
  });
});

describe('Gauge first-frame rendering', () => {
  it('always renders the true AQI value on the very first render (never counts up)', () => {
    const reading: AqiReading = {
      sourceKind: 'cpcb',
      sourceLabel: 'CPCB station',
      sourceDetail: 'CPCB',
      timestamp: '2026-11-27T14:00:00.000Z',
      standard: 'cpcb',
      aqi: 247,
      category: categoryFor(247, 'cpcb'),
      dominant: 'pm25',
      pollutants: [],
      missing: [],
      notes: [],
      illustrative: false,
    };
    const html = renderToStaticMarkup(createElement(Gauge, { reading }));
    expect(html).toContain('>247</text>');
  });
});
