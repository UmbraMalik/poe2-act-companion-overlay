import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReleaseActConnections, buildReleaseActPositions, buildRoutePath, getRouteArrowAngle, insetMapPoint, normalizedName, resolveRouteDirection, resolveActSixDreamGate, resolveAtlasRouteChoices } from '../src/renderer/act-route-direction';
import { getGuideZones, readText } from './test-utils';

test('route direction previews Acts 1–4 independently of the live zone', () => {
  const starts = [
    ['a1_clearfell', 'a1_grelwood'],
    ['a2_vastiri_outskirts', 'a2_ardura_caravan'],
    ['a3_sandswept_marsh', 'a3_ziggurat_encampment'],
    ['a4_kingsmarch', 'a4_whakapanu_island']
  ];
  const zones = getGuideZones();
  for (const [source, target] of starts) {
    const selected = zones.find((zone: any) => zone.id === source);
    const byName = new Map<string, { entry: { guide: typeof selected } }>(zones.filter((zone: any) => zone.act === selected.act)
      .map((guide: any) => [normalizedName(guide.zone_ru), { entry: { guide } }]));
    assert.deepEqual(resolveRouteDirection(selected, 'elsewhere', byName), { originId: source, nextId: target, isPreview: true });
    assert.deepEqual(resolveRouteDirection(selected, source, byName), { originId: source, nextId: target, isPreview: false });
    assert.equal(resolveRouteDirection(selected, null, byName).nextId, target);
  }
});

test('selection follows the guide without inventing cross-map or self links', () => {
  const zones = getGuideZones().filter((zone: any) => zone.act === 3);
  const byName = new Map<string, { entry: { guide: any } }>(zones.map((guide: any) => [normalizedName(guide.zone_ru), { entry: { guide } }]));
  const temple = zones.find((zone: any) => zone.id === 'a3_temple_of_chaos');
  assert.equal(resolveRouteDirection(temple, 'a3_sandswept_marsh', byName).nextId, 'a3_chimera_wetlands');
  const final = zones.find((zone: any) => zone.id === 'a3_black_chambers');
  assert.equal(resolveRouteDirection(final, null, byName).nextId, null);
  assert.equal(resolveRouteDirection({ ...temple, next_zone_ru: temple.zone_ru }, null, byName).nextId, null);
  assert.deepEqual(resolveRouteDirection(null, null, byName), { originId: null, nextId: null, isPreview: false });
});

test('arrow vertex is the exact midpoint of the original cubic in either direction', () => {
  for (const [from, to] of [[[13, 77], [24, 67]], [[48, 84], [30, 81]], [[84, 79], [64, 66]]] as const) {
    const base = buildRoutePath(from, to).match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    const split = buildRoutePath(from, to, true).match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    assert.equal(split.length, 14);
    const expected = [0, 1].map(i => (base[i] + 3 * base[i + 2] + 3 * base[i + 4] + base[i + 6]) / 8);
    assert.ok(Math.abs(split[6] - expected[0]) < 1e-9);
    assert.ok(Math.abs(split[7] - expected[1]) < 1e-9);
    assert.deepEqual(split.slice(0, 2), [insetMapPoint(from)[0] * 10, insetMapPoint(from)[1] * 7.4]);
    assert.deepEqual(split.slice(-2), base.slice(-2));
  }
});

test('Acts 5–6 keep every zone in its authored map without crowding or duplicate anchors', () => {
  for (const [act, count] of [[5, 18], [6, 8]] as const) {
    const zones = getGuideZones().filter((zone: any) => zone.act === act);
    assert.equal(zones.length, count);
    assert.ok(zones.every((zone: any) => zone.routeMapPosition?.length === 2));
    const points = Object.values(buildReleaseActPositions(zones)).map(insetMapPoint);
    assert.equal(points.length, count);
    for (const [index, point] of points.entries()) {
      assert.ok(point[0] >= 10 && point[0] <= 90 && point[1] >= 10 && point[1] <= 90);
      // At a 450px-wide canvas the closest anchors are at least 45px apart.
      for (const other of points.slice(index + 1)) {
        assert.ok(Math.hypot((point[0] - other[0]) * 4.5, (point[1] - other[1]) * 3.33) >= 45);
      }
    }
  }
});

