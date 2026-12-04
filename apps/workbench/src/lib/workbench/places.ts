import { fold, type MapPlace } from './map-search';

export type RankedPlace = {
  place: MapPlace;
  total: number;
  counted: number;
  rank: number;
};

export type PlaceYearRow = {
  year: number;
  total: number;
  counted: number;
};

/** Drop any malformed or nameless boundary entries (e.g. unnamed Natural Earth slivers). */
export function sanitizePlaces(raw: readonly MapPlace[]): MapPlace[] {
  return raw.filter((item) => typeof item.name === 'string' && item.name.trim().length > 0);
}

/** Return [total, counted] detections for `year`, defaulting to [0, 0] when absent. */
export function placeCounts(place: MapPlace, year: number): [number, number] {
  return place.s[String(year)] ?? [0, 0];
}

/** Sorted per-year detection counts across all measured years on the place. */
export function placeYearSeries(place: MapPlace): PlaceYearRow[] {
  return Object.keys(place.s)
    .map(Number)
    .filter((year) => Number.isFinite(year))
    .sort((a, b) => a - b)
    .map((year) => {
      const [total, counted] = place.s[String(year)] ?? [0, 0];
      return { year, total, counted };
    });
}

/** Count how many measured years had at least one counted detection. */
export function yearsWithDetections(place: MapPlace): { active: number; total: number } {
  const rows = placeYearSeries(place);
  return {
    active: rows.filter((row) => row.counted > 0).length,
    total: rows.length,
  };
}

/** Rank states (optionally scoped to one country) by counted detections in `year`. */
export function rankStates(
  places: readonly MapPlace[],
  year: number,
  countryName?: string,
): RankedPlace[] {
  const states = places.filter(
    (item) => item.kind === 'state' && (!countryName || item.parent === countryName),
  );
  const sorted = [...states].sort((a, b) => {
    const diff = placeCounts(b, year)[1] - placeCounts(a, year)[1];
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });
  return sorted.map((place, index) => {
    const [total, counted] = placeCounts(place, year);
    return { place, total, counted, rank: index + 1 };
  });
}

/** Accent-insensitive search over countries and states. */
export function searchPlacesList(
  places: readonly MapPlace[],
  query: string,
  year: number,
  limit = 10,
): MapPlace[] {
  const needle = fold(query.trim());
  if (!needle) {
    return rankStates(places, year)
      .slice(0, limit)
      .map((row) => row.place);
  }
  return places
    .filter((item) => fold(item.name).includes(needle) || fold(item.parent).includes(needle))
    .sort((a, b) => {
      const starts =
        Number(fold(b.name).startsWith(needle)) - Number(fold(a.name).startsWith(needle));
      if (starts !== 0) return starts;
      const kindOrder = Number(b.kind === 'country') - Number(a.kind === 'country');
      if (kindOrder !== 0) return kindOrder;
      return placeCounts(b, year)[1] - placeCounts(a, year)[1];
    })
    .slice(0, limit);
}

/** Map a non-negative count to a 5-step intensity bucket (0 = zero, 1..4 = sqrt-scaled). */
export function shadeLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  const ratio = Math.sqrt(Math.min(value / max, 1));
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}
