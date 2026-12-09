'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { REGION_DEFS } from '@/lib/workbench/regions';
import {
  AGE_TOKENS,
  BASES,
  buildMapTiles,
  clampZoom,
  COAST,
  creditForBase,
  DEFAULT_NASA_BASES,
  drawMapOverlay,
  isWebBase,
  latAt,
  lonAt,
  maxZoomForBase,
  nearestCell,
  SATELLITE_NAME,
  TILE,
  worldX,
  worldY,
  type CanvasHit,
  type MapBaseId,
  type MapCells,
  type MapOutline,
} from '@/lib/workbench/tile-sources';
import type { RegionId } from '@/lib/calendar/types';
import type { GlobePoint } from './live-globe';

export { AGE_TOKENS };

type View = { lon: number; lat: number; z: number };

type Props = {
  region: RegionId;
  /** Frame this box [west, south, east, north] instead of the region's own. */
  bbox?: [number, number, number, number];
  /** Sorted by time, oldest first; the index passed to onHover is the position in this array. */
  points: GlobePoint[];
  from: number;
  to: number;
  onHover: (index: number | null, at?: { x: number; y: number }) => void;
  /** Called with the dot under a click, or null for a click on empty map. */
  onPick?: (index: number | null) => void;
  /** Index of the dot to ring. */
  selected?: number | null;
  /** Draw hexagon bins (H3-style) of the filled dots; `maxRes` caps how fine they get (4-8). */
  hex?: { on: boolean; maxRes: number };
  /** Fly here when `key` changes: a box [west, south, east, north] or a point and zoom. */
  target?: {
    key: string;
    box?: [number, number, number, number];
    lon?: number;
    lat?: number;
    z?: number;
  } | null;
  /** The age legend suits fire-age colouring only; hide it when the dots carry their own colours. */
  ageLegend?: boolean;
  /** Show imagery from this day (YYYY-MM-DD) instead of two days ago; for the recorded epochs. */
  imageryDate?: string | null;
  /** The imagery layer to start on. */
  defaultBase?: MapBaseId;
  /** Restrict or replace the offered base layers; defaults to the NASA GIBS layers. */
  bases?: readonly MapBaseId[];
  /** Geographic `[lon, lat]` rings drawn on the canvas under the dots. */
  outlines?: readonly MapOutline[];
  /** A layer of coloured forecast hexagons under the outlines and dots. */
  cells?: MapCells;
  /** The cell under the pointer (index into `cells`), or null. */
  onCellHover?: (index: number | null, at?: { x: number; y: number }) => void;
  /** The cell under a click, or null for a click on empty map. */
  onCellPick?: (index: number | null) => void;
  /** Where the layer box and zoom buttons sit; 'right' leaves the left side to the host. */
  dock?: 'left' | 'right';
  /** Fill the parent box instead of the live panel's fixed height. */
  fill?: boolean;
  children?: ReactNode;
};