test('Act 5 map retains guide transitions and shows both documented Den accesses as side links', () => {
  const zones = getGuideZones().filter((zone: any) => zone.act === 5);
  const edges = buildReleaseActConnections(5, zones);
  const edgeBetween = (from: string, to: string) => edges.find(edge =>
    (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from));
  assert.equal(edges.length, 18);
  assert.equal(edgeBetween('a5_den_of_pleasure', 'a5_fallen_estates')?.kind, 'side');
  assert.equal(edgeBetween('a5_den_of_pleasure', 'a5_undercroft')?.kind, 'side');
  assert.equal(edgeBetween('a5_grand_arena', 'a5_plaza_of_patrons')?.kind, 'side');
  assert.equal(edgeBetween('a5_blighted_crypt', 'a5_hallowed_tombs')?.kind, 'side');
  assert.equal(edgeBetween('a5_undercroft', 'a5_cradle_of_the_nine')?.kind, 'route');
  assert.equal(new Set(edges.map(edge => [edge.from, edge.to].sort().join(':'))).size, edges.length);
  const ids = new Set(zones.map((zone: any) => zone.id));
  assert.ok(edges.every(edge => ids.has(edge.from) && ids.has(edge.to)));
  assert.ok(!buildReleaseActConnections(5, zones.filter((zone: any) => zone.id !== 'a5_den_of_pleasure')).some(edge =>
    edge.from === 'a5_den_of_pleasure' || edge.to === 'a5_den_of_pleasure'));
});

test('Act 6 dreams are three distinct mandatory branches, with no order or endgame link invented', () => {
  const zones = getGuideZones().filter((zone: any) => zone.act === 6);
  const edges = buildReleaseActConnections(6, zones);
  assert.equal(edges.length, 7);
  const branches = edges.filter(edge => edge.kind === 'branch');
  assert.equal(branches.length, 3);
  const hub = 'a6_corrupted_expanse';
  assert.deepEqual(branches.map(edge => edge.from === hub ? edge.to : edge.from).sort(),
    ['a6_asalas_dream', 'a6_doryanis_dream', 'a6_tavakais_dream']);
  assert.ok(branches.every(edge => edge.from === hub || edge.to === hub));
  assert.ok(edges.some(edge => edge.from === hub && edge.to === 'a6_orianas_dream' && edge.kind === 'gate'));
  const ids = new Set(zones.map((zone: any) => zone.id));
  assert.ok(edges.every(edge => ids.has(edge.from) && ids.has(edge.to)));
});

test('Act 5 and Act 6 have separate local atlas artwork and use existing marker controls', () => {
  const component = readText('src/renderer/ActRouteMap.tsx');
  const css = readText('src/renderer/styles/50-act-route-atlas.css');
  for (const [act, style] of [[5, 'five'], [6, 'six']] as const) {
    assert.ok(component.includes('is-act-' + style));
    assert.ok(css.includes('is-act-' + style));
    assert.ok(css.includes('act' + act + '-campaign-schematic.svg'));
    const svg = readText('src/renderer/assets/act' + act + '-campaign-schematic.svg');
    assert.match(svg, /viewBox="0 0 1000 740"/);
    assert.doesNotMatch(svg, /<image\b|<script\b|<foreignObject\b|href=/i);
  }
});

