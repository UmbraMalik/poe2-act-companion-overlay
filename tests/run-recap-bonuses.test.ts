import test from 'node:test';
import assert from 'node:assert/strict';
import { getCampaignBonuses } from './helpers/bonusTestUtils';
import { readText } from './test-utils';
import { buildRunRecapBonusModel } from '../src/renderer/companion-bonus-model';
import { isCampaignBonusInProfile, isProvisionalCampaignBonus } from '../src/shared/campaign-profile';
import type { CampaignBonusProgress } from '../src/shared/types';

const bonuses = getCampaignBonuses();
const profile = 'release-1.0';
const beira = 'act1_clearfell_beira_cold_res';
const vows = 'act2_valley_titans_ancient_vows_choice';
const mark = (detectedBy: CampaignBonusProgress['detectedBy'], selectedChoice?: string): CampaignBonusProgress => ({
  state: 'done', timestamp: '2026-12-10T00:00:00Z', detectedBy, selectedChoice
});

test('recap lists only active profile bonus definitions, exactly once', () => {
  const expected = bonuses.filter(b => isCampaignBonusInProfile(b, profile));
  const model = buildRunRecapBonusModel(bonuses, {}, profile);
  assert.equal(model.marked.length, 0);
  assert.deepEqual(model.review.map(r => r.bonus.id), expected.map(b => b.id));
  assert.equal(new Set(model.review.map(r => r.bonus.id)).size, expected.length);
  assert.equal(model.review.filter(r => isProvisionalCampaignBonus(r.bonus, profile)).length, 6);
});

test('recap respects saved log/manual marks and ignores unrelated checklist keys', () => {
  const manual = 'act1_freythorn_king_mists_spirit';
  const progress = { [beira]: mark('log'), [manual]: mark('manual'), 'a1_grelwood::task': mark('manual') };
  const model = buildRunRecapBonusModel(bonuses, progress, profile);
  assert.deepEqual(model.marked.map(r => r.bonus.id), [beira, manual]);
  assert.ok(!model.review.some(r => r.bonus.id === beira || r.bonus.id === manual));
  assert.equal(model.marked.length + model.review.length, bonuses.filter(b => isCampaignBonusInProfile(b, profile)).length);
  assert.equal(buildRunRecapBonusModel(bonuses, {}, profile).marked.length, 0);
});

test('a marked choice stays in review until a valid option is recorded', () => {
  for (const choice of [undefined, 'not-a-real-choice']) {
    const model = buildRunRecapBonusModel(bonuses, { [vows]: mark('manual', choice) }, profile);
    assert.ok(model.review.find(r => r.bonus.id === vows)?.choicePending);
    assert.ok(!model.marked.some(r => r.bonus.id === vows));
  }
  const model = buildRunRecapBonusModel(bonuses, { [vows]: mark('manual', 'charm_duration') }, profile);
  assert.equal(model.marked.find(r => r.bonus.id === vows)?.selected?.value, 'charm_duration');
  assert.ok(!model.review.some(r => r.bonus.id === vows));
});

test('recap keeps provisional and out-of-profile rewards distinct and handles missing data', () => {
  const provisional = bonuses.find(b => isProvisionalCampaignBonus(b, profile))!;
  assert.ok(provisional);
  const unrelated = { ...bonuses[0], id: 'legacy-only-test', act: 'interlude' as const };
  const model = buildRunRecapBonusModel([...bonuses, unrelated], {
    [provisional.id]: mark('manual'), [unrelated.id]: mark('manual')
  }, profile);
  assert.ok(model.marked.some(r => r.bonus.id === provisional.id));
  assert.ok(![...model.marked, ...model.review].some(r => r.bonus.id === unrelated.id));
  assert.deepEqual(buildRunRecapBonusModel([], {}, profile), { marked: [], review: [] });
});

test('finished recap renders bonus state, localized titles and a link to the Bonuses tab, not checklist evidence', () => {
  const source = readText('src/renderer/pages/CompanionPage.tsx');
  const block = source.slice(source.indexOf('function renderFinishedResults('), source.indexOf('export function CompanionPage('));
  assert.match(block, /buildRunRecapBonusModel\(bonuses, bonusProgress, profile\)/);
  assert.match(block, /getCampaignBonusView\(bonus, language, names\)/);
  assert.match(block, /isProvisionalCampaignBonus\(bonus, profile\)/);
  assert.match(block, /onClick=\{onOpenBonuses\}/);
  assert.match(source, /snapshot\.campaignBonuses, config\.campaignBonusProgress, campaignProfile, \(\) => selectTab\('bonuses'\), names/);
  assert.doesNotMatch(block, /unfinishedChecklistItems|missedRequiredRewards|buildChecklistDefinition/);
});
