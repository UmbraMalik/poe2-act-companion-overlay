// CG-L02: pure schematic geometry and validation. No game coordinates or IPC.
export type Local = readonly [ru: string, en: string];
export const LAYOUT_WIDTH = 320;
export const LAYOUT_HEIGHT = 250;
export const NODE_KINDS = ['start', 'landmark', 'boss', 'exit', 'optional', 'reward', 'waypoint', 'transition'] as const;
export type NodeKind = typeof NODE_KINDS[number];
export type EdgeKind = 'search' | 'optional' | 'connection';
export type LayoutMode = 'pattern' | 'landmarks' | 'sequence' | 'hub';
export type Verification = 'hypothesis' | 'source-supported' | 'game-verified';
export interface LayoutNode { x: number; y: number; label: Local; kind: NodeKind }
export type LayoutEdge = [from: number, to: number, kind?: EdgeKind];
export interface LayoutVariant {
  id: string; name: Local; hint: Local; nodes: LayoutNode[]; edges: LayoutEdge[];
  verification: Verification;
}
export interface LayoutPage { id: string; name: Local; hints: Local[]; variants: LayoutVariant[] }
export interface LandmarkLink { clue: Local; target: Local; kind: NodeKind; hint: Local }
export interface ZoneLayout {
  id: string; title: Local; sources: string[]; hints: Local[]; variants: LayoutVariant[];
  gameVersion: string; mode: LayoutMode; verification: Verification;
  fallback: Local; landmarks?: LandmarkLink[]; pages?: LayoutPage[];
  steps?: Local[]; physicalExits?: { zoneId: string; label: Local }[];
}
export const NODE_META: Record<NodeKind, { label: Local; symbol: string }> = {
  start: { label: ['Вход', 'Entrance'], symbol: '•' },
  landmark: { label: ['Ориентир', 'Landmark'], symbol: '◆' },
  boss: { label: ['Босс', 'Boss'], symbol: '!' },
  exit: { label: ['Выход', 'Exit'], symbol: '›' },
  optional: { label: ['Побочная цель', 'Optional goal'], symbol: '?' },
  reward: { label: ['Награда', 'Reward'], symbol: '✦' },
  waypoint: { label: ['Путевая точка', 'Waypoint'], symbol: '⊕' },
  transition: { label: ['Переход / этаж', 'Transition / floor'], symbol: '↕' }
};
const EDGE_KINDS: EdgeKind[] = ['search', 'optional', 'connection'];
const VERIFICATIONS: Verification[] = ['hypothesis', 'source-supported', 'game-verified'];
const local = (v: Local) => Array.isArray(v) && v.length === 2 && v.every(s => typeof s === 'string' && s.trim().length > 0);
const unique = (ids: string[]) => ids.every(Boolean) && new Set(ids).size === ids.length;