test('Act 6 hub offers the dreams first and only previews Oriana conditionally after all three visits', () => {
  const dreams = ['a6_asalas_dream', 'a6_tavakais_dream', 'a6_doryanis_dream'];
  const ids = new Set([...dreams, 'a6_corrupted_expanse', 'a6_orianas_dream', 'a6_domain_of_the_beast', 'a6_nexus_of_nightmare']);
  for (const visited of [new Set<string>(), new Set(dreams)]) {
    const gate = resolveActSixDreamGate(visited, 'a6_corrupted_expanse');
    assert.equal(gate.gateConfirmed, false);
    assert.deepEqual(resolveAtlasRouteChoices('a6_corrupted_expanse', 'a6_orianas_dream', ids, gate),
      visited.size === 3 ? { kind: 'verify', nextIds: ['a6_orianas_dream'] } : { kind: 'dreams', nextIds: dreams });
  }
  for (const id of dreams) {
    assert.deepEqual(resolveAtlasRouteChoices(id, 'a6_corrupted_expanse', ids, resolveActSixDreamGate(new Set(), id)),
      { kind: 'single', nextIds: ['a6_corrupted_expanse'] });
  }
  for (const pastGate of ['a6_orianas_dream', 'a6_domain_of_the_beast', 'a6_nexus_of_nightmare']) {
    const gate = resolveActSixDreamGate(new Set([pastGate]), 'a6_corrupted_expanse');
    assert.equal(gate.gateConfirmed, true);
    assert.deepEqual(resolveAtlasRouteChoices('a6_corrupted_expanse', 'a6_orianas_dream', ids, gate),
      { kind: 'single', nextIds: ['a6_orianas_dream'] });
    assert.equal(resolveActSixDreamGate(new Set(), pastGate).gateConfirmed, true);
  }
});

test('Act 6 only accepts explicit rescue dialogue confirmations, never boss or inferred zone-leave confirmations', () => {
  const dreams = ['a6_asalas_dream', 'a6_tavakais_dream', 'a6_doryanis_dream'];
  const progress = (state: 'done' | 'likely_done', detectedBy: 'manual' | 'log' | 'zone_leave', task: 1 | 2) =>
    Object.fromEntries(dreams.map(id => [id, { itemStates: { [`${id}_task_${task}`]: { state, detectedBy, originalText: 'fixture', timestamp: '2026-12-17T00:00:00Z' } }, likelyDoneKeywords: [], lastVisitedAt: null }]));
  assert.equal(resolveActSixDreamGate(new Set(dreams), null, progress('done', 'manual', 1)).gateConfirmed, false);
  assert.equal(resolveActSixDreamGate(new Set(dreams), null, progress('likely_done', 'manual', 2)).gateConfirmed, false);
  assert.equal(resolveActSixDreamGate(new Set(dreams), null, progress('done', 'zone_leave', 2)).gateConfirmed, false);
  assert.equal(resolveActSixDreamGate(new Set(), null, progress('done', 'manual', 2)).gateConfirmed, true);
  assert.equal(resolveActSixDreamGate(new Set(), null, progress('done', 'log', 2)).gateConfirmed, true);
  const partial = progress('done', 'manual', 2);
  delete partial[dreams[2]];
  const gate = resolveActSixDreamGate(new Set(dreams), null, partial);
  assert.equal(gate.gateConfirmed, false);
  assert.deepEqual(gate.remainingDreamIds, [dreams[2]]);
});

test('Den of Pleasure offers both exits, the rest of Act 5 keeps its verified route', () => {
  const ids = new Set(['a5_den_of_pleasure', 'a5_fallen_estates', 'a5_undercroft', 'a5_cradle_of_the_nine']);
  const gate = resolveActSixDreamGate(new Set(), null);
  assert.deepEqual(resolveAtlasRouteChoices('a5_den_of_pleasure', 'a5_fallen_estates', ids, gate),
    { kind: 'return', nextIds: ['a5_fallen_estates', 'a5_undercroft'] });
  assert.deepEqual(resolveAtlasRouteChoices('a5_undercroft', 'a5_cradle_of_the_nine', ids, gate),
    { kind: 'single', nextIds: ['a5_cradle_of_the_nine'] });
});

