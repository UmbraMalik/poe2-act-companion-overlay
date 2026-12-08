import test from 'node:test';
import assert from 'node:assert/strict';
import { getRouteOverviewForAct } from '../src/renderer/companion-helpers';
import { FINAL_INTERLUDE_BONUS_ID, INTERLUDE_BRANCH_COMPLETION_RULES, POST_INTERLUDES_REWARD_CHECKLIST_ITEM_ID } from '../src/shared/interlude-completion';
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
  assert.equal(snapshot.guideEntries.length, 70);
  assert.ok(snapshot.guideEntries.every(guide => typeof guide.act === 'number' && guide.act <= 4));
  assert.deepEqual(getRouteOverviewForAct(snapshot, 5), []);
  assert.deepEqual(getRouteOverviewForAct(snapshot, 6), []);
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
