import test from 'node:test';
import assert from 'node:assert/strict';
import { AVAILABLE_ZONE_LAYOUTS, findZoneLayout, ZONE_LAYOUTS } from '../src/renderer/zone-layout-data';
import { resolveLayoutView, validateLayout } from '../src/renderer/zone-layout-engine';
import { readJson } from './helpers/loadJson';
import type { GuideEntry } from '../src/shared/types';

test('CG-L04: all Act 1 cards in campaign order, exact names, no unsupported later acts', () => {
  const guide = readJson<{zones: GuideEntry[]}>('src/data/guide.json');
  const act1 = guide.zones.filter(z => z.act === 1);
  assert.deepEqual(AVAILABLE_ZONE_LAYOUTS.map(z => z.id),act1.map(z => z.id));
  for (const card of act1) {
    const z = findZoneLayout(card.id)!;
    assert.deepEqual(z.title,[card.zone_ru,card.zone_en]);
    assert.deepEqual(validateLayout(z),[],z.id);
    assert.notEqual(z.verification,'game-verified');
    assert.equal(resolveLayoutView(z,'','').variant,undefined);
  }
  for (const card of guide.zones.filter(z => z.act !== 1)) assert.equal(findZoneLayout(card.id),undefined);
});
test('CG-L04: physical exits are known zone IDs, not the suggested next goal or town portal', () => {
  const targets = (id: string) => findZoneLayout(id)!.physicalExits!.map(x=>x.zoneId);
  for (const z of ZONE_LAYOUTS) for (const e of z.physicalExits!) assert.deepEqual(e.label,findZoneLayout(e.zoneId)!.title);
  assert.deepEqual(targets('a1_mud_burrow'),['a1_clearfell']);
  assert.deepEqual(targets('a1_tomb_of_the_consort'),['a1_cemetery']);
  assert.deepEqual(targets('a1_mausoleum'),['a1_cemetery']);
  assert.deepEqual(targets('a1_freythorn'),['a1_hunting_grounds']);
  assert.deepEqual(targets('a1_ogham_manor'),['a1_manor_ramparts']);
});
test('CG-L04: uncertain spatial evidence stays non-spatial, hub and sequence do not fabricate geometry', () => {
  for (const id of ['a1_red_vale','a1_cemetery','a1_tomb_of_the_consort','a1_freythorn']) {
    const z = findZoneLayout(id)!;
    assert.equal(z.mode,'landmarks'); assert.equal(z.variants.length,0);
    assert.ok(z.steps?.length || z.landmarks?.length);
  }
  const river = findZoneLayout('a0_riverbank_miller')!;
  assert.equal(river.mode,'sequence'); assert.equal(river.steps?.length,3); assert.equal(river.variants.length,0);
  const hub = findZoneLayout('a1_clearfell_encampment')!;
  assert.equal(hub.mode,'hub'); assert.equal(hub.variants.length,0);
});
test('CG-L04: Clearfell and Mud Burrow support two manual schematic hypotheses each', () => {
  const clear = findZoneLayout('a1_clearfell')!;
  const [a,b] = clear.variants;
  assert.deepEqual([a.id,b.id],['camp-left','camp-right']);
  assert.equal(a.nodes.find(n=>n.kind==='boss'),undefined); // no invented Beira coordinates
  a.nodes.forEach((node,i) => assert.equal(node.x+b.nodes[i].x,320));
  const mud = findZoneLayout('a1_mud_burrow')!;
  assert.deepEqual(mud.variants.map(v=>v.id),['vertical','horizontal']);
  for (const z of [clear,mud]) for (const v of z.variants) {
    assert.equal(v.verification,'hypothesis');
    assert.equal(resolveLayoutView(z,'',v.id).variant,v);
  }
});
test('CG-L04: Ogham Manor has three explicit floors, no automatic floor or chapel placement', () => {
  const manor = findZoneLayout('a1_ogham_manor')!;
  assert.deepEqual(manor.pages?.map(p=>p.id),['floor-1','floor-2','floor-3']);
  assert.equal(manor.variants.length,0);
  assert.equal(resolveLayoutView(manor,'','left-to-right').variant,undefined);
  for (const p of manor.pages!) {
    assert.equal(resolveLayoutView(manor,p.id,'').variant,undefined);
    assert.deepEqual(resolveLayoutView(manor,p.id,'').hints,p.hints);
    for (const v of p.variants) assert.equal(resolveLayoutView(manor,p.id,v.id).variant,v);
  }
  assert.ok(manor.pages![0].variants.every(v=>v.nodes.every(n=>n.kind!=='boss')));
  assert.equal(resolveLayoutView(manor,'floor-3','left-to-right').variant,undefined);
  assert.equal(resolveLayoutView(manor,'floor-1','arena-search').variant,undefined);
});

test('CG-L04: Grim Tangle and Ogham Village offer partial search patterns, not fixed boss coordinates', () => {
  for (const id of ['a1_grim_tangle','a1_ogham_village']) {
    const z = findZoneLayout(id)!;
    assert.equal(z.mode,'pattern'); assert.equal(z.variants.length,2);
    assert.ok(z.landmarks?.length);
    for (const v of z.variants) {
      assert.equal(v.verification,'hypothesis');
      assert.ok(v.nodes.every(n=>n.kind !== 'boss'));
    }
  }
});
