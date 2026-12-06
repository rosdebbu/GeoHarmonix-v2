'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { SectionHeading } from '@/components/ui/section-heading';
import { MAP_DATA } from '@/lib/workbench/map-data';
import { REGION_DEFS } from '@/lib/workbench/regions';
import { mapProjection } from '@/lib/workbench/map-geo';
import { cutFrom } from '@/lib/workbench/live-series';
import {
  BUILTIN_TLES,
  CRAFT,
  nextPass,
  parseTle,
  type Elements,
  type Tle,
} from '@/lib/live-orbits';
import type { RegionId } from '@/lib/calendar/types';
import { NasaMap } from './nasa-map';
import { LiveTimeline } from './live-timeline';
import {
  ASIA_BBOX,
  ASIA_CENTRE,
  ASIA_REGIONS,
  Countdown,
  HELD_MS,
  REFRESH_MS,
  REPLAY_MS,
  SPEEDS,
  TINT,
  WINDOWS,
  ago,
  isSensorCapped,
  mergeFeeds,
  type Detection,
  type Feed,
  type Sensor,
} from './nasa-feed-helpers';
import { FeedPassCard, FeedSensorList, FeedStatsCard } from './nasa-feed-cards';
import { FeedPlotSvg, FeedTooltip } from './nasa-feed-plot';
import { FeedControlsBar } from './nasa-feed-controls';

const LiveGlobe = dynamic(() => import('./live-globe').then((m) => m.LiveGlobe), {
  ssr: false,
  loading: () => <div className="fc-live-view border-line bg-canvas w-full rounded-md border" />,
});

