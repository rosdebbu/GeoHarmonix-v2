// usage: bun land3.ts <region> <cells.json> <out.json>
// Keeps the H3 cell centres that fall inside one of the region's state/province outlines (= land).
import { readFileSync, writeFileSync } from 'node:fs';
import { mapProjection } from '../../workbench/src/lib/workbench/map-geo.ts';

const APP = `${import.meta.dir}/../../workbench`;
const [region, cellsPath, outPath] = process.argv.slice(2) as [string, string, string];
const centres = JSON.parse(readFileSync(cellsPath, 'utf8')) as [number, number][];
const places = JSON.parse(readFileSync(`${APP}/public/map-search/${region}.json`, 'utf8')) as {
  kind: string; parent: string; d: string;
}[];
type Ring = [number, number][];
const shapes = places.filter((p) => p.kind === 'state' && p.d).map((x) => {
  const rings: Ring[] = [];
  let cur: Ring = [];
  for (const m of x.d.matchAll(/([MLZ])\s*([-\d.]+)?,?([-\d.]+)?/g)) {
    if (m[1] === 'M') { if (cur.length) rings.push(cur); cur = [[+m[2]!, +m[3]!]]; }
    else if (m[1] === 'L') cur.push([+m[2]!, +m[3]!]);
  }
  if (cur.length) rings.push(cur);
  const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1]);
  return { parent: x.parent, rings, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
});
const inRing = (x: number, y: number, r: Ring) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]!; const [xj, yj] = r[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const fwd = mapProjection(region as 'mekong').forward;
const land: [number, number, string][] = [];
for (const [lat, lon] of centres) {
  const [x, y] = fwd([lon, lat]);
  for (const s of shapes) {
    if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue;
    let hit = false;
    for (const r of s.rings) if (inRing(x, y, r)) hit = !hit;
    if (hit) { land.push([lat, lon, s.parent]); break; }
  }
}
writeFileSync(outPath, JSON.stringify(land));
const by: Record<string, number> = {};
for (const l of land) by[l[2]] = (by[l[2]] ?? 0) + 1;
console.log(region, 'land cells:', land.length, JSON.stringify(by));
