import test from 'node:test';
import assert from 'node:assert/strict';
import { NewRunDetector } from '../src/main/new-run-detector';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { makeRunTimer } from './helpers/timerTestUtils';
import type { ExtractedZoneMatch } from '../src/main/services/guide-service';

// Minimal excerpt of an observed live character-login sequence (no personal data).
const LOGIN = '2026/12/06 16:42:27 19806015 2d8e653d [DEBUG Client 32256] Got Instance Details from login server';
const GENERATE = '2026/12/06 16:42:28 19807140 2caa22f9 [DEBUG Client 32256] Generating level 1 area "G1_1" with seed 2286720223';
const RIVER_RU = '2026/12/06 16:42:28 19807296 7fbd1225 [INFO Client 32256] [SCENE] Set Source [Берег реки]';
const RIVER_EN = '[SCENE] Set Source [Riverbank]';
const OTHER = 'Generating level 65 area "HideoutTwisted" with seed 1';

function feed(app: any, lines: string[], source: 'append' | 'bootstrap' = 'append') {
  for (const line of lines) app.handleIncomingLogLine(line, source, app.extractZoneMatchFromLogLine(line));
}
function setup() {
  const app: any = createTestAppInstance();
  const now = Date.now();
  app.config = app.configStore.update({
    currentLevel: 30,
    runTimer: makeRunTimer({ status: 'running', startedAt: now - 60_000, resumedAt: now - 60_000 }),
    bestRunsByProfile: { 'release-1.0': { totalElapsedMs: 1000, finishedAt: now, actSplits: [] } },
    campaignBonusProgress: { 'test-bonus': { state: 'done', detectedBy: 'manual', timestamp: new Date(now).toISOString() } },
    levelRemindersState: { shown: ['old-reminder'], dismissed: [], activeLevelReminderId: null },
  });
  feed(app, ['Generating level 5 area "G1_4" with seed 1', '[SCENE] Set Source [Clearfell]']);
  let resolve!: (value: { response: number }) => void;
  let count = 0;
  let options: any;
  app.showNewRunConfirmation = (details: any, signal: AbortSignal) => {
    count++;
    options = { details, signal };
    return new Promise<{ response: number }>(r => { resolve = r; });
  };
  app.showMessageBoxSafe = async () => { count++; return { response: 1 }; };
  return { app, get count() { return count; }, get options() { return options; }, respond: (response: number) => resolve({ response }) };
}
const settle = () => new Promise<void>(r => setImmediate(r));

test('live RU entry saves old timer before reset, keeps history and starts at Riverbank', async () => {
  const t = setup();
  const { app } = t;
  app.saveCurrentRunToHistory('earlier save');
  const earlierId = app.config.runHistory[0].id;
  const oldStartedAt = app.config.runTimer.startedAt;
  const priorBest = app.config.bestRunsByProfile;
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  assert.equal(t.count, 1);
  assert.ok(t.options.details.elapsedMs >= 60_000);
  assert.equal(t.options.signal.aborted, false);
  assert.equal(app.config.currentLevel, 30);
  assert.equal(app.config.runTimer.startedAt, oldStartedAt);
  assert.notEqual(app.currentZone.guide?.id, 'a0_riverbank_miller');
  const previousZoneIds = Object.keys(app.config.zoneProgress);
  const previousProgress = app.config.zoneProgress;
  const previousBonuses = app.config.campaignBonusProgress;
  const previousReminders = app.config.levelRemindersState;
  t.respond(0);
  await settle();
  assert.equal(app.config.runHistory.length, 2);
  assert.equal(app.config.runHistory[1].id, earlierId);
  assert.equal(app.config.runHistory[0].runTimer.startedAt, oldStartedAt);
  assert.equal(app.config.runHistory[0].runTimer.status, 'paused');
  assert.ok(app.config.runHistory[0].totalElapsedMs >= 60_000);
  assert.deepEqual(app.config.bestRunsByProfile, priorBest);
  assert.equal(app.config.currentLevel, 1);
  assert.deepEqual(app.config.campaignBonusProgress, {});
  assert.deepEqual(app.config.levelRemindersState.shown, []);
  assert.equal(app.currentZone.guide?.id, 'a0_riverbank_miller');
  assert.equal(app.config.runTimer.status, 'running');
  assert.notEqual(app.config.runTimer.startedAt, oldStartedAt);
  assert.deepEqual(app.config.runTimer.actSplits, []);
  for (const id of previousZoneIds) if (id !== 'a0_riverbank_miller') assert.equal(app.config.zoneProgress[id], undefined);
  assert.equal(app.pendingNewRun, null);
  const saved = app.config.runHistory[0];
  assert.equal(saved.progress.currentLevel, 30);
  assert.deepEqual(saved.progress.campaignBonusProgress, previousBonuses);
  assert.deepEqual(saved.progress.levelRemindersState, previousReminders);
  assert.deepEqual(saved.progress.zoneProgress, previousProgress);
  assert.equal(app.getOverlaySnapshot().config.runHistory[0].progress, undefined);
  assert.equal(app.getSnapshot().config.runHistory[0].progress, undefined);
  assert.deepEqual(app.getSnapshot().config.runHistory[0], app.getOverlaySnapshot().config.runHistory[0]);
  app.config = app.configStore.update({ overlayOpacity: 0.7 });
  assert.deepEqual(app.config.runHistory[0].progress, saved.progress);
  app.restoreSavedRun(saved.id);
  assert.equal(app.config.currentLevel, 30);
  assert.deepEqual(app.config.campaignBonusProgress, previousBonuses);
  assert.deepEqual(app.config.levelRemindersState, previousReminders);
  assert.deepEqual(app.config.zoneProgress, previousProgress);
  assert.equal(app.config.runTimer.status, 'paused');
  assert.equal(app.config.runTimer.startedAt, oldStartedAt);
});

