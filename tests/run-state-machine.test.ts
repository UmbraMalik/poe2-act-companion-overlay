import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestAppInstance, applyAppLogLine } from './helpers/zoneTestUtils';
import { withMockedNow } from './helpers/timerTestUtils';

function enter(app: any, zone: string, now: number) {
  withMockedNow(now, () => applyAppLogLine(app, `[SCENE] Set Source [${zone}]`));
}
function started(): any {
  const app: any = createTestAppInstance();
  enter(app, 'Grelwood', 1000);
  withMockedNow(1000, () => app.startRunTimerNow());
  return app;
}

test('stale start and arm commands cannot overwrite active or paused runs', () => {
  const app = started();
  app.config = app.configStore.update({ runTimerSettings: {
    ...app.config.runTimerSettings, autoStart: true, autoStartMode: 'scheduled_time', leagueStartAt: 10000
  }});
  for (const status of ['running', 'paused']) {
    if (status === 'paused') withMockedNow(2500, () => app.pauseRunTimer());
    const before = structuredClone(app.config.runTimer);
    withMockedNow(3000, () => { app.startRunTimerNow(); app.armRunTimer(); });
    assert.deepEqual(app.config.runTimer, before);
    assert.equal(app.runTimerStartTimer, null);
  }
});

test('finished timer and its recorded zone history remain frozen on later zone changes', () => {
  const app = started();
  withMockedNow(4000, () => app.finishRunTimer());
  const before = structuredClone(app.config.runTimer);
  const history = structuredClone(app.config.zoneTimeHistory);
  assert.equal(history.length, 1);
  enter(app, 'The Red Vale', 5000);
  enter(app, 'Clearfell', 6000);
  assert.deepEqual(app.config.runTimer, before);
  assert.deepEqual(app.config.zoneTimeHistory, history);
});

test('pause and resume retain the original zone entry timestamp, excluding paused time', () => {
  const app = started();
  withMockedNow(3000, () => app.pauseRunTimer());
  withMockedNow(9000, () => app.resumeRunTimer());
  enter(app, 'The Red Vale', 10000);
  const entry = app.config.zoneTimeHistory[0];
  assert.equal(entry.enteredAt, 1000);
  assert.equal(entry.leftAt, 10000);
  assert.equal(entry.elapsedMs, 3000);
  assert.equal(app.config.runTimer.currentZoneStartedAt, 10000);
});

test('restoring a finished run does not count its already archived zone duration twice', () => {
  const app = started();
  withMockedNow(4000, () => app.finishRunTimer());
  withMockedNow(5000, () => app.saveCurrentRunToHistory('finished'));
  withMockedNow(6000, () => app.restoreSavedRun(app.config.runHistory[0].id));
  assert.equal(app.config.runTimer.currentZoneElapsedMs, 0);
  withMockedNow(7000, () => app.resumeRunTimer());
  enter(app, 'The Red Vale', 9000);
  assert.deepEqual(app.config.zoneTimeHistory.map((item: any) => item.elapsedMs), [3000, 2000]);
  assert.equal(app.getRunTimerDisplayElapsedMs(9000), 5000);
});

test('profile switch and mixed marker persist together, even if a later operation fails', () => {
  const app = started();
  const oldProfile = app.config.campaignProfile;
  const newProfile = oldProfile === 'release-1.0' ? 'legacy-0.5' : 'release-1.0';
  const before = structuredClone(app.config.runTimer);
  const next = app.configStore.updateSettings({ campaignProfile: newProfile });
  const reloaded = app.configStore.load();
  assert.equal(next.campaignProfile, newProfile);
  assert.equal(reloaded.campaignProfile, newProfile);
  assert.deepEqual(reloaded.runTimer, { ...before, mixedCampaignProfiles: true });
  assert.equal(reloaded.lastRunSummary, null);
});

test('invalid future or non-finite start anchors cannot create a running timer', () => {
  const app: any = createTestAppInstance();
  withMockedNow(1000, () => {
    for (const anchor of [NaN, Infinity, -1, 1001]) app.startRunTimerFromAnchor(anchor);
  });
  assert.equal(app.config.runTimer.status, 'not_started');
});

test('restoring another run archives the outgoing one without copying its rewards into the restored save', () => {
  const app = started();
  app.config = app.configStore.update({ currentLevel: 10 });
  withMockedNow(3000, () => app.saveCurrentRunToHistory('old'));
  const old = app.config.runHistory[0];
  withMockedNow(4000, () => app.resetRunTimer());
  withMockedNow(5000, () => app.startRunTimerNow());
  app.config = app.configStore.update({ currentLevel: 21 });
  withMockedNow(8000, () => app.restoreSavedRun(old.id));
  assert.equal(app.config.runHistory.length, 2);
  assert.equal(app.config.runHistory[0].progress.currentLevel, 21);
  assert.equal(app.config.runHistory[0].totalElapsedMs, 3000);
  assert.equal(app.config.currentLevel, 10);
  assert.equal(app.config.runTimer.status, 'paused');
  assert.equal(app.config.runTimer.elapsedMs, 2000);
});

test('legacy timer-only archives do not inherit another character’s progress or scene', () => {
  const app = started();
  withMockedNow(3000, () => app.saveCurrentRunToHistory('legacy'));
  const { progress: _progress, ...legacy } = app.config.runHistory[0];
  app.config = app.configStore.update({ runHistory: [legacy], currentLevel: 30 });
  withMockedNow(5000, () => app.restoreSavedRun(legacy.id));
  assert.equal(app.config.runHistory[0].progress.currentLevel, 30);
  assert.equal(app.config.currentLevel, null);
  assert.deepEqual(app.config.zoneProgress, {});
  assert.deepEqual(app.config.visitedZones, []);
  assert.deepEqual(app.config.campaignBonusProgress, {});
  assert.equal(app.currentZone.guide, null);
  assert.equal(app.runtime.lastGameplayAct, legacy.currentAct);
  assert.equal(app.config.runTimer.currentZoneElapsedMs, 0);
  assert.equal(app.config.runTimer.elapsedMs, 2000);
});

test('quit confirmation keeps the application open if timer persistence fails', async () => {
  const app = started();
  app.showCustomQuitConfirmation = async () => 'close_and_save';
  app.pauseRunTimerForQuit = () => { throw new Error('disk full'); };
  let warnings = 0;
  app.showMessageBoxSafe = async () => { warnings++; return { response: 0 }; };
  const electron = require('electron');
  const originalQuit = electron.app.quit;
  let quitCalls = 0;
  electron.app.quit = () => { quitCalls++; };
  try {
    await app.confirmQuitWhileRunTimerIsRunning();
    assert.equal(warnings, 1);
    assert.equal(quitCalls, 0);
    assert.equal(app.isQuittingConfirmed, false);
    assert.equal(app.config.runTimer.status, 'running');
  } finally {
    electron.app.quit = originalQuit;
  }
});
