import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../src/utils/aqi/categories';
import { contrastRatio } from '../src/utils/contrast';

const THEME_TEXT_PAIRS: [string, string, string, number][] = [
  ['ink on bg', '#263b34', '#f5f7f5', 4.5],
  ['ink on surface', '#263b34', '#ffffff', 4.5],
  ['ink on mint', '#263b34', '#ddf4e8', 4.5],
  ['ink on sky', '#263b34', '#eaf3fa', 4.5],
  ['ink on warning-soft', '#263b34', '#fdf3dc', 4.5],
  ['muted on bg', '#51655d', '#f5f7f5', 4.5],
  ['muted on surface', '#51655d', '#ffffff', 4.5],
  ['primary-dark on mint', '#0f6444', '#ddf4e8', 4.5],
  ['primary-dark on surface', '#0f6444', '#ffffff', 4.5],
  ['white on primary', '#ffffff', '#16845b', 4.5],
  ['white on primary-dark', '#ffffff', '#0f6444', 4.5],
  ['danger-ink on danger-soft', '#8f2626', '#fceaea', 4.5],
  ['danger-ink on surface', '#8f2626', '#ffffff', 4.5],
];

const UI_COMPONENT_PAIRS: [string, string, string, number][] = [
  ['primary focus ring on surface', '#16845b', '#ffffff', 3.0],
  ['primary on bg', '#16845b', '#f5f7f5', 3.0],
];

describe('WCAG AA contrast ratios', () => {
  it.each(THEME_TEXT_PAIRS)('%s (%s on %s) >= %s:1', (_name, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it.each(UI_COMPONENT_PAIRS)('%s (%s on %s) >= %s:1', (_name, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });

  it('checks every AQI category badge against WCAG AA (4.5:1)', () => {
    for (const [std, list] of Object.entries(CATEGORIES)) {
      for (const c of list) {
        const ratio = contrastRatio(c.textOn, c.color);
        expect(ratio, `${std} "${c.label}" (${c.textOn} on ${c.color})`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
