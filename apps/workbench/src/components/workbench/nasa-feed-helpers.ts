'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { RegionId } from '@/lib/calendar/types';
import type { Detection, Feed as BaseFeed, FeedSensor } from '@/lib/nasa-feed';

export type { Detection };
export type Feed = BaseFeed & { cutAt?: number };
export type Sensor = FeedSensor;
export type SensorHealth = 'live' | 'delayed' | 'silent';

export const REFRESH_MS = 10 * 60_000;
export const REPLAY_MS = 10_000;
export const HELD_MS = 72 * 3_600_000;
export const WINDOWS = [6, 24, 72] as const;
export const SPEEDS = [1, 60, 300] as const;
export const ASIA_REGIONS: RegionId[] = ['india', 'mekong', 'maritime'];
export const ASIA_BBOX: [number, number, number, number] = [68, -11.5, 141.5, 37.5];
export const ASIA_CENTRE: [number, number] = [104, 14];

const KEEP = 3000;
const LIVE_AGE_MS = 4 * 3_600_000;
const DELAYED_AGE_MS = 24 * 3_600_000;

export const TINT: Record<string, string> = {
  noaa21: 'var(--cyan)',
  noaa20: 'var(--raw)',
  snpp: 'var(--purple)',
  modis: 'var(--amber)',
};

export const TINT_STYLE: Record<string, CSSProperties> = {
  noaa21: { backgroundColor: 'var(--cyan)' },
  noaa20: { backgroundColor: 'var(--raw)' },
  snpp: { backgroundColor: 'var(--purple)' },
  modis: { backgroundColor: 'var(--amber)' },
};

export const DOT_STYLE: Record<SensorHealth, CSSProperties> = {
  live: { backgroundColor: 'var(--ok)' },
  delayed: { backgroundColor: 'var(--warn)' },
  silent: { backgroundColor: 'var(--bad)' },
};

export const PASS_OK_STYLE: CSSProperties = { backgroundColor: 'var(--ok)' };

export function sensorState(sensor: Sensor, now: number): SensorHealth {
  if (sensor.error || !sensor.latest) return 'silent';
  const age = now - Date.parse(sensor.latest);
  if (age <= LIVE_AGE_MS) return 'live';
  if (age <= DELAYED_AGE_MS) return 'delayed';
  return 'silent';
}

export function isSensorCapped(sensor: Sensor): boolean {
  return Boolean(sensor.capped) || sensor.recent.length >= KEEP;
}

export function dur(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${String(mins % 60).padStart(2, '0')}m`;
  }
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function ago(ms: number, now: number): string {
  const diff = Math.max(0, now - ms);
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} h`;
  return `${Math.round(hrs / 24)} d`;
}

export function mergeFeeds(feeds: readonly Feed[]): Feed {
  if (feeds.length === 1) return feeds[0]!;
  const byId = new Map<string, Sensor>();
  for (const feed of feeds) {
    for (const sensor of feed.sensors) {
      const prev = byId.get(sensor.id);
      if (!prev) {
        byId.set(sensor.id, { ...sensor, recent: [...sensor.recent] });
        continue;
      }
      const recent = [...prev.recent, ...sensor.recent]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, KEEP);
      const latest =
        prev.latest && sensor.latest
          ? prev.latest > sensor.latest
            ? prev.latest
            : sensor.latest
          : (prev.latest ?? sensor.latest);
      const pulledAt =
        prev.pulledAt && sensor.pulledAt
          ? prev.pulledAt > sensor.pulledAt
            ? prev.pulledAt
            : sensor.pulledAt
          : (prev.pulledAt ?? sensor.pulledAt);
      byId.set(sensor.id, {
        ...prev,
        latest,
        pulledAt,
        error: prev.error && sensor.error,
        recent,
        capped: isSensorCapped(prev) || isSensorCapped(sensor),
      });
    }
  }
  const first = feeds[0]!;
  return {
    region: first.region,
    checked: first.checked,
    keyMissing: feeds.every((f) => f.keyMissing),
    sensors: [...byId.values()],
  };
}

export function Countdown({ nextAt, label }: { nextAt: number; label: (time: string) => string }) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const remaining = Math.max(0, nextAt - tick);
  const mins = Math.floor(remaining / 60_000);
  const secs = Math.floor((remaining % 60_000) / 1000);
  return label(`${mins}:${String(secs).padStart(2, '0')}`);
}
