import { blockConfigRename } from './helpers/config-failure';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { invokeIpcHandlerWithEvent, mockIpcEvent, resetElectronMockState } from './helpers/electron-mock';
import { getRunPaceSnapshot } from '../src/renderer/run-pace';
import { getActTimeRowsFromSplits } from '../src/renderer/companion-helpers';
import type { AppConfig, ZoneTimeEntry } from '../src/shared/types';

async function at<T>(time: number, fn: () => T | Promise<T>): Promise<T> {
  const now = Date.now;
  Date.now = () => time;
  try { return await fn(); } finally { Date.now = now; }
}

function setup() {
  resetElectronMockState();
  const app: any = createTestAppInstance();
  app.clearBroadcastTimer();
  const electron = require('electron');
  app.companionWindow = new electron.BrowserWindow();
  app.registerIpc();
  const event = mockIpcEvent(app.companionWindow, 'companion');
  let preloadApi: Record<string, (...args: unknown[]) => Promise<unknown>> = {};
  electron.contextBridge = { exposeInMainWorld: (name: string, api: typeof preloadApi) => {
    assert.equal(name, 'poe2Overlay');
    preloadApi = api;
  } };
  electron.ipcRenderer = {
    on: () => {},
    removeListener: () => {},
    invoke: (channel: string, ...args: unknown[]) => invokeIpcHandlerWithEvent(channel, event, ...args)
  };
  const preloadPath = require.resolve('../src/main/preload');
  delete require.cache[preloadPath];
  require(preloadPath);
  const configPath: string = app.configStore.configPath;
  const file = join(configPath, '..', 'Client.txt');
  fs.writeFileSync(file, '');
  return {
    app, file, configPath,
    config: (): AppConfig => JSON.parse(fs.readFileSync(configPath, 'utf8')),
    ipc: (action: string, ...args: unknown[]) => {
      const method = action === 'save-current-run' ? 'saveCurrentRunToHistory'
        : action.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      return preloadApi[method](...args);
    },
    resetRequest: (mode: 'save' | 'discard') => {
      const { runId, status, startedAt } = app.config.runTimer;
      return { mode, runId, status, startedAt };
    }
  };
}
type Fixture = ReturnType<typeof setup>;
const scene = (name: string) => '[SCENE] Set Source [' + name + ']';
const generate = (level: number, id: string) => 'Generating level ' + level + ' area "' + id + '" with seed 1';
async function append(f: Fixture, ms: number, ...lines: string[]) {
  await at(ms, async () => {
    fs.appendFileSync(f.file, lines.join('\r\n') + '\r\n');
    await f.app.logWatcher.checkNow();
  });
}

async function start(f: Fixture) {
  await f.app.logWatcher.start(f.file, { skipBootstrap: true });
  await append(f, 1000, scene('Grelwood'));
  await at(1000, () => f.ipc('start-run-timer'));
}

async function inRun(body: (f: Fixture) => Promise<void>) {
  const f = setup();
  try { await start(f); await body(f); }
  finally { f.app.logWatcher.stop(); f.app.clearBroadcastTimer(); }
}

test('P0-01 old schema-6 Finish survives Start, failed commit and a separate process read', () => inRun(async f => {
  await at(5000, () => f.ipc('finish-run-timer'));
  f.app.config = f.app.configStore.update({ runHistory: [] });
  assert.equal(f.config().configSchemaVersion, 6);
  f.app.config = f.app.configStore.load();
  const before = fs.readFileSync(f.configPath);
  const unblock = blockConfigRename(f.configPath);
  try {
    await assert.rejects(at(8000, () => f.ipc('start-run-timer')));
    assert.deepEqual(fs.readFileSync(f.configPath), before);
  } finally { unblock(); }
  await at(8000, () => f.ipc('start-run-timer'));
  const child = spawnSync(process.execPath, ['-e',
    'const d=JSON.parse(require("node:fs").readFileSync(process.argv[1])); console.log(JSON.stringify([d.runTimer.status,d.runHistory.length,d.runHistory[0].totalElapsedMs]));',
    f.configPath], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), ['running', 1, 4000]);
}));

