import { describe, expect, test } from 'bun:test';
import { bandOf, windowOfDate } from './forecast-grid';
import { CELL_HIDDEN } from './tile-sources';

describe('windowOfDate', () => {
  test('matches the 5-day windows of the model table', () => {
    expect(windowOfDate(new Date(Date.UTC(2025, 0, 1)))).toBe(0);
    expect(windowOfDate(new Date(Date.UTC(2025, 0, 5)))).toBe(0);
    expect(windowOfDate(new Date(Date.UTC(2025, 0, 6)))).toBe(1);
    expect(windowOfDate(new Date(Date.UTC(2025, 11, 31)))).toBe(72);
    expect(windowOfDate(new Date(Date.UTC(2024, 11, 31)))).toBe(72); // day 366 joins the last window
  });
});

describe('bandOf', () => {
  test('hides under 1% and steps up at the band edges', () => {
    expect(bandOf(0.5)).toBe(CELL_HIDDEN);
    expect(bandOf(1)).toBe(0);
    expect(bandOf(4.9)).toBe(0);
    expect(bandOf(5)).toBe(1);
    expect(bandOf(35)).toBe(4);
    expect(bandOf(99)).toBe(5);
  });
});
