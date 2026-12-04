import { describe, expect, it } from 'bun:test';
import type { MapPlace } from './map-search';
import {
  placeCounts,
  placeYearSeries,
  rankStates,
  sanitizePlaces,
  searchPlacesList,
  shadeLevel,
  yearsWithDetections,
} from './places';

const SAMPLE: MapPlace[] = [
  {
    id: 'country-356',
    name: 'India',
    kind: 'country',
    parent: '',
    cid: '356',
    d: '',
    b: [0, 0, 10, 10],
    s: { '2021': [200, 150], '2022': [120, 80], '2023': [100, 90] },
  },
  {
    id: 'state-PB',
    name: 'Punjab',
    kind: 'state',
    parent: 'India',
    cid: '',
    d: 'M0,0L1,0L1,1Z',
    b: [0, 0, 1, 1],
    s: { '2021': [150, 120], '2022': [0, 0], '2023': [80, 70] },
  },
  {
    id: 'state-MP',
    name: 'Madhya Pradesh',
    kind: 'state',
    parent: 'India',
    cid: '',
    d: 'M1,1L2,1L2,2Z',
    b: [1, 1, 2, 2],
    s: { '2021': [50, 30], '2022': [120, 80], '2023': [20, 20] },
  },
  {
    id: 'state-null',
    name: null as unknown as string,
    kind: 'state',
    parent: 'Colombia',
    cid: '',
    d: 'M0,0Z',
    b: [0, 0, 0, 0],
    s: {},
  },
];

describe('places helpers', () => {
  it('filters out nameless boundary fragments without crashing', () => {
    const clean = sanitizePlaces(SAMPLE);
    expect(clean).toHaveLength(3);
    expect(clean.every((p) => p.name.length > 0)).toBe(true);
  });

  it('counts zero-detection measured years accurately', () => {
    const clean = sanitizePlaces(SAMPLE);
    const pb = clean[1]!;
    expect(placeCounts(pb, 2022)).toEqual([0, 0]);
    expect(yearsWithDetections(pb)).toEqual({ active: 2, total: 3 });
    expect(placeYearSeries(pb).map((r) => r.year)).toEqual([2021, 2022, 2023]);
  });

  it('ranks states by counted detections in the selected year', () => {
    const clean = sanitizePlaces(SAMPLE);
    const ranked2023 = rankStates(clean, 2023, 'India');
    expect(ranked2023.map((r) => [r.place.name, r.rank])).toEqual([
      ['Punjab', 1],
      ['Madhya Pradesh', 2],
    ]);
  });

  it('searches by name or parent and scores 5 shade levels', () => {
    const clean = sanitizePlaces(SAMPLE);
    expect(searchPlacesList(clean, 'punj', 2023)[0]?.name).toBe('Punjab');
    expect(shadeLevel(0, 100)).toBe(0);
    expect(shadeLevel(100, 100)).toBe(4);
  });
});