/** Last panel of the page: NASA FIRMS detections arriving live, drawn on the region's own map. */
export function NasaFeedPanel({ region }: { region: RegionId }) {
  const t = useTranslations('Feed');
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [nextAt, setNextAt] = useState(() => Date.now() + REFRESH_MS);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [hours, setHours] = useState<(typeof WINDOWS)[number]>(24);
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<{ sensor: Sensor; d: Detection } | null>(null);
  const [view, setView] = useState<'nasa' | 'globe' | 'map'>('nasa');
  const [scope, setScope] = useState<'region' | 'asia'>('region');
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(60);
  const seen = useRef(0);
  const [fresh, setFresh] = useState(0);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const [tles, setTles] = useState<Record<string, Tle>>({});

  const fetchFeed = useCallback(
    async (force: boolean) => {
      setLoading(true);
      const regions = scope === 'asia' ? ASIA_REGIONS : [region];
      try {
        const feeds = await Promise.all(
          regions.map((id) =>
            fetch(`/api/nasa-feed?region=${id}${force ? '&fresh=1' : ''}`).then((r) =>
              r.ok ? (r.json() as Promise<Feed>) : Promise.reject(),
            ),
          ),
        );
        const next: Feed = { ...mergeFeeds(feeds), cutAt: cutFrom(feeds) };
        const newest = Math.max(
          0,
          ...next.sensors.map((s) => (s.latest ? Date.parse(s.latest) : 0)),
        );
        setFresh(seen.current);
        seen.current = Math.max(seen.current, newest);
        setFeed(next);
        setFailed(false);
        setNextAt(Date.now() + REFRESH_MS);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [region, scope],
  );

  useEffect(() => {
    const controller = new AbortController();
    const kick = () => {
      if (controller.signal.aborted) return;
      setFeed(null);
      setHover(null);
      setCursor(null);
      setPlaying(false);
      seen.current = 0;
      setFresh(0);
      void fetchFeed(false);
    };
    const initial = window.setTimeout(kick, 0);
    const poll = window.setInterval(kick, REFRESH_MS);
    return () => {
      controller.abort();
      window.clearTimeout(initial);
      window.clearInterval(poll);
    };
  }, [fetchFeed]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const from = Date.now() - hours * 3_600_000;
    const frame = { id: 0 };
    const step = (time: number) => {
      const progress = Math.min(1, (time - start) / REPLAY_MS);
      setCursor(from + progress * (Date.now() - from));
      if (progress < 1) frame.id = requestAnimationFrame(step);
      else {
        setPlaying(false);
        setCursor(null);
      }
    };
    frame.id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.id);
  }, [playing, hours]);

  useEffect(() => {
    fetch('/api/tle')
      .then((r) => (r.ok ? (r.json() as Promise<{ tles: Record<string, Tle> }>) : null))
      .then((body) => body && setTles(body.tles))
      .catch(() => undefined);
  }, []);

  const toggle = useCallback((id: string) => {
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const data = MAP_DATA.regions[region];
  const project = useMemo(() => mapProjection(region).forward, [region]);
  const dots = useMemo(
    () =>
      (view !== 'map' ? [] : (feed?.sensors ?? [])).map((sensor) => ({
        sensor,
        points: sensor.recent.flatMap((d) => {
          const [x, y] = project([d.lon, d.lat]);
          return x >= 0 && x <= MAP_DATA.width && y >= 0 && y <= MAP_DATA.height
            ? [{ d, x, y, ms: Date.parse(d.at) }]
            : [];
        }),
      })),
    [feed, project, view],
  );

  const globeList = useMemo(
    () =>
      (feed?.sensors ?? [])
        .filter((s) => !hidden.has(s.id))
        .flatMap((sensor) =>
          sensor.recent.map((d) => ({
            sensor,
            d,
            point: { lat: d.lat, lon: d.lon, ms: Date.parse(d.at), sensor: sensor.id },
          })),
        )
        .sort((a, b) => a.point.ms - b.point.ms),
    [feed, hidden],
  );
  const globePoints = useMemo(() => globeList.map((item) => item.point), [globeList]);
  const handleGlobeHover = useCallback(
    (index: number | null, at?: { x: number; y: number }) => {
      setHover(
        index === null || !globeList[index]
          ? null
          : { sensor: globeList[index].sensor, d: globeList[index].d },
      );
      setTip(at ?? null);
    },
    [globeList],
  );

  const span = hours * 3_600_000;
  const upTo = cursor ?? now;
  const [lon, lat] = scope === 'asia' ? ASIA_CENTRE : REGION_DEFS[region].anchor;
  const passes = useMemo(
    () =>
      CRAFT.map((craft) => {
        let el: Elements;
        try {
          el = parseTle(tles[craft.id] ?? BUILTIN_TLES[craft.id]!);
        } catch {
          el = parseTle(BUILTIN_TLES[craft.id]!);
        }
        return { craft, el, pass: nextPass(el, lon, lat, now, craft.swathKm) };
      }),
    [tles, lon, lat, now],
  );
  const timelineSensors = useMemo(
    () =>
      (feed?.sensors ?? [])
        .filter((s) => !hidden.has(s.id))
        .map((s) => ({ id: s.id, label: s.label, color: TINT[s.id]! })),
    [feed, hidden],
  );
  const timelineCrafts = useMemo(
    () =>
      passes
        .filter((p) => !hidden.has(p.craft.sensor))
        .map((p) => ({ label: p.craft.label, el: p.el, swathKm: p.craft.swathKm })),
    [passes, hidden],
  );

  const statsAt = useDeferredValue(upTo);
  const stats = useMemo(() => {
    const inWindow = globeList.filter(
      (item) => item.point.ms <= statsAt && item.point.ms >= statsAt - span,
    );
    const rows = (feed?.sensors ?? [])
      .filter((s) => !hidden.has(s.id))
      .map((sensor) => {
        const mine = inWindow.filter((item) => item.sensor.id === sensor.id);
        return {
          sensor,
          count: mine.length,
          mw: mine.reduce((sum, item) => sum + item.d.frp, 0),
          capped: isSensorCapped(sensor),
        };
      });
    const top = inWindow.reduce<(typeof inWindow)[number] | null>(
      (best, item) => (!best || item.d.frp > best.d.frp ? item : best),
      null,
    );
    return {
      rows,
      top,
      count: inWindow.length,
      mw: rows.reduce((sum, row) => sum + row.mw, 0),
      capped: rows.some((r) => r.capped),
    };
  }, [globeList, feed, hidden, statsAt, span]);
  const windowed = useMemo(
    () =>
      dots.map(({ sensor, points }) => ({
        sensor,
        points: hidden.has(sensor.id)
          ? []
          : points.filter((p) => p.ms <= upTo && p.ms >= upTo - span),
      })),
    [dots, hidden, upTo, span],
  );

  const slowSince = feed?.sensors.find((s) => s.error && s.pulledAt)?.pulledAt ?? null;
  const slow = feed?.sensors.some((s) => s.error) ?? false;
  const newestDetectionMs = feed
    ? Math.max(0, ...feed.sensors.map((s) => (s.latest ? Date.parse(s.latest) : 0)))
    : 0;
  const latestPullMs = feed
    ? Math.max(0, ...feed.sensors.map((s) => (s.pulledAt ? Date.parse(s.pulledAt) : 0)))
    : 0;
  const unavailable = feed?.keyMissing
    ? 'noKey'
    : feed?.sensors.every((s) => s.error && s.recent.length === 0)
      ? 'unreachable'
      : timelineSensors.length === 0
        ? 'allOff'
        : null;

  const formatCountdown = useCallback((time: string) => t('next', { time }), [t]);
  const handleRefresh = useCallback(() => void fetchFeed(true), [fetchFeed]);
  const handleView = useCallback((v: 'nasa' | 'globe' | 'map') => {
    setView(v);
    setHover(null);
  }, []);
  const handleHours = useCallback((h: (typeof WINDOWS)[number]) => {
    setHours(h);
    setCursor(null);
    setPlaying(false);
  }, []);
  const handleTogglePlay = useCallback(() => setPlaying((v) => !v), []);
  const handleLiveNow = useCallback(() => {
    setPlaying(false);
    setCursor(null);
  }, []);
  const handleScrub = useCallback((v: number) => {
    setPlaying(false);
    setCursor(v);
  }, []);
  const handleClearHover = useCallback(() => setHover(null), []);
  const handleSelectDot = useCallback(
    (sensorId: string, d: Detection) => {
      const sensor = feed?.sensors.find((item) => item.id === sensorId);
      if (sensor) setHover({ sensor, d });
    },
    [feed],
  );

  return (
    <section
      aria-labelledby="nasa-feed-title"
      className="border-line bg-panel mt-6 rounded-lg border p-3"
      data-testid="nasa-feed"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <SectionHeading
          id="nasa-feed-title"
          icon={'\u25c9'}
          title={t('title')}
          subtitle={t('note')}
        />
        <div className="flex items-center gap-2">
          <span className="text-micro text-ink-subtle font-mono">
            {loading ? (
              t('loading')
            ) : failed ? (
              t('failed')
            ) : feed?.keyMissing ? (
              t('keyNotSet')
            ) : (
              <Countdown nextAt={nextAt} label={formatCountdown} />
            )}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={handleRefresh}
            className="border-line-strong text-micro text-ink-muted hover:bg-chip hover:text-ink rounded-md border px-2 py-1 disabled:opacity-50"
          >
            {t('refresh')}
          </button>
        </div>
      </header>
      {feed?.keyMissing && <p className="text-micro text-warn mt-1">{t('noKey')}</p>}
      {!feed?.keyMissing && latestPullMs > 0 && (
        <p className="text-micro text-ink-subtle mt-1 font-mono">
          {newestDetectionMs > 0
            ? t('pulledLine', {
                newest: ago(newestDetectionMs, now),
                pulled: ago(latestPullMs, now),
              })
            : t('pulledOnly', { pulled: ago(latestPullMs, now) })}
        </p>
      )}
      {slow && !feed?.keyMissing && (
        <p className="text-micro text-warn mt-1" role="status">
          {slowSince ? t('slow', { ago: ago(Date.parse(slowSince), now) }) : t('slowNone')}
        </p>
      )}

      {feed && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="flex min-w-0 flex-col gap-2">
            <FeedControlsBar
              region={region}
              view={view}
              hours={hours}
              scope={scope}
              speed={speed}
              playing={playing}
              cursor={cursor}
              now={now}
              span={span}
              upTo={upTo}
              keyMissing={feed.keyMissing}
              count={stats.count}
              capped={stats.capped}
              hover={hover}
              onView={handleView}
              onHours={handleHours}
              onScope={setScope}
              onSpeed={setSpeed}
              onTogglePlay={handleTogglePlay}
              onLiveNow={handleLiveNow}
              onScrub={handleScrub}
            />
            {view === 'nasa' ? (
              <NasaMap
                region={region}
                bbox={scope === 'asia' ? ASIA_BBOX : undefined}
                points={globePoints}
                from={upTo - span}
                to={upTo}
                onHover={handleGlobeHover}
              >
                <FeedTooltip hover={hover} tip={tip} upTo={upTo} />
              </NasaMap>
            ) : view === 'globe' ? (
              <>
                <LiveGlobe
                  region={region}
                  points={globePoints}
                  from={upTo - span}
                  to={upTo}
                  speed={speed}
                  hiddenSensors={hidden}
                  onHover={handleGlobeHover}
                >
                  <FeedTooltip hover={hover} tip={tip} upTo={upTo} />
                </LiveGlobe>
                <p className="text-micro text-ink-subtle">{t('orbitNote')}</p>
              </>
            ) : (
              <FeedPlotSvg
                data={data}
                windowed={windowed}
                upTo={upTo}
                span={span}
                fresh={fresh}
                cursor={cursor}
                onClearHover={handleClearHover}
                onSelectDot={handleSelectDot}
              />
            )}
            <LiveTimeline
              items={globeList}
              from={statsAt - span}
              to={statsAt}
              now={now}
              sensors={timelineSensors}
              crafts={timelineCrafts}
              lon={lon}
              lat={lat}
              heldFrom={Math.max(feed.cutAt ?? 0, now - HELD_MS)}
              unavailable={unavailable}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <FeedSensorList
              sensors={feed.sensors}
              hidden={hidden}
              keyMissing={feed.keyMissing}
              now={now}
              onToggle={toggle}
            />
            <FeedStatsCard hours={hours} keyMissing={feed.keyMissing} stats={stats} upTo={upTo} />
            <FeedPassCard passes={passes} now={now} />
          </div>
        </div>
      )}
      <p className="text-micro text-ink-subtle mt-2">{t('source')}</p>
    </section>
  );
}
