import type { GuideEntry } from '../shared/types';

type RouteGuide = Pick<GuideEntry, 'id' | 'next_zone_ru'>;
type Point = readonly [number, number];

export function normalizedName(name: string): string {
  return name.trim().toLocaleLowerCase('ru').replace(/\s+/g, ' ');
}

// Selection is a guide preview, never proof of the player's live location.
export function resolveRouteDirection(
  selected: RouteGuide | null,
  liveId: string | null,
  byName: ReadonlyMap<string, { entry: { guide: RouteGuide } }>
) {
  const originId = selected?.id ?? null;
  const target = selected ? byName.get(normalizedName(selected.next_zone_ru))?.entry.guide.id ?? null : null;
  return { originId, nextId: target === originId ? null : target, isPreview: originId !== null && originId !== liveId };
}

// Keep markers, bonus badges and labels inside the visible map frame.
export function insetMapPoint(point: Point): Point {
  return [13 + (point[0] - 13) * .9, 14 + (point[1] - 13) * .86];
}

function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

export function buildRoutePath(from: Point, to: Point, withMidpoint = false): string {
  const start = insetMapPoint(from);
  const end = insetMapPoint(to);
  const a: Point = [start[0] * 10, start[1] * 7.4];
  const d: Point = [end[0] * 10, end[1] * 7.4];
  const bend = Math.max(14, Math.min(65, Math.abs(d[0] - a[0]) * .22));
  const sign = d[1] >= a[1] ? 1 : -1;
  const b: Point = [a[0] + bend, a[1] + sign * 12];
  const c: Point = [d[0] - bend, d[1] - sign * 12];
  if (!withMidpoint) return `M${a} C${b} ${c} ${d}`;
  // De Casteljau subdivision at t=.5 keeps the same curve and tangent,
  // while providing an SVG marker-mid vertex outside the endpoint nodes.
  const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
  const abc = midpoint(ab, bc), bcd = midpoint(bc, cd);
  const center = midpoint(abc, bcd);
  return `M${a} C${ab} ${abc} ${center} C${bcd} ${cd} ${d}`;
}

/** Data-driven schematic for new acts. No geographic claims or invented edges. */
export function buildReleaseActPositions(guides: readonly Pick<GuideEntry, 'id' | 'routeMapPosition'>[]): Record<string, Point> {
  const cols = Math.max(1, Math.ceil(Math.sqrt(guides.length * 1.35)));
  const rows = Math.max(1, Math.ceil(guides.length / cols));
  return Object.fromEntries(guides.map((guide, index) => {
    const authored = guide.routeMapPosition;
    if (authored && authored.length === 2 && authored.every(n => Number.isFinite(n) && n >= 0 && n <= 100)) {
      return [guide.id, authored];
    }
    const row = Math.floor(index / cols);
    const column = row % 2 ? cols - 1 - index % cols : index % cols;
    return [guide.id, [cols === 1 ? 50 : 13 + 74 * column / (cols - 1), rows === 1 ? 50 : 13 + 74 * row / (rows - 1)] as Point];
  }));
}

export type ReleaseRouteEdge = { from: string; to: string; kind: 'route' | 'side' | 'branch' };
const ACT_FIVE_SIDE_ZONES = new Set(['a5_grand_arena', 'a5_blighted_crypt', 'a5_den_of_pleasure']);
const ACT_SIX_DREAMS = new Set(['a6_asalas_dream', 'a6_tavakais_dream', 'a6_doryanis_dream']);

/** Links represent guide progression, not geographical adjacency.
 * The first three dreams are mandatory branches with no fixed order. */
export function buildReleaseActConnections(act: 5 | 6, guides: readonly Pick<GuideEntry, 'id' | 'zone_ru' | 'next_zone_ru'>[]): ReleaseRouteEdge[] {
  const byName = new Map(guides.map(guide => [normalizedName(guide.zone_ru), guide.id]));
  const ids = new Set(guides.map(guide => guide.id));
  const seen = new Set<string>();
  const edges: ReleaseRouteEdge[] = [];
  function add(from: string, to: string, kind: ReleaseRouteEdge['kind']) {
    if (from === to || !ids.has(from) || !ids.has(to)) return;
    const key = [from, to].sort().join(':');
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ from, to, kind });
  }
  for (const guide of guides) {
    const target = byName.get(normalizedName(guide.next_zone_ru));
    if (!target) continue;
    const isSide = act === 5 && (ACT_FIVE_SIDE_ZONES.has(guide.id) || ACT_FIVE_SIDE_ZONES.has(target));
    const isBranch = act === 6 && (ACT_SIX_DREAMS.has(guide.id) || ACT_SIX_DREAMS.has(target));
    add(guide.id, target, isSide ? 'side' : isBranch ? 'branch' : 'route');
  }
  // guide.json documents access to the Den from both Fallen Estates and Undercroft.
  if (act === 5) add('a5_undercroft', 'a5_den_of_pleasure', 'side');
  return edges;
}