test('cancel keeps old timer and history, processes the buffered scene, no duplicate dialog', async () => {
  const t = setup();
  const { app } = t;
  const oldStartedAt = app.config.runTimer.startedAt;
  feed(app, [LOGIN, GENERATE, RIVER_EN, RIVER_EN]);
  assert.equal(t.count, 1);
  t.respond(1);
  await settle();
  assert.equal(app.config.runHistory.length, 0);
  assert.equal(app.config.runTimer.startedAt, oldStartedAt);
  assert.equal(app.config.currentLevel, 30);
  assert.equal(app.currentZone.guide?.id, 'a0_riverbank_miller');
  feed(app, [GENERATE, RIVER_EN]);
  assert.equal(t.count, 1);
});

test('historical bootstrap, ordinary Riverbank re-entry and nonstarter login do not prompt', () => {
  const t = setup();
  feed(t.app, [LOGIN, GENERATE, RIVER_RU], 'bootstrap');
  feed(t.app, [GENERATE, RIVER_EN]);
  feed(t.app, [LOGIN, OTHER, '[SCENE] Set Source [Twisted Hideout]', GENERATE, RIVER_RU]);
  assert.equal(t.count, 0);
});

test('fresh timer does not prompt on a new character', () => {
  const t = setup();
  t.app.resetLocalProgress();
  feed(t.app, [LOGIN, GENERATE, RIVER_RU]);
  assert.equal(t.count, 0);
  assert.equal(t.app.currentZone.guide?.id, 'a0_riverbank_miller');
});

test('expired handshake or wrong area level does not qualify', () => {
  const d = new NewRunDetector();
  const m = { guide: { id: 'a0_riverbank_miller' }, extractedInternalAreaId: 'G1_1', areaLevel: 1 } as ExtractedZoneMatch;
  d.observe(LOGIN, 'append', null, 1000);
  d.observe(GENERATE, 'append', null, 92_000);
  assert.equal(d.observe(RIVER_RU, 'append', m, 92_001), false);
  d.observe(LOGIN, 'append', null, 93_000);
  d.observe(GENERATE.replace('level 1', 'level 2'), 'append', null, 93_001);
  assert.equal(d.observe(RIVER_RU, 'append', m, 93_002), false);
});

test('storage failure does not reset current run', async () => {
  const t = setup();
  const { app } = t;
  const oldStartedAt = app.config.runTimer.startedAt;
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  app.configStore.resetProgress = () => { throw new Error('disk unavailable'); };
  t.respond(0);
  await settle();
  assert.equal(app.config.runHistory.length, 0);
  assert.equal(app.config.runTimer.startedAt, oldStartedAt);
  assert.equal(app.config.currentLevel, 30);
  assert.equal(app.pendingNewRun, null);
  assert.equal(t.count, 2); // confirmation + error dialog
});

test('timer change while dialog is open prevents stale acceptance', async () => {
  const t = setup();
  feed(t.app, [LOGIN, GENERATE, RIVER_RU]);
  t.app.pauseRunTimer();
  t.respond(0);
  await settle();
  assert.equal(t.app.config.runHistory.length, 0);
  assert.equal(t.app.config.runTimer.status, 'paused');
  assert.equal(t.app.config.currentLevel, 30);
});