test('P1-01 Finish stays immutable while Save, Reset and Restore retain later progress', () => inRun(async f => {
  await at(4000, () => f.ipc('finish-run-timer'));
  const finished = f.config().runHistory[0];
  await append(f, 5000, scene('The Red Vale'), ': Test (Witch) is now level 12');
  await f.ipc('save-current-run');
  await f.ipc('reset-run-timer', f.resetRequest('save'));
  const archived = f.config().runHistory[0];
  assert.equal(f.config().runHistory.length, 1);
  assert.deepEqual(archived.progress, finished.progress);
  assert.equal(archived.recoveryProgress?.currentLevel, 12);
  await f.ipc('restore-saved-run', archived.id);
  assert.equal(f.config().currentLevel, 12);
  assert.equal(f.config().runTimer.elapsedMs, 3000);
}));

test('P1-03 reset archives concurrent log changes in one commit and rejects stale and unconfirmed commands', () => inRun(async f => {
  const request = f.resetRequest('save');
  await append(f, 3000, generate(16, 'G2_1'), scene('Vastiri Outskirts'));
  await assert.rejects(f.ipc('reset-run-timer'), /changed/);
  const unblock = blockConfigRename(f.configPath);
  try {
    await assert.rejects(at(4000, () => f.ipc('reset-run-timer', request)));
    assert.equal(f.config().runTimer.actSplits.length, 1);
    assert.equal(f.config().runHistory.length, 0);
  } finally { unblock(); }
  await at(4000, () => f.ipc('reset-run-timer', request));
  assert.equal(f.config().runHistory[0].actSplits[0].elapsedMs, 2000);
  await at(6000, () => f.ipc('start-run-timer'));
  await assert.rejects(f.ipc('reset-run-timer', request), /changed/);
  assert.equal(f.config().runTimer.status, 'running');
}));

async function endgame(f: Fixture) {
  const timer = f.config().runTimer;
  const actSplits = Array.from({ length: 6 }, (_, index) => ({
    act: index + 1, elapsedMs: (index + 1) * 1000, timestamp: (index + 2) * 1000
  }));
  f.app.config = f.app.configStore.update({ runTimer: { ...timer, actSplits } });
  await append(f, 7000, generate(65, 'G_Endgame_Town'), scene('Ziggurat Refuge'));
}

test('P1-02 failed T15 commit retries the original event and the remainder of the same block', () => inRun(async f => {
  await endgame(f);
  const unblock = blockConfigRename(f.configPath);
  try {
    await append(f, 8000, generate(79, 'MapBluff'), scene('Bluff'), ': Test (Witch) is now level 64');
    assert.equal(f.config().runTimer.status, 'running');
    assert.equal(f.config().runHistory.length, 0);
  } finally { unblock(); }
  await at(15000, () => f.app.logWatcher.checkNow());
  await at(16000, () => f.app.logWatcher.checkNow());
  const saved = f.config();
  assert.equal(saved.runTimer.finishedAt, 8000);
  assert.equal(saved.runHistory.length, 1);
  assert.equal(saved.runTimer.actSplits.length, 7);
  assert.equal(saved.bestRunsByProfile['release-1.0']?.totalElapsedMs, 7000);
  assert.equal(saved.currentLevel, 64);
}));

test('P1-04 restart uses a physical activity checkpoint and excludes downtime', () => inRun(async f => {
  f.app.checkpointRunActivity(31000, 30000);
  assert.equal(f.config().runTimer.activityCheckpoint?.elapsedMs, 30000);
  const reopened = await at(9_000_000, () => new f.app.constructor());
  assert.equal(reopened.config.runTimer.status, 'paused');
  assert.equal(reopened.config.runTimer.elapsedMs, 30000);
  assert.equal(reopened.config.runTimer.recoveryUncertain, true);
  assert.equal(f.config().runTimer.elapsedMs, 30000);
}));

