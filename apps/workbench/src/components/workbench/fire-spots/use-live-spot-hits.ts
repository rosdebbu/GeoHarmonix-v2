'use client';

import { useEffect, useMemo, useState } from 'react';
import type { RegionId } from '@/lib/calendar/types';
import type { Feed } from '@/lib/nasa-feed';
import { summarizeLiveProximity, type FireSpot } from '@/lib/workbench/fire-spots';
import type { PlottedLiveHit } from './fire-spots-map';

/** Live NASA detections near the chosen spot (last 72 h, within 5 km), refreshed each minute. */
export function useLiveSpotHits(region: RegionId, spot: FireSpot | null, showLive: boolean) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    void fetch(`/api/nasa-feed?region=${region}`)
      .then((res) => (res.ok ? (res.json() as Promise<Feed>) : null))
      .then((json) => {
        if (live && json) {
          setFeed(json);
          setNowMs(Date.now());
        }
      })
      .catch(() => undefined);
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [region]);

  const liveProximity = useMemo(
    () => summarizeLiveProximity(feed, spot?.lat ?? 30.0, spot?.lon ?? 75.5, 5, 72, nowMs),
    [feed, spot, nowMs],
  );

  const livePoints = useMemo<PlottedLiveHit[]>(() => {
    if (!showLive || !liveProximity.recentInWindow.length) return [];
    return liveProximity.recentInWindow.slice(0, 600).map((hit) => ({
      sensorId: hit.sensorId,
      lat: hit.lat,
      lon: hit.lon,
      at: hit.at,
      frp: hit.frp,
    }));
  }, [showLive, liveProximity.recentInWindow]);

  const liveAgeMin = liveProximity.pulledAt
    ? Math.max(0, Math.round((nowMs - Date.parse(liveProximity.pulledAt)) / 60_000))
    : null;

  return { liveProximity, livePoints, liveAgeMin };
}