test('level-up arriving during confirmation is replayed only into the new run', async () => {
  const t = setup();
  feed(t.app, [LOGIN, GENERATE, RIVER_EN, ': Umbra (Witch) is now level 2']);
  assert.equal(t.app.config.currentLevel, 30);
  t.respond(0);
  await settle();
  assert.equal(t.app.config.runHistory[0].progress.currentLevel, 30);
  assert.equal(t.app.config.currentLevel, 2);
});

test('cancelled prompt cannot later reset a run', async () => {
  const t = setup();
  feed(t.app, [LOGIN, GENERATE, RIVER_EN]);
  t.app.resetNewRunDetection();
  t.respond(0);
  await settle();
  assert.equal(t.app.config.runHistory.length, 0);
  assert.equal(t.app.config.currentLevel, 30);
});

test('custom dialog accepts only its own window and archives on explicit confirmation', async () => {
  const { app } = setup();
  const { invokeIpcHandlerWithEvent, mockIpcEvent } = require('./helpers/electron-mock');
  app.showNewRunConfirmation = Object.getPrototypeOf(app).showNewRunConfirmation;
  app.registerIpc();
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  const window = app.newRunConfirmWindow;
  assert.ok(window);
  assert.equal(app.config.runHistory.length, 0);
  const event = mockIpcEvent(window, 'new-run-confirm');
  const details = await invokeIpcHandlerWithEvent('close-confirm:new-run-details', event);
  assert.ok(details.elapsedMs >= 60_000);
  assert.equal(details.theme, app.config.theme);
  const { BrowserWindow } = require('electron');
  await assert.rejects(invokeIpcHandlerWithEvent('close-confirm:new-run-resolve', mockIpcEvent(new BrowserWindow(), 'new-run-confirm'), true), /IPC request denied/);
  await assert.rejects(invokeIpcHandlerWithEvent('close-confirm:close-and-save', event), /IPC request denied/);
  assert.equal(await invokeIpcHandlerWithEvent('close-confirm:new-run-resolve', event, 'true'), false);
  assert.equal(await invokeIpcHandlerWithEvent('close-confirm:new-run-resolve', event, true), true);
  await settle();
  assert.equal(app.config.runHistory.length, 1);
  assert.equal(app.config.currentLevel, 1);
  assert.equal(app.newRunConfirmWindow, null);
  assert.equal(app.newRunConfirmationDetails, null);
  assert.equal(window.isDestroyed(), true);
});

test('custom dialog abort destroys window, keeps run and rejects stale IPC', async () => {
  const { app } = setup();
  const { invokeIpcHandlerWithEvent, mockIpcEvent } = require('./helpers/electron-mock');
  app.showNewRunConfirmation = Object.getPrototypeOf(app).showNewRunConfirmation;
  app.registerIpc();
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  const window = app.newRunConfirmWindow;
  const event = mockIpcEvent(window, 'new-run-confirm');
  app.cancelPendingNewRun();
  await settle();
  assert.equal(window.isDestroyed(), true);
  assert.equal(app.newRunConfirmWindow, null);
  assert.equal(app.config.runHistory.length, 0);
  assert.equal(app.config.currentLevel, 30);
  await assert.rejects(invokeIpcHandlerWithEvent('close-confirm:new-run-resolve', event, true), /IPC request denied/);
});

test('custom dialog load failure keeps the previous run', async () => {
  const { app } = setup();
  app.showNewRunConfirmation = Object.getPrototypeOf(app).showNewRunConfirmation;
  app.loadWindowPage = async () => { throw new Error('test load failure'); };
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  await settle();
  assert.equal(app.pendingNewRun, null);
  assert.equal(app.newRunConfirmWindow, null);
  assert.equal(app.config.runHistory.length, 0);
  assert.equal(app.config.currentLevel, 30);
});