test('P1-04 wall clock jump preserves the last observed active time', () => inRun(async f => {
  f.app.checkpointRunActivity(3000, 2000);
  f.app.checkpointRunActivity(3_603_000, 2250);
  assert.equal(f.config().runTimer.elapsedMs, 2000);
  assert.equal(f.config().runTimer.status, 'paused');
  assert.equal(f.config().runTimer.recoveryUncertain, true);
}));

test('P1-05 known to unknown to known preserves all measured zones and absolute checkpoints', () => inRun(async f => {
  await append(f, 3000, generate(55, 'G5_TestFixture'), scene('Unmapped fixture zone'));
  await append(f, 6000, generate(16, 'G2_1'), scene('Vastiri Outskirts'));
  await at(9000, () => f.ipc('finish-run-timer'));
  const zones = f.config().runHistory[0].zoneTimeHistory;
  assert.deepEqual(zones.map(z => [z.elapsedMs, z.runElapsedAtEntryMs]), [[2000, 0], [3000, 2000], [3000, 5000]]);
  assert.equal(zones[1].zone_ru, 'Unmapped fixture zone');
  assert.equal(zones[1].act, 5);
  assert.ok(f.config().visitedZones.some(z => z.zone_ru === 'Unmapped fixture zone'));
  assert.deepEqual(f.config().campaignBonusProgress, {});
}));

test('P1-06 a transition on pause saves the frozen boundary and skips invented act durations', () => inRun(async f => {
  await at(2000, () => f.ipc('pause-run-timer'));
  await append(f, 5000, generate(16, 'G2_1'), scene('Vastiri Outskirts'));
  assert.deepEqual(f.config().runTimer.actSplits.map(s => s.elapsedMs), [1000]);
  await at(6000, () => f.ipc('resume-run-timer'));
  await append(f, 9000, generate(28, 'G3_1'), scene('Sandswept Marsh'));
  assert.deepEqual(f.config().runTimer.actSplits.map(s => s.elapsedMs), [1000, 4000]);
  const [first, second] = f.config().runTimer.actSplits;
  assert.deepEqual(getActTimeRowsFromSplits([first, { ...second, act: 3 }], 4000).map(r => r.act), [1]);
}));

for (const length of [239, 240, 241, 250, 1000]) {
  test('P1-07 full archive survives reread and Restore at ' + length + ' rows', () => inRun(async f => {
    const rows: ZoneTimeEntry[] = Array.from({ length: length - 1 }, (_, i) => ({
      zoneId: 'fixture-' + i, zone_ru: 'Fixture', act: 1, elapsedMs: 1,
      enteredAt: 1000 + i, leftAt: 1001 + i, runElapsedAtEntryMs: i
    }));
    f.app.config = f.app.configStore.update({ zoneTimeHistory: rows });
    await at(5000, () => f.ipc('finish-run-timer'));
    const record = f.config().runHistory[0];
    assert.equal(record.zoneTimeHistory.length, length);
    assert.equal(record.zoneTimeHistory[0].runElapsedAtEntryMs, 0);
    f.app.config = f.app.configStore.load();
    await at(6000, () => f.ipc('start-run-timer'));
    await at(6000, () => f.ipc('restore-saved-run', record.id));
    assert.deepEqual(f.config().zoneTimeHistory, record.zoneTimeHistory);
  }));
}

test('P2-01 historical log replay does not replace a restored level, live updates still apply', () => inRun(async f => {
  await append(f, 2000, ': First (Witch) is now level 12');
  await at(4000, () => f.ipc('finish-run-timer'));
  const id = f.config().runHistory[0].id;
  await at(5000, () => f.ipc('start-run-timer'));
  await append(f, 6000, ': Other (Witch) is now level 36');
  await f.ipc('restore-saved-run', id);
  await f.app.logWatcher.start(f.file);
  await f.app.logWatcher.start(f.file);
  assert.equal(f.config().currentLevel, 12);
  await append(f, 8000, ': First (Witch) is now level 13');
  assert.equal(f.config().currentLevel, 13);
}));

