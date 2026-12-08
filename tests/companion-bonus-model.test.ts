import test from 'node:test';
import assert from 'node:assert/strict';
import { getCampaignBonuses } from './helpers/bonusTestUtils';
import { ANCIENT_VOWS_ID, buildCompanionBonusModel, matchesBonusFilter } from '../src/renderer/companion-bonus-model';
import type { CampaignBonusProgress } from '../src/shared/types';

const bonuses = getCampaignBonuses();
const beira = 'act1_clearfell_beira_cold_res';
const mark = (selectedChoice?: string): CampaignBonusProgress => ({ state: 'done', timestamp: '2026-12-06T00:00:00Z', detectedBy: 'manual', selectedChoice });

test('release groups six provisional rewards under Acts 5–6 without duplicating them', () => {
  const model = buildCompanionBonusModel(bonuses, {}, 'release-1.0', new Set(), null);
  assert.deepEqual(model.groups.map(g => g.key), ['1','2','3','4','5-6']);
  assert.equal(model.groups[4].items.length, 6);
  assert.equal(model.totals.total, 31);
  assert.equal(model.totals.total, model.rows.length);
  assert.equal(model.passiveTarget, 24);
  assert.equal(model.spiritTarget, 100);
  const id = model.groups[4].items[0].bonus.id;
  const marked = buildCompanionBonusModel(bonuses, {[id]:mark()}, 'release-1.0', new Set(), null);
  assert.equal(marked.groups[4].done, 1);
  assert.equal(marked.totals.done, 1);
  assert.ok(model.groups[4].items.every(row => !row.bonus.zoneId && row.bonus.eventRules.length === 0));
  const oldZone = 'i_final_wolvenholt';
  assert.equal(buildCompanionBonusModel(bonuses, {}, 'release-1.0', new Set([oldZone]), null).reviewCount, 0);
  const legacy = buildCompanionBonusModel(bonuses, {}, 'legacy-0.5', new Set(), null);
  assert.deepEqual(legacy.groups.map(g => g.key), ['1','2','3','4','interlude']);
  assert.equal(legacy.passiveTarget, 24);
  assert.equal(legacy.spiritTarget, 100);
});
test('only visited noncurrent unmarked bonus zones are review candidates', () => {
  const model = buildCompanionBonusModel(bonuses, {}, 'release-1.0', new Set(['a1_clearfell']), null);
  assert.equal(model.reviewCount, 1);
  const row = model.rows.find(r => r.bonus.id === beira)!;
  assert.equal(matchesBonusFilter(row,'review'), true);
  assert.equal(matchesBonusFilter(row,'attention'), true);
  assert.equal(matchesBonusFilter(row,'done'), false);
  assert.equal(buildCompanionBonusModel(bonuses, {}, 'release-1.0', new Set(['a1_clearfell']), 'a1_clearfell').reviewCount, 0);
  assert.equal(buildCompanionBonusModel(bonuses, {[beira]:mark()}, 'release-1.0', new Set(['a1_clearfell']), null).reviewCount, 0);
});
test('Ancient Vows shared slot counts with mark even without a selected choice', () => {
  const build = (p: Record<string, CampaignBonusProgress>) => buildCompanionBonusModel(bonuses,p,'release-1.0',new Set(),null);
  assert.equal(build({}).charmSlots, 0);
  const unknown = build({[ANCIENT_VOWS_ID]: mark()});
  assert.equal(unknown.charmSlots, 1);
  assert.equal(unknown.choiceCount, 1);
  assert.equal(matchesBonusFilter(unknown.rows.find(r => r.bonus.id === ANCIENT_VOWS_ID)!, 'choice'), true);
  const confirmed = build({[ANCIENT_VOWS_ID]: mark('charm_duration')});
  assert.equal(confirmed.charmSlots, 1);
  assert.equal(confirmed.choiceCount, 0);
});
test('unknown choices do not add unconfirmed resistance or attributes', () => {
  const id = 'act4_halls_dead_fire_choice';
  const build = (value?: string) => buildCompanionBonusModel(bonuses,{[id]:mark(value)},'release-1.0',new Set(),null);
  assert.equal(build().totals.fireResistance, 0);
  assert.equal(build('fire_resistance').totals.fireResistance, 5);
  assert.equal(build('strength').totals.strength, 5);
  assert.equal(build('strength').totals.fireResistance, 0);
});
