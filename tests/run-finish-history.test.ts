import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestAppInstance, applyAppLogLine } from './helpers/zoneTestUtils';
import { withMockedNow } from './helpers/timerTestUtils';
import { getConfirmedActSplits, isComparableSavedRun } from '../src/shared/run-completion';
import { getRunPaceSnapshot } from '../src/renderer/run-pace';

function enter(app: any, zone: string, now: number) {
  withMockedNow(now, () => applyAppLogLine(app, `[SCENE] Set Source [${zone}]`));
}
function started(): any {
  const app: any = createTestAppInstance();
  enter(app, 'Grelwood', 1000);
  withMockedNow(1000, () => app.startRunTimerNow());
  return app;
}

test('manual Finish archives timer, final zone and progress in the same config commit', () => {
  const app = started();
  enter(app, 'The Red Vale', 3000);
  app.config = app.configStore.update({ currentLevel: 12 });
  const update = app.configStore.update.bind(app.configStore);
  const writes: any[] = [];
  app.configStore.update = (patch: any) => { writes.push(patch); return update(patch); };
  withMockedNow(6000, () => app.finishRunTimer());
  assert.equal(writes.length, 1);
  assert.equal(writes[0].runTimer.status, 'finished');
  assert.equal(writes[0].runHistory.length, 1);
  const entry = app.config.runHistory[0];
  assert.equal(entry.status, 'finished');
  assert.equal(entry.runTimer.finishReason, 'manual');
  assert.equal(entry.runTimer.finishedAt, 6000);
  assert.equal(entry.totalElapsedMs, 5000);
  assert.deepEqual(entry.zoneTimeHistory.map((z: any) => z.elapsedMs), [2000, 3000]);
  assert.deepEqual(entry.zoneTimeHistory, app.config.zoneTimeHistory);
  assert.deepEqual(entry.actSplits, app.config.runTimer.actSplits);
  assert.deepEqual(entry.longestZones, app.config.lastRunSummary.longestZones);
  assert.equal(entry.progress.currentLevel, 12);
  assert.deepEqual(entry.progress.visitedZones, app.config.visitedZones);
  assert.deepEqual(entry.progress.campaignBonusProgress, app.config.campaignBonusProgress);
  assert.equal(isComparableSavedRun(entry), false);
  assert.equal(app.config.lastRunSummary.isNewPb, false);
  assert.deepEqual(app.configStore.load().runHistory, [entry]);
});

test('Finish on pause excludes paused time; starting a new timer cannot erase the saved run', () => {
  const app = started();
  withMockedNow(4000, () => app.pauseRunTimer());
  withMockedNow(9000, () => app.finishRunTimer());
  const saved = structuredClone(app.config.runHistory[0]);
  assert.equal(saved.totalElapsedMs, 3000);
  assert.equal(saved.zoneTimeHistory[0].elapsedMs, 3000);
  assert.equal(saved.runTimer.pauseCount, 1);
  withMockedNow(10000, () => app.resumeRunTimer());
  assert.equal(app.config.runTimer.status, 'finished');
  withMockedNow(11000, () => app.startRunTimerNow());
  assert.equal(app.config.runTimer.status, 'running');
  assert.equal(app.config.runTimer.elapsedMs, 0);
  assert.deepEqual(app.config.runHistory, [saved]);
  withMockedNow(12000, () => app.pauseRunTimer());
  assert.deepEqual(app.configStore.load().runHistory, [saved]);
});

test('repeated Finish and manual Save reuse the same immutable finished entry', () => {
  const app = started();
  withMockedNow(4000, () => app.finishRunTimer());
  const saved = structuredClone(app.config.runHistory[0]);
  withMockedNow(5000, () => app.finishRunTimer());
  assert.deepEqual(app.config.runHistory, [saved]);
  enter(app, 'The Red Vale', 6000);
  withMockedNow(7000, () => app.saveCurrentRunToHistory('Practice run'));
  assert.deepEqual(app.config.runHistory, [{ ...saved, label: 'Practice run', recoveryProgress: { ...saved.progress, lastZoneName: app.config.lastZoneName, visitedZones: app.config.visitedZones, zoneProgress: app.config.zoneProgress } }]);
  withMockedNow(8000, () => app.restoreSavedRun(saved.id));
  assert.equal(app.config.runHistory.length, 1);
  assert.equal(app.config.runTimer.status, 'paused');
  assert.equal(app.config.runTimer.elapsedMs, 3000);
  assert.deepEqual(app.config.runTimer.actSplits, getConfirmedActSplits(saved.runTimer));
});

test('failed Finish does not clear or partially persist the active run; retry includes the final zone', () => {
  const app = started();
  const before = structuredClone(app.config);
  const update = app.configStore.update.bind(app.configStore);
  app.configStore.update = () => { throw new Error('disk full'); };
  assert.throws(() => withMockedNow(4000, () => app.finishRunTimer()), /disk full/);
  assert.deepEqual(app.config, before);
  assert.deepEqual(app.configStore.get(), before);
  app.configStore.update = update;
  withMockedNow(6000, () => app.finishRunTimer());
  assert.equal(app.config.runHistory.length, 1);
  assert.equal(app.config.runHistory[0].totalElapsedMs, 5000);
  assert.equal(app.config.runHistory[0].zoneTimeHistory[0].elapsedMs, 5000);
});

test('a manually finished practice run is available as a checkpoint reference on the next run', () => {
  const app = started();
  enter(app, 'The Red Vale', 3000);
  const zoneId = app.currentZone.guide.id;
  withMockedNow(6000, () => app.finishRunTimer());
  withMockedNow(7000, () => app.startRunTimerNow());
  const pace = getRunPaceSnapshot({
    runHistory: app.config.runHistory, campaignProfile: 'release-1.0',
    currentRunStartedAt: app.config.runTimer.startedAt, zoneId,
    currentZoneEntryElapsedMs: 2500, currentRunElapsedMs: 2500, currentAct: 1, currentActElapsedMs: 2500,
    targetRunTimeMs: null, timerStatus: 'running'
  });
  assert.equal(pace.referenceRun?.id, app.config.runHistory[0].id);
  assert.equal(pace.referenceCheckpointMs, 2000);
  assert.equal(pace.checkpointDeltaMs, 500);
  assert.equal(pace.projectedFinishMs, null);
});