for (const accept of [false, true]) {
  test(`custom dialog ${accept ? 'accept' : 'continue'} never activates a window and restores visible HUD z-order`, async () => {
    const { app } = setup();
    const { BrowserWindow } = require('electron');
    const { invokeIpcHandlerWithEvent, mockIpcEvent } = require('./helpers/electron-mock');
    const overlay = new BrowserWindow();
    overlay.showInactive();
    app.overlayWindow = overlay;
    const calls: string[] = [];
    overlay.setAlwaysOnTop = (flag: boolean, level: string) => { calls.push(`top:${flag}:${level}`); };
    overlay.moveTop = () => { calls.push('overlay.moveTop'); };
    overlay.show = overlay.focus = overlay.showInactive = () => { calls.push('unexpected overlay activation/show'); };
    app.showNewRunConfirmation = Object.getPrototypeOf(app).showNewRunConfirmation;
    app.registerIpc();
    feed(app, [LOGIN, GENERATE, RIVER_RU]);
    const win = app.newRunConfirmWindow;
    assert.equal(win.constructorOptions.focusable, false);
    assert.equal(win.constructorOptions.modal, false);
    assert.equal(win.constructorOptions.parent, undefined);
    win.show = win.focus = () => { calls.push('unexpected dialog activation'); };
    win.showInactive = () => { calls.push('dialog.showInactive'); };
    win.moveTop = () => { calls.push('dialog.moveTop'); };
    const destroy = win.destroy.bind(win);
    win.destroy = () => { calls.push('dialog.destroy'); destroy(); };
    win.emitMockReadyToShow();
    assert.deepEqual(calls, ['dialog.showInactive', 'dialog.moveTop']);
    await invokeIpcHandlerWithEvent('close-confirm:new-run-resolve', mockIpcEvent(win, 'new-run-confirm'), accept);
    await settle();
    assert.deepEqual(calls, ['dialog.showInactive', 'dialog.moveTop', 'dialog.destroy', 'top:true:screen-saver', 'overlay.moveTop']);
    assert.equal(app.config.runHistory.length, accept ? 1 : 0);
    assert.equal(app.config.currentLevel, accept ? 1 : 30);
  });
}

test('custom dialog timeout or abort never resurrects a hidden overlay', async () => {
  const { app } = setup();
  const { BrowserWindow } = require('electron');
  const overlay = new BrowserWindow();
  app.overlayWindow = overlay;
  const calls: string[] = [];
  overlay.setAlwaysOnTop = overlay.moveTop = overlay.showInactive = overlay.show = overlay.focus = () => calls.push('unexpected');
  app.showNewRunConfirmation = Object.getPrototypeOf(app).showNewRunConfirmation;
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  const win = app.newRunConfirmWindow;
  win.emitMockReadyToShow();
  app.cancelPendingNewRun();
  await settle();
  assert.deepEqual(calls, []);
  assert.equal(overlay.isVisible(), false);
  assert.equal(win.isDestroyed(), true);
  assert.equal(app.config.runHistory.length, 0);
});

test('custom dialog cancelled before ready never shows or changes overlay z-order', async () => {
  const { app } = setup();
  const { BrowserWindow } = require('electron');
  const overlay = new BrowserWindow();
  overlay.showInactive();
  app.overlayWindow = overlay;
  const calls: string[] = [];
  overlay.setAlwaysOnTop = overlay.moveTop = () => calls.push('unexpected HUD z-order');
  app.showNewRunConfirmation = Object.getPrototypeOf(app).showNewRunConfirmation;
  feed(app, [LOGIN, GENERATE, RIVER_RU]);
  const win = app.newRunConfirmWindow;
  win.showInactive = win.moveTop = () => calls.push('unexpected dialog show');
  app.cancelPendingNewRun();
  win.emitMockReadyToShow();
  await settle();
  assert.deepEqual(calls, []);
  assert.equal(app.config.runHistory.length, 0);
});

test('pause-resume while confirmation is open invalidates stale acceptance even when status is running again', async () => {
  const t = setup();
  feed(t.app, [LOGIN, GENERATE, RIVER_RU]);
  t.app.pauseRunTimer();
  t.app.resumeRunTimer();
  t.respond(0);
  await settle();
  assert.equal(t.app.config.runHistory.length, 0);
  assert.equal(t.app.config.runTimer.status, 'running');
  assert.equal(t.app.config.runTimer.pauseCount, 1);
  assert.equal(t.app.pendingNewRun, null);
});

test('manual progress changes made while confirmation is open are included in the old archive', async () => {
  const t = setup();
  feed(t.app, [LOGIN, GENERATE, RIVER_RU]);
  t.app.config = t.app.configStore.update({ currentLevel: 31 });
  t.respond(0);
  await settle();
  assert.equal(t.app.config.runHistory[0].progress.currentLevel, 31);
  assert.equal(t.app.config.currentLevel, 1);
});
