import type { GuideEntry, GuideZoneProgress } from '../shared/types';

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

// The SVG and marker positions share the 1000 × 740 atlas aspect ratio.
function mapCanvasPoint(point: Point): Point {
  const inset = insetMapPoint(point);
  return [inset[0] * 10, inset[1] * 7.4];
}

/** Clockwise angle of the source-to-destination vector in the visual map.
 * CSS rotation starts with a right-facing icon; SVG Y increases downward.
 */
export function getRouteArrowAngle(from: Point | undefined, to: Point | undefined): number | null {
  if (!from || !to) return null;
  const a = mapCanvasPoint(from);
  const b = mapCanvasPoint(to);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return null;
  return Math.atan2(dy, dx) * 180 / Math.PI;
}

function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

export function buildRoutePath(from: Point, to: Point, withMidpoint = false): string {
  const a = mapCanvasPoint(from);
  const d = mapCanvasPoint(to);
  const bend = Math.max(14, Math.min(65, Math.abs(d[0] - a[0]) * .22));
  // Reversing a transition must reuse the same curve (especially the dream branches).
  const horizontal = Math.sign(d[0] - a[0]);
  const vertical = Math.sign(d[1] - a[1]);
  const b: Point = [a[0] + horizontal * bend, a[1] + vertical * 12];
  const c: Point = [d[0] - horizontal * bend, d[1] - vertical * 12];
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

export type ReleaseRouteEdge = { from: string; to: string; kind: 'route' | 'side' | 'branch' | 'gate' };
const ACT_FIVE_SIDE_ZONES = new Set(['a5_grand_arena', 'a5_blighted_crypt', 'a5_den_of_pleasure']);
const ACT_SIX_DREAM_IDS = ['a6_asalas_dream', 'a6_tavakais_dream', 'a6_doryanis_dream'] as const;
const ACT_SIX_DREAMS = new Set<string>(ACT_SIX_DREAM_IDS);
const ACT_SIX_HUB = 'a6_corrupted_expanse';
const ACT_SIX_ORIANA = 'a6_orianas_dream';
const ACT_SIX_AFTER_GATE = [ACT_SIX_ORIANA, 'a6_domain_of_the_beast', 'a6_nexus_of_nightmare'];

// Visiting a dream or beating its boss is not confirmation of the rescue.
// A confirmed final dialogue task, or reaching a zone beyond the gate, is evidence.
export function resolveActSixDreamGate(
  visitedIds: ReadonlySet<string>,
  liveId: string | null,
  progress?: Readonly<Record<string, GuideZoneProgress>>
) {
  const confirmedDreamIds = ACT_SIX_DREAM_IDS.filter(id => {
    const rescue = progress?.[id]?.itemStates?.[`${id}_task_2`];
    return rescue?.state === 'done' && (rescue.detectedBy === 'manual' || rescue.detectedBy === 'log');
  });
  const beyondGate = ACT_SIX_AFTER_GATE.some(id => id === liveId || visitedIds.has(id));
  return {
    gateConfirmed: beyondGate || confirmedDreamIds.length === ACT_SIX_DREAM_IDS.length,
    allDreamsVisited: ACT_SIX_DREAM_IDS.every(id => id === liveId || visitedIds.has(id) || confirmedDreamIds.includes(id)),
    remainingDreamIds: ACT_SIX_DREAM_IDS.filter(id => !confirmedDreamIds.includes(id))
  };
}

/** Multiple legitimate next destinations must not become one arbitrary arrow. */
export function resolveAtlasRouteChoices(
  originId: string | null,
  normalNextId: string | null,
  availableIds: ReadonlySet<string>,
  gate: ReturnType<typeof resolveActSixDreamGate>
): { kind: 'dreams' | 'verify' | 'return' | 'single'; nextIds: string[] } {
  if (originId === ACT_SIX_HUB && !gate.gateConfirmed) {
    // Once all three locations were visited, preview the conditional next area
    // without asserting the rescue dialogues or recommending a locked entrance.
    if (gate.allDreamsVisited) return { kind: 'verify', nextIds: availableIds.has(ACT_SIX_ORIANA) ? [ACT_SIX_ORIANA] : [] };
    return { kind: 'dreams' as const, nextIds: gate.remainingDreamIds.filter(id => availableIds.has(id)) };
  }
  if (originId === 'a5_den_of_pleasure') {
    return { kind: 'return' as const, nextIds: ['a5_fallen_estates', 'a5_undercroft'].filter(id => availableIds.has(id)) };
  }
  return { kind: 'single' as const, nextIds: normalNextId && availableIds.has(normalNextId) ? [normalNextId] : [] };
}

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
    const isGate = act === 6 && guide.id === ACT_SIX_HUB && target === ACT_SIX_ORIANA;
    add(guide.id, target, isSide ? 'side' : isBranch ? 'branch' : isGate ? 'gate' : 'route');
  }
  // guide.json documents access to the Den from both Fallen Estates and Undercroft.
  if (act === 5) add('a5_undercroft', 'a5_den_of_pleasure', 'side');
  return edges;
}