export function validateVariant(variant: LayoutVariant): string[] {
  const errors: string[] = [];
  if (!variant.id || !local(variant.name) || !local(variant.hint) || !VERIFICATIONS.includes(variant.verification)) errors.push('invalid variant metadata');
  if (!variant.nodes.length || !variant.nodes.some(n => n.kind === 'start')) errors.push('missing entrance');
  for (const [i, n] of variant.nodes.entries()) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y) || n.x < 12 || n.x > LAYOUT_WIDTH - 12 || n.y < 12 || n.y > LAYOUT_HEIGHT - 12 || !NODE_KINDS.includes(n.kind) || !local(n.label) || n.label.some(s => s.length > 80)) errors.push(`invalid node ${i}`);
  }
  const seen = new Set<string>();
  const neighbors = variant.nodes.map(() => [] as number[]);
  for (const [i, [a, b, kind = 'search']] of variant.edges.entries()) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || !variant.nodes[a] || !variant.nodes[b] || !EDGE_KINDS.includes(kind)) { errors.push(`invalid edge ${i}`); continue; }
    const key = `${Math.min(a,b)}:${Math.max(a,b)}`;
    if (seen.has(key)) errors.push(`duplicate edge ${i}`);
    seen.add(key);
    if (Math.hypot(variant.nodes[a].x - variant.nodes[b].x, variant.nodes[a].y - variant.nodes[b].y) < 24) errors.push(`edge too short ${i}`);
    neighbors[a].push(b); neighbors[b].push(a);
  }
  if (variant.nodes.length) {
    const visited = new Set<number>(); const pending = [variant.nodes.findIndex(n => n.kind === 'start')].filter(i => i >= 0);
    while (pending.length) { const i = pending.pop()!; if (visited.has(i)) continue; visited.add(i); pending.push(...neighbors[i]); }
    if (visited.size !== variant.nodes.length) errors.push('disconnected graph');
  }
  return errors;
}
export function validateLayout(layout: ZoneLayout): string[] {
  const errors: string[] = [];
  if (!layout.id || !local(layout.title) || !local(layout.fallback) || !layout.gameVersion || !VERIFICATIONS.includes(layout.verification) || !['pattern','landmarks','sequence','hub'].includes(layout.mode)) errors.push('invalid layout metadata');
  if (!layout.sources.length || !layout.sources.every(s => { try { return new URL(s).protocol === 'https:'; } catch { return false; } })) errors.push('missing or invalid source');
  if (!layout.hints.length || !layout.hints.every(local)) errors.push('missing bilingual fallback hints');
  if (layout.pages?.length && layout.variants.length) errors.push('use either pages or root variants');
  if (!unique((layout.pages ?? []).map(p => p.id))) errors.push('duplicate page IDs');
  const groups = [{id: 'root', variants: layout.variants}, ...(layout.pages ?? [])];
  for (const group of groups) {
    if (!unique(group.variants.map(v => v.id))) errors.push(`duplicate variants in ${group.id}`);
    for (const v of group.variants) errors.push(...validateVariant(v).map(e => `${group.id}/${v.id}: ${e}`));
  }
  for (const p of layout.pages ?? []) if (!local(p.name) || !p.hints.length || !p.hints.every(local)) errors.push(`invalid page ${p.id}`);
  for (const l of layout.landmarks ?? []) if (!local(l.clue) || !local(l.target) || !local(l.hint) || !NODE_KINDS.includes(l.kind)) errors.push('invalid landmark link');
  if (layout.mode === 'sequence' && !layout.steps?.length) errors.push('missing sequence steps');
  if (layout.steps && !layout.steps.every(local)) errors.push('invalid sequence steps');
  if (layout.physicalExits && (!unique(layout.physicalExits.map(e => e.zoneId)) || !layout.physicalExits.every(e => e.zoneId !== layout.id && local(e.label)))) errors.push('invalid physical exits');
  return errors;
}

// Only use transforms when the dataset explicitly defines a supported hypothesis.
export function mirrorVariant(base: LayoutVariant, metadata: Pick<LayoutVariant, 'id' | 'name' | 'hint'>): LayoutVariant {
  return { ...base, ...metadata, verification: 'hypothesis', nodes: base.nodes.map(n => ({ ...n, x: LAYOUT_WIDTH - n.x })), edges: base.edges.map(e => [...e]) };
}
export function resolveLayoutView(layout: ZoneLayout, pageId: string, variantId: string) {
  const page = layout.pages?.find(p => p.id === pageId);
  // No automatic floor or generation choice, even if there is only one candidate.
  const variants = layout.pages?.length ? page?.variants ?? [] : layout.variants;
  const variant = variants.find(v => v.id === variantId);
  return { page, variants, variant: variant && !validateVariant(variant).length ? variant : undefined, hints: page?.hints ?? layout.hints };
}
export interface Point { x: number; y: number }
export function edgeGeometry(a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < 24) return null;
  const ux = dx / length, uy = dy / length;
  const mid = { x: (a.x+b.x)/2, y: (a.y+b.y)/2 };
  const tip = { x: mid.x + ux*4, y: mid.y + uy*4 };
  return { start: { x: a.x + ux*11, y: a.y + uy*11 }, end: { x: b.x - ux*11, y: b.y - uy*11 }, arrow: length < 42 ? null : [
    { x: tip.x - ux*9 - uy*4, y: tip.y - uy*9 + ux*4 }, tip,
    { x: tip.x - ux*9 + uy*4, y: tip.y - uy*9 - ux*4 }
  ] };
}
export function layoutLabel(node: LayoutNode, lang: 0 | 1) {
  // Keep bilingual labels inside the fixed SVG viewBox, with wrapping rather than clipping.
  const words = node.label[lang].trim().split(/\s+/).flatMap(w => w.match(/.{1,18}/gu) ?? []);
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length-1];
    if (last && last.length+word.length+1 <= 18) lines[lines.length-1] += ` ${word}`;
    else lines.push(word);
  }
  const halfWidth = Math.max(...lines.map(s => s.length), 1)*3.6;
  const x = Math.max(halfWidth+5, Math.min(LAYOUT_WIDTH-halfWidth-5,node.x));
  const below = node.y+25+(lines.length-1)*12 <= LAYOUT_HEIGHT-5;
  return { x, y: below ? node.y+25 : node.y-16-(lines.length-1)*12, lines };
}
