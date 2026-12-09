'use client';

import { useMemo } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { forecastShadeLevel, type PlaceForecastReport } from '@/lib/workbench/fire-return-report';
import { HEAT_FILL } from '../places/places-map';

export function PlaceForecastReportCard({
  report,
  country,
  regionLabel,
  fmt,
}: {
  report: PlaceForecastReport;
  country: string;
  regionLabel: string;
  fmt: (n: number) => string;
}) {
  const pctStyle = useMemo(
    () => ({
      width: `${report.forecastPct}%`,
      backgroundColor: HEAT_FILL[forecastShadeLevel(report.forecastPct)],
    }),
    [report.forecastPct],
  );

  return (
    <Card
      padding={4}
      className="border-line/80 bg-panel flex flex-col gap-3.5 rounded-xl border lg:col-span-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <Text type="supporting" size="2xs" color="secondary">
            {country} {'·'} {regionLabel}
          </Text>
          <Heading level={3} weight="semibold">
            {report.place.name}
          </Heading>
        </div>
        <Badge label={`${report.forecastPct}%`} />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between font-mono">
          <Text type="supporting" size="2xs" color="secondary">
            Estimated return chance (next season)
          </Text>
          <Text type="code" size="2xs" hasTabularNumbers>
            {report.rangeLow}%{'–'}
            {report.rangeHigh}%
          </Text>
        </div>
        <div className="bg-raised h-2 w-full overflow-hidden rounded-full">
          <div className="h-full rounded-full transition-all duration-300" style={pctStyle} />
        </div>
        <p className="text-body text-ink-muted leading-relaxed">
          Satellites detected fires in <strong className="text-ink">{report.place.name}</strong> in{' '}
          <strong className="text-ink">
            {report.yearsWithFire} of {report.measuredYears}
          </strong>{' '}
          measured years ({report.recent5YearsWithFire} of the last 5 years). Based on this
          multi-year recurrence, there is an estimated{' '}
          <strong className="text-ink">{report.forecastPct}%</strong> chance satellites detect
          active fire here again in the upcoming season.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Text type="supporting" size="2xs" color="secondary">
            25-year recurrence pattern (2001{'–'}2025)
          </Text>
          <Text type="code" size="2xs" color="secondary" hasTabularNumbers>
            {fmt(report.totalCounted)} detections
          </Text>
        </div>
        <div className="border-line/70 bg-canvas/70 flex h-14 items-end gap-0.5 rounded-lg border px-2 pt-2 pb-1">
          {report.rows.map((row) => {
            const maxVal = Math.max(report.peakCount, 1);
            const pct =
              row.counted > 0 ? Math.max(14, Math.round((row.counted / maxVal) * 100)) : 5;
            const lvl = forecastShadeLevel(
              row.counted > 0 ? Math.round((row.counted / maxVal) * 100) : 0,
            );
            return (
              <span
                key={row.year}
                title={`${row.year}: ${fmt(row.counted)} detections`}
                className="flex h-full flex-1 items-end"
              >
                <svg
                  viewBox="0 0 8 100"
                  preserveAspectRatio="none"
                  className="block size-full"
                  aria-hidden="true"
                >
                  <rect
                    x={1}
                    y={100 - pct}
                    width={6}
                    height={pct}
                    rx={2}
                    fill={row.counted > 0 ? HEAT_FILL[lvl] : HEAT_FILL[0]}
                    opacity={row.counted > 0 ? 0.92 : 0.35}
                  />
                </svg>
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Text type="supporting" size="2xs" color="secondary">
          Satellite sensors capturing this place
        </Text>
        <div className="border-line/70 bg-canvas/70 divide-line/60 divide-y rounded-lg border">
          {report.satellites.map((sat) => (
            <div
              key={sat.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono"
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-micro text-ink truncate font-medium">{sat.name}</span>
                <span className="text-micro text-ink-subtle">
                  {sat.resolution} {'·'} {sat.era}
                </span>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <span className="text-micro text-ink block font-semibold">
                  {sat.activeYears}/{sat.totalYears} yrs
                </span>
                <span className="text-micro text-ink-subtle block">{fmt(sat.detections)} hits</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Text type="supporting" size="2xs" color="secondary">
        Historical recurrence estimate from NASA FIRMS archive (MODIS C6.1 &amp; VIIRS 375 m). Shows
        where fires repeatedly return {'—'} not a real-time emergency warning or ignition guarantee.
      </Text>
    </Card>
  );
}
