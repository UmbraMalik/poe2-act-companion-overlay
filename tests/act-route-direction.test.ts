import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReleaseActConnections, buildReleaseActPositions, buildRoutePath, insetMapPoint, normalizedName, resolveRouteDirection } from '../src/renderer/act-route-direction';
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
  assert.ok(edges.some(edge => edge.from === hub && edge.to === 'a6_orianas_dream' && edge.kind === 'route'));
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
