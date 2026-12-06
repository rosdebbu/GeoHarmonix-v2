'use client';

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import type { RegionId } from '@/lib/calendar/types';
import { loadPlaces, type MapPlace } from '@/lib/workbench/map-search';

/**
 * The countries of the open region, and which one is active: the user's click first,
 * then the country of the place picked elsewhere in the workbench, then the first one.
 */
export function useRegionCountries(region: RegionId, selectedPlace: MapPlace | null) {
  const [loaded, setLoaded] = useState<{ region: RegionId; places: MapPlace[] } | null>(null);
  const [picked, setPicked] = useState<{ region: RegionId; name: string } | null>(null);

  useEffect(() => {
    let live = true;
    void loadPlaces(region).then((places) => {
      if (live) setLoaded({ region, places });
    });
    return () => {
      live = false;
    };
  }, [region]);

  const countryNames = useMemo(
    () =>
      loaded?.region === region
        ? loaded.places.filter((p) => p.kind === 'country').map((p) => p.name)
        : [],
    [loaded, region],
  );
  const placeCountry =
    selectedPlace?.kind === 'country' ? selectedPlace.name : (selectedPlace?.parent ?? '');
  const clicked = picked?.region === region ? picked.name : '';
  const activeCountry =
    [clicked, placeCountry].find((n) => n && countryNames.includes(n)) ?? countryNames[0] ?? '';

  const pickCountry = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const name = event.currentTarget.dataset.name;
      if (name) setPicked({ region, name });
    },
    [region],
  );

  return { countryNames, activeCountry, pickCountry };
}
