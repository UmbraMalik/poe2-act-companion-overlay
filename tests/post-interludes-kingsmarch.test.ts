import test from 'node:test';
import assert from 'node:assert/strict';
import { getRouteOverviewForAct } from '../src/renderer/companion-helpers';
const FINAL_INTERLUDE_BONUS_ID = 'int3_final_zolin_zelina_weapon_points';
const POST_INTERLUDES_REWARD_CHECKLIST_ITEM_ID = 'post_interludes_kingsmarch_task_2';
const INTERLUDE_BRANCH_COMPLETION_RULES = [
  { guideId: 'i2_kima_reservoir', completionChecklistItemId: 'i2_kima_reservoir_task_2' },
  { guideId: 'interlude_cuachic_vault', completionChecklistItemId: 'interlude_cuachic_vault_task_2' },
  { guideId: 'i_final_holten_estate', completionChecklistItemId: 'i_final_holten_estate_task_3' }
];
import { applyAppLogLine, createTestAppInstance } from './helpers/zoneTestUtils';
import { invokeIpcHandler, resetElectronMockState } from './helpers/electron-mock';
import type { AppSnapshot } from '../src/shared/types';

const retiredId = 'post_interludes_kingsmarch';
const enterKingsmarch = (app: ReturnType<typeof createTestAppInstance>) => applyAppLogLine(app, '[SCENE] Set Source [Kingsmarch]');

function assertOrdinary(snapshot: AppSnapshot) {
  assert.equal(snapshot.currentGuideEntry?.id, 'a4_kingsmarch');
  assert.equal(snapshot.currentGuideEntry?.act, 4);
  assert.equal(snapshot.currentGuideEntry?.next_zone_ru, 'Остров Вакапану');
}

test('release snapshot and route omit all retired interlude cards', () => {
  const app = createTestAppInstance();
  const snapshot: AppSnapshot = app.getSnapshot();
  assert.equal(snapshot.config.campaignProfile, 'release-1.0');
  assert.equal(snapshot.guideEntries.length, 96);
  assert.ok(snapshot.guideEntries.every(guide => typeof guide.act === 'number' && guide.act <= 6));
  assert.equal(getRouteOverviewForAct(snapshot, 5).length, 18);
  assert.equal(getRouteOverviewForAct(snapshot, 6).length, 8);
});

test('retired finale cannot be selected in developer simulation; ordinary Kingsmarch still works', async () => {
  const app = createTestAppInstance();
  resetElectronMockState(); app.registerIpc();
  assertOrdinary(await invokeIpcHandler<AppSnapshot>('app:simulate-zone', 'a4_kingsmarch'));
  assertOrdinary(await invokeIpcHandler<AppSnapshot>('app:simulate-zone', retiredId));
});

test('even stale completed branch progress cannot select the old finale in 1.0', () => {
  const app: any = createTestAppInstance();
  app.config = app.configStore.update({zoneProgress: Object.fromEntries(INTERLUDE_BRANCH_COMPLETION_RULES.map(rule => [rule.guideId, {itemStates: {[rule.completionChecklistItemId]: {state: 'done', detectedBy: 'manual', timestamp: '2026-07-13T12:00:00Z', originalText: 'old'}}, likelyDoneKeywords: [], lastVisitedAt: null}]))});
  app.runtime.lastGameplayAct = 5;
  enterKingsmarch(app);
  assertOrdinary(app.getSnapshot());
});

test('provisional final bonus remains manual and does not recreate retired checklist progress', () => {
  const app: any = createTestAppInstance();
  assert.equal(app.setCampaignBonusDone(FINAL_INTERLUDE_BONUS_ID, 'manual'), true);
  assert.equal(app.config.campaignBonusProgress[FINAL_INTERLUDE_BONUS_ID]?.state, 'done');
  assert.equal(app.config.zoneProgress[retiredId]?.itemStates[POST_INTERLUDES_REWARD_CHECKLIST_ITEM_ID], undefined);
  app.loadGuide(); enterKingsmarch(app);
  assertOrdinary(app.getSnapshot());
});
