import test from 'node:test';
import assert from 'node:assert/strict';
import { AVAILABLE_ZONE_LAYOUTS, ZONE_LAYOUTS, findZoneLayout } from '../src/renderer/zone-layout-data';
import { edgeGeometry, layoutLabel, mirrorVariant, resolveLayoutView, validateLayout, validateVariant, LAYOUT_WIDTH, LAYOUT_HEIGHT, NODE_META, NODE_KINDS, type LayoutVariant, type ZoneLayout } from '../src/renderer/zone-layout-engine';
import { readText } from './helpers/loadJson';
const pilot = findZoneLayout('a1_mausoleum')!;
const base = pilot.variants[0];
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

test('CG-L02: all Act 1 layouts validate, schematic hypotheses remain unverified', () => {
  assert.equal(AVAILABLE_ZONE_LAYOUTS.length, 16);
  assert.equal(ZONE_LAYOUTS.flatMap(z => [...z.variants,...(z.pages ?? []).flatMap(p => p.variants)]).length, 19);
  for (const z of ZONE_LAYOUTS) {
    assert.deepEqual(validateLayout(z), [], z.id);
    assert.equal(z.gameVersion,'0.5.5');
    assert.notEqual(z.verification,'game-verified');
    for (const v of [...z.variants,...(z.pages ?? []).flatMap(p => p.variants)]) assert.equal(v.verification,'hypothesis');
  }
  for (const k of NODE_KINDS) assert.ok(NODE_META[k].label.every(Boolean) && NODE_META[k].symbol);
});
test('CG-L02: rejects invalid, duplicate, disconnected or zero-length schematic edges', () => {
  for (const mutate of [
    (v: LayoutVariant) => { v.edges.push([0,99]); },
    (v: LayoutVariant) => { v.edges.push([1,0]); },
    (v: LayoutVariant) => { v.edges.push([1,1]); },
    (v: LayoutVariant) => { v.edges = [[0,1]]; },
    (v: LayoutVariant) => { v.nodes[1].x = v.nodes[0].x; v.nodes[1].y = v.nodes[0].y; },
    (v: LayoutVariant) => { v.nodes[0].x = Infinity; },
    (v: LayoutVariant) => { v.nodes[0].y = -1; },
    (v: LayoutVariant) => { v.nodes[0].label = ['','Entrance']; },
    (v: LayoutVariant) => { v.nodes[0].kind = 'reward'; }
  ]) { const broken = copy(base); mutate(broken); assert.ok(validateVariant(broken).length); }
  const broken = copy(pilot); broken.variants[0].edges.push([99,0]);
  assert.equal(resolveLayoutView(broken,'',base.id).variant,undefined);
});
test('CG-L02: rejects missing evidence, duplicate variants, invalid pages and exits', () => {
  for (const mutate of [
    (z: ZoneLayout) => { z.sources = []; },
    (z: ZoneLayout) => { z.sources = ['javascript:alert(1)']; },
    (z: ZoneLayout) => { z.variants.push(z.variants[0]); },
    (z: ZoneLayout) => { z.hints = []; },
    (z: ZoneLayout) => { z.pages = [{id:'floor',name:['Этаж','Floor'],hints:z.hints,variants:[]}]; },
    (z: ZoneLayout) => { z.physicalExits = [{zoneId:z.id,label:z.title}]; },
    (z: ZoneLayout) => { z.mode = 'sequence'; }
  ]) { const z = copy(pilot); mutate(z); assert.ok(validateLayout(z).length); }
});
test('CG-L02: direction arrows point towards target, lines stop outside nodes', () => {
  for (const b of [{x:100,y:0},{x:-100,y:0},{x:0,y:100},{x:0,y:-100},{x:80,y:-80}]) {
    const a = {x:0,y:0}; const g = edgeGeometry(a,b)!;
    assert.ok(g.arrow);
    const [tail,tip] = g.arrow;
    assert.ok((tip.x-tail.x)*b.x+(tip.y-tail.y)*b.y > 0);
    assert.ok(Math.abs(Math.hypot(g.start.x,g.start.y)-11) < 1e-8);
    assert.ok(Math.abs(Math.hypot(g.end.x-b.x,g.end.y-b.y)-11) < 1e-8);
  }
  assert.equal(edgeGeometry({x:0,y:0},{x:0,y:0}),null);
  assert.equal(edgeGeometry({x:0,y:0},{x:25,y:0})?.arrow,null);
});
test('CG-L02: mirrored ramparts preserve topology and do not mutate original coordinates', () => {
  const [left,right] = findZoneLayout('a1_manor_ramparts')!.variants;
  assert.deepEqual(right.edges,left.edges);
  left.nodes.forEach((n,i) => { assert.equal(right.nodes[i].x,LAYOUT_WIDTH-n.x); assert.equal(right.nodes[i].y,n.y); assert.equal(right.nodes[i].kind,n.kind); });
  const before = copy(left); const mirrored = mirrorVariant(left,{id:'copy',name:left.name,hint:left.hint});
  mirrored.nodes[0].x = 3; mirrored.edges[0][0] = 2;
  assert.deepEqual(left,before);
});
test('CG-L02: every Act 1 label wraps within SVG bounds in both languages', () => {
  for (const z of ZONE_LAYOUTS) for (const v of [...z.variants,...(z.pages ?? []).flatMap(p => p.variants)]) for (const n of v.nodes) for (const lang of [0,1] as const) {
    const l = layoutLabel(n,lang);
    assert.ok(l.lines.length && l.lines.every(s => s.length <= 18));
    assert.ok(l.y >= 5 && l.y+(l.lines.length-1)*12 <= LAYOUT_HEIGHT-5);
    const w = Math.max(...l.lines.map(s=>s.length))*3.6;
    assert.ok(l.x-w >= 5-1e-8 && l.x+w <= LAYOUT_WIDTH-5+1e-8);
  }
});
test('CG-L02: unknown mode never guesses generation or floor, and floor switches cannot select a stale variant', () => {
  assert.equal(resolveLayoutView(pilot,'','').variant,undefined);
  assert.equal(resolveLayoutView(pilot,'','nonexistent').variant,undefined);
  assert.equal(resolveLayoutView(pilot,'',base.id).variant,base);
  const paged: ZoneLayout = {...pilot, variants: [], pages: [
    {id:'one',name:['Первый','First'],hints:pilot.hints,variants:[base]},
    {id:'two',name:['Второй','Second'],hints:[['Лестница','Stairs']],variants:[pilot.variants[1]]}
  ]};
  assert.deepEqual(validateLayout(paged),[]);
  assert.equal(resolveLayoutView(paged,'',base.id).variant,undefined);
  assert.equal(resolveLayoutView(paged,'one',base.id).variant,base);
  assert.equal(resolveLayoutView(paged,'two',base.id).variant,undefined);
  assert.deepEqual(resolveLayoutView(paged,'two','').hints,[['Лестница','Stairs']]);
});
test('CG-L02: landmarks remain non-spatial and no guessed variants are introduced', () => {
  for (const id of ['a1_grelwood','a1_hunting_grounds']) {
    const z = findZoneLayout(id)!;
    assert.equal(z.mode,'landmarks'); assert.equal(z.landmarks?.length,3); assert.equal(z.variants.length,0);
    assert.equal(resolveLayoutView(z,'','').variant,undefined);
  }
  const page = readText('src/renderer/pages/ZoneLayoutPage.tsx');
  assert.match(page,/setPageId\(e.target.value\);setVariantId\(''\)/);
  assert.match(page,/Layout differs — return to landmarks/);
  assert.match(page,/Not verified for 1.0/);
});