test('updated Act 1–4 backgrounds are original local SVGs with no external asset requests', () => {
  for (const act of [1, 2, 3, 4]) {
    const svg = readText('src/renderer/assets/act' + act + '-campaign-schematic.svg');
    assert.match(svg, /viewBox="0 0 1000 740"/);
    assert.doesNotMatch(svg, /<image\b|<script\b|<foreignObject\b|href="(?!#)/i);
  }
});

test('reverse routes and return arrows share exactly one geometric path', () => {
  for (const [from, to] of [[[13, 77], [24, 67]], [[48, 84], [30, 81]], [[38, 15], [40, 54]], [[40, 15], [40, 54]], [[40, 54], [60, 54]]] as const) {
    const parse = (d: string) => d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    const forward = parse(buildRoutePath(from, to));
    const reverse = parse(buildRoutePath(to, from));
    assert.deepEqual(reverse, [...forward.slice(6, 8), ...forward.slice(4, 6), ...forward.slice(2, 4), ...forward.slice(0, 2)]);
  }
});

test('Act 5 main atlas path follows the verified guide sequence from harbour to the final square', () => {
  const edges = buildReleaseActConnections(5, getGuideZones().filter((zone: any) => zone.act === 5));
  const main = [
    'a5_oriath_harbour', 'a5_hideaway', 'a5_slums_of_theopolis', 'a5_cisterns',
    'a5_plaza_of_patrons', 'a5_eternal_pantheon', 'a5_hallowed_tombs', 'a5_gardens_of_cecilia',
    'a5_fallen_estates', 'a5_estate_of_high_templar', 'a5_undercroft', 'a5_cradle_of_the_nine',
    'a5_procession_hall', 'a5_noble_terraces', 'a5_square_of_the_saviour'
  ];
  const route = edges.filter(edge => edge.kind === 'route');
  assert.deepEqual(route.map(edge => [edge.from, edge.to]), main.slice(1).map((to, i) => [main[i], to]));
});

test('next marker arrows point in all four screen directions and the four diagonal quadrants', () => {
  const from = [50, 50] as const;
  assert.equal(getRouteArrowAngle(from, [70, 50]), 0);
  assert.equal(getRouteArrowAngle(from, [30, 50]), 180);
  assert.equal(getRouteArrowAngle(from, [50, 30]), -90);
  assert.equal(getRouteArrowAngle(from, [50, 70]), 90);
  const angle = getRouteArrowAngle(from, [70, 70])!;
  assert.ok(angle > 0 && angle < 90);
  assert.ok(Math.abs(getRouteArrowAngle(from, [70, 30])! + angle) < 1e-9);
  assert.ok(Math.abs(getRouteArrowAngle(from, [30, 70])! - (180 - angle)) < 1e-9);
  assert.ok(Math.abs(getRouteArrowAngle(from, [30, 30])! - (angle - 180)) < 1e-9);
  const start = insetMapPoint(from), end = insetMapPoint([70, 70]);
  assert.ok(Math.abs(angle - Math.atan2((end[1] - start[1]) * 7.4, (end[0] - start[0]) * 10) * 180 / Math.PI) < 1e-9);
});

test('reversing a transition reverses the arrow; missing or coincident points never imply east', () => {
  const from = [25, 70] as const, to = [65, 20] as const;
  const forward = getRouteArrowAngle(from, to)!;
  const reverse = getRouteArrowAngle(to, from)!;
  assert.ok(Math.abs(Math.abs(forward - reverse) - 180) < 1e-9);
  assert.equal(getRouteArrowAngle(from, from), null);
  assert.equal(getRouteArrowAngle(undefined, to), null);
  assert.equal(getRouteArrowAngle(from, undefined), null);
  assert.equal(getRouteArrowAngle(from, [NaN, 20]), null);
});

test('the atlas rotates only the next icon using the selected route origin', () => {
  const component = readText('src/renderer/ActRouteMap.tsx');
  assert.match(component, /getRouteArrowAngle\(directionFrom, originalPoint\)/);
  assert.match(component, /className="act-atlas-node-direction" style=\{\{ transform: `rotate\(\$\{nextArrowAngle\}deg\)` \}\}/);
  assert.match(component, /isCurrent \? <UiIcon name="compass" \/>/);
});