export function NasaMap({
  region,
  bbox,
  points,
  from,
  to,
  onHover,
  onPick,
  selected = null,
  hex,
  target,
  ageLegend = true,
  imageryDate,
  defaultBase = 'noaa20',
  bases = DEFAULT_NASA_BASES,
  outlines,
  cells,
  onCellHover,
  onCellPick,
  dock = 'left',
  fill = false,
  children,
}: Props) {
  const t = useTranslations('Map');
  const baseGroupName = useId();
  const offeredBases = bases.length > 0 ? bases : DEFAULT_NASA_BASES;
  const initialBase = offeredBases.includes(defaultBase) ? defaultBase : offeredBases[0]!;
  const baseLabel = (id: MapBaseId) => {
    if (id === 'street') return t('streetBase');
    if (id === 'satellite') return t('satelliteBase');
    return id === 'blue' ? t('blueMarble') : `${t('trueColour')} · ${SATELLITE_NAME[id]}`;
  };
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 480 });
  const [base, setBase] = useState<MapBaseId>(initialBase);
  const [coast, setCoast] = useState(true);
  const [themeTick, setThemeTick] = useState(0);
  const [view, setView] = useState<View>(() => ({
    lon: REGION_DEFS[region].anchor[0],
    lat: REGION_DEFS[region].anchor[1],
    z: 5,
  }));
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const shown = useRef<CanvasHit[]>([]);
  const measured = useRef(false);
  const framed = useRef<string>('');

  // Imagery trails the clock: the latest daily mosaics are still being filled in, with black gaps.
  const clock = Number.isFinite(to) ? to : Date.now(); // the epoch map has no time window
  const trailing = useMemo(
    () => new Date(clock - 2 * 86_400_000).toISOString().slice(0, 10),
    [Math.floor(clock / 3_600_000)],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const date = imageryDate && /^\d{4}-\d{2}-\d{2}$/.test(imageryDate) ? imageryDate : trailing;

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick((n) => n + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      measured.current = true;
      setSize({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Start framed on the region, once the real size is known.
  useEffect(() => {
    const key = `${region}/${bbox?.join(',') ?? ''}`;
    if (!measured.current || framed.current === key) return;
    framed.current = key;
    const [west, south, east, north] = bbox ?? REGION_DEFS[region].bbox;
    const spanX = worldX(east, 0) - worldX(west, 0);
    const spanY = worldY(south, 0) - worldY(north, 0);
    const fitMax = isWebBase(base) ? maxZoomForBase(base) : 9;
    const z = Math.max(
      2,
      Math.min(fitMax, Math.log2(Math.min(size.w / spanX, size.h / spanY)) - 0.15),
    );
    setView({ lon: (west + east) / 2, lat: (south + north) / 2, z });
  }, [region, bbox, size, base]);

  // A new target (a searched place, district, or spot) flies the map there.
  const flown = useRef('');
  useEffect(() => {
    if (!target || !measured.current || flown.current === target.key) return;
    flown.current = target.key;
    if (target.box) {
      const [west, south, east, north] = target.box;
      const spanX = Math.max(worldX(east, 0) - worldX(west, 0), 1e-6);
      const spanY = Math.max(worldY(south, 0) - worldY(north, 0), 1e-6);
      const z = clampZoom(
        Math.log2(Math.min((size.w * 0.6) / spanX, (size.h * 0.6) / spanY)),
        base,
      );
      setView({ lon: (west + east) / 2, lat: (south + north) / 2, z });
    } else if (target.lon !== undefined && target.lat !== undefined) {
      setView({ lon: target.lon, lat: target.lat, z: clampZoom(target.z ?? 8, base) });
    }
  }, [target, size, base]);

  const zoomTo = useCallback(
    (z2: number, at?: { x: number; y: number }) => {
      setView((v) => {
        const z = clampZoom(z2, base);
        const cursor = at ?? { x: size.w / 2, y: size.h / 2 };
        const lon = lonAt(worldX(v.lon, v.z) + (cursor.x - size.w / 2), v.z);
        const lat = latAt(worldY(v.lat, v.z) + (cursor.y - size.h / 2), v.z);
        return {
          z,
          lon: lonAt(worldX(lon, z) - (cursor.x - size.w / 2), z),
          lat: latAt(worldY(lat, z) - (cursor.y - size.h / 2), z),
        };
      });
    },
    [size, base],
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      setView((v) => {
        const z = clampZoom(v.z - event.deltaY * 0.002, base);
        const cursor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        const lon = lonAt(worldX(v.lon, v.z) + (cursor.x - size.w / 2), v.z);
        const lat = latAt(worldY(v.lat, v.z) + (cursor.y - size.h / 2), v.z);
        return {
          z,
          lon: lonAt(worldX(lon, z) - (cursor.x - size.w / 2), z),
          lat: latAt(worldY(lat, z) - (cursor.y - size.h / 2), z),
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [size, base]);

  const selectBase = useCallback((nextBase: MapBaseId) => {
    setBase(nextBase);
    setView((v) => {
      const clamped = clampZoom(v.z, nextBase);
      return clamped === v.z ? v : { ...v, z: clamped };
    });
  }, []);

  const webMode = isWebBase(base);

  const tiles = useMemo(
    () => buildMapTiles({ base, date, coast: !webMode && coast, view, size }),
    [view, size, base, coast, date, webMode],
  );

  // Outlines and fire detections, drawn on a canvas over the tiles.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    element.width = size.w * ratio;
    element.height = size.h * ratio;
    const context = element.getContext('2d');
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size.w, size.h);
    void themeTick;
    shown.current = drawMapOverlay({
      context,
      size,
      view,
      points,
      from,
      to,
      hex,
      selected,
      outlines,
      cells,
    });
  }, [points, from, to, view, size, hex, selected, outlines, cells, themeTick]);

  const cellAt = (mx: number, my: number) =>
    cells
      ? nearestCell(
          cells,
          lonAt(worldX(view.lon, view.z) + mx - size.w / 2, view.z),
          latAt(worldY(view.lat, view.z) + my - size.h / 2, view.z),
          0.04,
        )
      : -1;

  const onPointerDown = (event: React.PointerEvent) => {
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const rect = box.current!.getBoundingClientRect();
    if (drag.current) {
      const [dx, dy] = [event.clientX - drag.current.x, event.clientY - drag.current.y];
      drag.current = {
        x: event.clientX,
        y: event.clientY,
        moved: drag.current.moved || Math.hypot(dx, dy) > 2,
      };
      setView((v) => ({
        ...v,
        lon: lonAt(worldX(v.lon, v.z) - dx, v.z),
        lat: latAt(worldY(v.lat, v.z) - dy, v.z),
      }));
      onHover(null);
      return;
    }
    const [mx, my] = [event.clientX - rect.left, event.clientY - rect.top];
    let best: { index: number; d: number } | null = null;
    for (const h of shown.current) {
      const d = Math.hypot(h.x - mx, h.y - my);
      if (d < 10 && (!best || d < best.d)) best = { index: h.index, d };
    }
    onHover(best ? best.index : null, { x: mx, y: my });
    if (onCellHover) {
      const cell = cellAt(mx, my);
      onCellHover(cell >= 0 ? cell : null, { x: mx, y: my });
    }
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const wasClick = drag.current && !drag.current.moved;
    drag.current = null;
    if (!wasClick) return;
    const rect = box.current!.getBoundingClientRect();
    const [mx, my] = [event.clientX - rect.left, event.clientY - rect.top];
    if (onCellPick) {
      const cell = cellAt(mx, my);
      onCellPick(cell >= 0 ? cell : null);
    }
    if (!onPick) return;
    let best: { index: number; d: number } | null = null;
    for (const h of shown.current) {
      const d = Math.hypot(h.x - mx, h.y - my);
      if (d < 12 && (!best || d <= best.d)) best = { index: h.index, d };
    }
    onPick(best ? best.index : null);
  };

  // The same picture on NASA Worldview: the box on screen, the chosen layer, the same day.
  const worldview = useMemo(() => {
    if (webMode) return '';
    const [cx, cy] = [worldX(view.lon, view.z), worldY(view.lat, view.z)];
    const v = [
      lonAt(cx - size.w / 2, view.z),
      latAt(cy + size.h / 2, view.z),
      lonAt(cx + size.w / 2, view.z),
      latAt(cy - size.h / 2, view.z),
    ];
    const layers = [coast ? COAST.layer : null, BASES[base].layer].filter(Boolean).join(',');
    return `https://worldview.earthdata.nasa.gov/?v=${v.map((n) => n.toFixed(2)).join(',')}&l=${layers}&t=${date}-T00%3A00%3A00Z`;
  }, [view, size, base, coast, date, webMode]);

  const overlay = 'bg-panel/90 text-ink border-line border backdrop-blur-sm';
  const credit = creditForBase(base);

  return (
    <div
      ref={box}
      className={`${fill ? 'absolute inset-0' : 'fc-live-view relative w-full'} border-line bg-canvas touch-none overflow-hidden rounded-md border select-none`}
      style={{ cursor: drag.current ? 'grabbing' : 'grab' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => onHover(null)}
      onDoubleClick={(event) => {
        const rect = box.current!.getBoundingClientRect();
        zoomTo(view.z + 1, { x: event.clientX - rect.left, y: event.clientY - rect.top });
      }}
    >
      {tiles.map((tile) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={tile.key}
          src={tile.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute top-0 left-0 max-w-none"
          style={{
            width: TILE,
            height: TILE,
            transformOrigin: '0 0',
            transform: `translate(${tile.x}px, ${tile.y}px) scale(${tile.s})`,
          }}
        />
      ))}
      <canvas
        ref={canvas}
        className="pointer-events-none absolute inset-0"
        style={{ width: size.w, height: size.h }}
      />

      <div
        className={`${overlay} text-micro absolute flex flex-col gap-1 rounded-md p-2 font-mono ${dock === 'right' ? 'top-24 right-2' : 'top-2 left-2'}`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {offeredBases.map((id) => (
          <label key={id} className="flex cursor-pointer items-center gap-1.5">
            <input
              type="radio"
              name={baseGroupName}
              checked={base === id}
              onChange={() => selectBase(id)}
            />
            {baseLabel(id)}
          </label>
        ))}
        {!webMode && (
          <>
            <hr className="border-line" />
            <label className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={coast} onChange={() => setCoast((on) => !on)} />
              {t('coastlines')}
            </label>
            {BASES[base].dated && (
              <p className="text-ink-subtle max-w-40 leading-snug">{t('gapHint')}</p>
            )}
            <a
              href={worldview}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand mt-0.5 underline"
            >
              {t('openWorldview')} ↗
            </a>
          </>
        )}
      </div>

      <div
        className={`${overlay} absolute flex flex-col overflow-hidden rounded-md ${dock === 'right' ? 'top-2 right-2' : 'bottom-8 left-2'}`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label={t('zoomIn')}
          className="hover:bg-chip size-8"
          onClick={() => zoomTo(view.z + 1)}
        >
          +
        </button>
        <button
          type="button"
          aria-label={t('zoomOut')}
          className="border-line hover:bg-chip size-8 border-t"
          onClick={() => zoomTo(view.z - 1)}
        >
          −
        </button>
      </div>

      {ageLegend && (
        <div
          className={`${overlay} text-micro pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-md px-2.5 py-1 font-mono`}
        >
          {AGE_TOKENS.map((age) => (
            <span key={age.token} className="flex items-center gap-1">
              <span
                className="border-line size-2.5 rounded-full border"
                style={{ background: `var(${age.token})` }}
              />
              {age.label}
            </span>
          ))}
        </div>
      )}

      <p className="bg-panel/90 text-micro text-ink-muted pointer-events-none absolute right-0 bottom-0 left-0 truncate px-2 py-0.5 font-mono">
        {credit ??
          `${t('imagery')} · ${baseLabel(base)}${BASES[base as keyof typeof BASES].dated ? ` · ${date}` : ''} · ${t('dragHint')}`}
      </p>
      {children}
    </div>
  );
}