test('P2-02 equal accumulated entry times stay equal despite untracked prefix and live zone time', () => inRun(async f => {
  await append(f, 1500, scene('Unmapped fixture zone'));
  await append(f, 4000, scene('The Red Vale'));
  await at(5000, () => f.ipc('finish-run-timer'));
  const run = f.config().runHistory[0];
  const options = { zoneId: 'a1_red_vale', currentRunElapsedMs: 3800, currentZoneEntryElapsedMs: 3000,
    currentAct: 1 as const, currentActStartElapsedMs: 0, currentActElapsedMs: 3800,
    targetRunTimeMs: null, timerStatus: 'running' as const };
  assert.equal(getRunPaceSnapshot({ ...options, runHistory: [run] }).checkpointDeltaMs, 0);
  const old = { ...run, zoneTimeHistory: run.zoneTimeHistory.map(z => ({ ...z, runElapsedAtEntryMs: undefined })) };
  assert.equal(getRunPaceSnapshot({ ...options, runHistory: [old] }).referenceRun, null);
}));

test('P2-03 unchanged active, paused and finished saves reuse the same checkpoint', () => inRun(async f => {
  for (const [time, action] of [[2000, null], [3000, 'pause-run-timer'], [4000, 'finish-run-timer']] as const) {
    await at(time, async () => {
      if (action) await f.ipc(action);
      await f.ipc('save-current-run');
      const count = f.config().runHistory.length;
      await f.ipc('save-current-run');
      assert.equal(f.config().runHistory.length, count);
    });
  }
}));

test('P2-04 only a recognized map with a named entry confirms T15', () => inRun(async f => {
  await endgame(f);
  await append(f, 8000, generate(79, 'G_Endgame_Town'), scene('Ziggurat Refuge'));
  await append(f, 8500, generate(78, 'MapBluff'), scene('Bluff'));
  await append(f, 9000, generate(79, 'MapBluff'));
  assert.equal(f.config().runTimer.status, 'running');
  await append(f, 10000, scene('Bluff'));
  assert.equal(f.config().runTimer.finishedAt, 10000);
  assert.equal(f.config().runTimer.finishReason, 'endgame_t15');
}));

test('P2-05 structurally damaged JSON is preserved and valid backup history wins', () => inRun(async f => {
  await at(4000, () => f.ipc('finish-run-timer'));
  f.app.configStore.update({ currentLevel: 20 });
  const expected = f.config().runHistory;
  const damaged = JSON.stringify({ ...f.config(), runHistory: 'invalid' });
  fs.writeFileSync(f.configPath, damaged);
  const loaded = f.app.configStore.load();
  assert.deepEqual(loaded.runHistory, expected);
  const folder = join(f.configPath, '..');
  const original = fs.readdirSync(folder).find(name => name.startsWith('config.corrupt-'));
  assert.ok(original);
  assert.equal(fs.readFileSync(join(folder, original), 'utf8'), damaged);
}));

test('P2-06 stale store cannot overwrite history on disk and active owner rejects a second writer', () => inRun(async f => {
  const stale = new f.app.configStore.constructor(f.configPath);
  stale.load();
  await at(4000, () => f.ipc('finish-run-timer'));
  const fresh = fs.readFileSync(f.configPath);
  assert.throws(() => stale.update({ currentLevel: 42 }), /changed on disk/);
  const marker = f.configPath + '.writer-' + process.pid + '-test';
  fs.writeFileSync(marker, '');
  try { assert.throws(() => f.app.configStore.update({ currentLevel: 55 }), /Another writer/); }
  finally { fs.unlinkSync(marker); }
  assert.deepEqual(fs.readFileSync(f.configPath), fresh);
}));
