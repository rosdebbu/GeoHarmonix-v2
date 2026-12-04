/**
 * Build public/two-eyes/<region>.json from the raw 5-day FIRMS CSV slices.
 *
 * Run from apps/workbench with bun:
 *   bun scripts/build-two-eyes.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeTwoEyes } from '../src/lib/workbench/two-eyes';

const ROOT = nodePath.resolve(nodePath.dirname(fileURLToPath(import.meta.url)), '../../..');
const APP = nodePath.resolve(ROOT, 'apps/workbench');
const RAW_DIR = nodePath.resolve(ROOT, 'data/raw');
const EMPIRICAL_PATH = nodePath.resolve(ROOT, 'data/processed/empirical_results.json');
const OUT_DIR = nodePath.resolve(APP, 'public/two-eyes');

const REGIONS = ['mekong', 'amazon', 'india', 'maritime'];

function parseCsvRows(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    throw new Error(`Empty CSV file: ${filePath}`);
  }
  const clean = (cell) => cell.trim().replace(/^"|"$/g, '');
  const header = lines[0].split(',').map(clean);
  const latIdx = header.indexOf('latitude');
  const lonIdx = header.indexOf('longitude');
  const scanIdx = header.indexOf('scan');
  const trackIdx = header.indexOf('track');
  const dateIdx = header.indexOf('acq_date');
  if (latIdx < 0 || lonIdx < 0 || scanIdx < 0 || trackIdx < 0 || dateIdx < 0) {
    throw new Error(`Missing required columns in ${filePath}: ${header.join(', ')}`);
  }

  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',');
    const lat = Number(clean(cols[latIdx] ?? ''));
    const lon = Number(clean(cols[lonIdx] ?? ''));
    const scan = Number(clean(cols[scanIdx] ?? ''));
    const track = Number(clean(cols[trackIdx] ?? ''));
    const date = clean(cols[dateIdx] ?? '');
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !Number.isFinite(scan) ||
      !Number.isFinite(track) ||
      !date
    ) {
      throw new Error(`Invalid row ${i + 1} in ${filePath}`);
    }
    rows.push({ lat, lon, scan, track, date });
  }
  return rows;
}

function main() {
  if (!existsSync(EMPIRICAL_PATH)) {
    throw new Error(`Missing empirical results: ${EMPIRICAL_PATH}`);
  }
  if (!existsSync(RAW_DIR)) {
    throw new Error(`Missing raw data directory: ${RAW_DIR}`);
  }

  const empirical = JSON.parse(readFileSync(EMPIRICAL_PATH, 'utf8'));
  mkdirSync(OUT_DIR, { recursive: true });

  for (const region of REGIONS) {
    const epochs = empirical[`${region}_empirical_epochs`];
    if (!Array.isArray(epochs)) {
      throw new Error(`Missing ${region}_empirical_epochs in ${EMPIRICAL_PATH}`);
    }

    const regionOut = {};
    for (const epoch of epochs) {
      const year = epoch.year;
      const window = epoch.date_window;
      const sources = Array.isArray(epoch.sources) ? epoch.sources : [];

      const modisSources = sources.filter((s) => s.startsWith('MODIS'));
      const viirsSources = sources.filter((s) => s.startsWith('VIIRS'));
      if (modisSources.length === 0 || viirsSources.length === 0) {
        continue;
      }

      const modisFiles = [];
      const viirsFiles = [];

      for (const source of sources) {
        const name = `${region}__${source}__${window}__5d.csv`;
        if (name.includes('_season')) continue;
        const fullPath = nodePath.resolve(RAW_DIR, name);
        if (!existsSync(fullPath)) {
          throw new Error(`Missing raw data file: ${fullPath}`);
        }
        if (source.startsWith('MODIS')) modisFiles.push(fullPath);
        else if (source.startsWith('VIIRS')) viirsFiles.push(fullPath);
      }

      const modisRows = modisFiles.flatMap(parseCsvRows);
      const viirsRows = viirsFiles.flatMap(parseCsvRows);
      regionOut[String(year)] = analyzeTwoEyes(modisRows, viirsRows);
    }

    const outPath = nodePath.resolve(OUT_DIR, `${region}.json`);
    writeFileSync(outPath, JSON.stringify(regionOut));
    process.stdout.write(`wrote ${outPath} (${Object.keys(regionOut).length} years)\n`);
  }
}

main();
