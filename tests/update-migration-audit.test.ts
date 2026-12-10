import { blockConfigRename } from './helpers/config-failure';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { installElectronMock } from './helpers/electron-mock';
import { ConfigStore } from '../src/main/services/config-store';
import { CURRENT_CONFIG_SCHEMA_VERSION, DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import { checkForUpdates } from '../src/main/services/update-service';

installElectronMock();
const { AutoUpdateService } = require('../src/main/services/auto-update-service') as typeof import('../src/main/services/auto-update-service');
const { runInstallAutoUpdate } = require('../src/main/app-update-controller') as typeof import('../src/main/app-update-controller');
const updater = require('electron-updater').autoUpdater as any;
const info = { version: '0.9.0', releaseName: 'Test release' };
function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => { resolve = done; });
  return { promise, resolve };
}
async function withUpdater(run: (service: InstanceType<typeof AutoUpdateService>, events: EventEmitter) => Promise<void>) {
  const events = new EventEmitter();
  const saved = { on: updater.on, checkForUpdates: updater.checkForUpdates, downloadUpdate: updater.downloadUpdate, quitAndInstall: updater.quitAndInstall };
  updater.on = events.on.bind(events);
  updater.checkForUpdates = async () => { events.emit('checking-for-update'); events.emit('update-available', info); return {}; };
  updater.downloadUpdate = async () => { events.emit('update-downloaded', info); return ['test.exe']; };
  updater.quitAndInstall = () => undefined;
  try { await run(new AutoUpdateService(), events); }
  finally { Object.assign(updater, saved); events.removeAllListeners(); }
}

test('startup and manual update checks share one in-flight operation', async () => withUpdater(async (service, events) => {
  const gate = deferred(); let checks = 0;
  updater.checkForUpdates = async () => { checks++; await gate.promise; events.emit('update-available', info); return {}; };
  const first = service.checkForUpdates(); const second = service.checkForUpdates();
  await Promise.resolve(); gate.resolve(undefined);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(checks, 1); assert.deepEqual(a, b); assert.equal(a.status, 'available');
}));

test('check and duplicate download cannot interrupt an active download or invalidate a downloaded installer', async () => withUpdater(async (service, events) => {
  await service.checkForUpdates(); const gate = deferred(); let downloads = 0; let checks = 0;
  updater.checkForUpdates = async () => { checks++; events.emit('update-not-available', info); return {}; };
  updater.downloadUpdate = async () => { downloads++; await gate.promise; events.emit('update-downloaded', info); return ['test.exe']; };
  const active = service.downloadUpdate();
  try {
    assert.equal((await service.checkForUpdates()).status, 'downloading');
    assert.equal((await service.downloadUpdate()).status, 'downloading');
  } finally { gate.resolve(undefined); await active; }
  assert.equal((await service.checkForUpdates()).status, 'downloaded');
  assert.equal(downloads, 1); assert.equal(checks, 0);
}));

test('late progress events cannot resurrect an already downloaded state', async () => withUpdater(async (service, events) => {
  await service.checkForUpdates(); await service.downloadUpdate();
  events.emit('download-progress', { percent: 50 });
  assert.equal(service.getState().status, 'downloaded');
}));

test('download without terminal event ends in error and can be retried after a fresh check', async () => withUpdater(async (service, events) => {
  await service.checkForUpdates(); updater.downloadUpdate = async () => [];
  assert.equal((await service.downloadUpdate()).status, 'error');
  let downloads = 0; updater.downloadUpdate = async () => { downloads++; events.emit('update-downloaded', info); return ['test.exe']; };
  assert.equal((await service.downloadUpdate()).status, 'error'); assert.equal(downloads, 0);
  await service.checkForUpdates(); assert.equal((await service.downloadUpdate()).status, 'downloaded');
}));

test('failed download releases the operation and allows a subsequent check', async () => withUpdater(async (service, events) => {
  await service.checkForUpdates(); updater.downloadUpdate = async () => { events.emit('error', new Error('network')); throw new Error('network'); };
  assert.equal((await service.downloadUpdate()).status, 'error');
  assert.equal((await service.checkForUpdates()).status, 'available');
}));

test('install is accepted only once for a downloaded release and handles a synchronous native failure', async () => withUpdater(async (service) => {
  let calls = 0; updater.quitAndInstall = () => { calls++; throw new Error('installer denied'); };
  assert.equal(service.quitAndInstall(), false); assert.equal(calls, 0);
  await service.checkForUpdates(); await service.downloadUpdate();
  assert.equal(service.quitAndInstall(), false); assert.equal(service.getState().status, 'error'); assert.equal(calls, 1);
  await service.checkForUpdates(); await service.downloadUpdate();
  updater.quitAndInstall = () => { calls++; };
  assert.equal(service.quitAndInstall(), true); assert.equal(service.quitAndInstall(), false); assert.equal(calls, 2);
}));

test('install error event releases installation lock and exposes retryable error state', async () => withUpdater(async (service, events) => {
  await service.checkForUpdates(); await service.downloadUpdate();
  assert.equal(service.quitAndInstall(), true); events.emit('error', new Error('installer failed'));
  assert.equal(service.getState().status, 'error');
  assert.equal((await service.checkForUpdates()).status, 'available');
}));

test('failed config flush blocks installer; rejected install never shuts down the running app', async () => {
  const calls: string[] = [];
  const fake = {
    config: { runTimer: { status: 'running' } }, isQuitting: false, isQuitConfirmationInFlight: false,
    autoUpdateService: { getState: () => ({ status: 'downloaded' }), quitAndInstall: () => { calls.push('install'); return false; } },
    pauseRunTimerForQuit: () => { calls.push('pause'); },
    persistOverlayBoundsImmediately: () => { calls.push('overlay'); },
    persistCompanionBoundsImmediately: (): void => { calls.push('companion'); throw new Error('disk full'); },
    prepareForQuit: () => { calls.push('teardown'); }
  };
  assert.equal(await runInstallAutoUpdate.call(fake), false);
  assert.deepEqual(calls, ['pause', 'overlay', 'companion']);
  fake.persistCompanionBoundsImmediately = () => { calls.push('companion'); };
  calls.length = 0;
  assert.equal(await runInstallAutoUpdate.call(fake), false);
  assert.deepEqual(calls, ['pause', 'overlay', 'companion', 'install']);
  assert.equal(fake.isQuitting, false);
});

test('GitHub fallback distinguishes missing assets on an older versus newer release and sets a deadline', async () => {
  const saved = globalThis.fetch; let version = '0.6.1'; let signal: AbortSignal | null | undefined;
  globalThis.fetch = async (_input, init) => { signal = init?.signal; return new Response(JSON.stringify({ tag_name: version, assets: [] })); };
  try {
    assert.equal((await checkForUpdates('0.9.0')).status, 'none');
    assert.ok(signal instanceof AbortSignal);
    assert.equal((await checkForUpdates('0.6.1')).status, 'none');
    version = '0.9.0'; assert.equal((await checkForUpdates('0.6.1')).status, 'error');
  } finally { globalThis.fetch = saved; }
});

function withConfig(run: (file: string, dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'poe-update-migration-'));
  try { run(join(dir, 'config.json'), dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}
function legacyFixture() {
  const actSplits = Array.from({ length: 6 }, (_, i) => ({ act: i + 1, elapsedMs: (i + 1) * 1000, timestamp: (i + 1) * 1000 }));
  const timer = { ...DEFAULT_RUN_TIMER, status: 'paused', elapsedMs: 3000, startedAt: 1000, pausedAt: 4000, pauseReason: 'manual' };
  return { configSchemaVersion: 3, appLanguage: 'en', gameNamesLanguage: 'ru', theme: 'dark_fantasy', overlayScale: 120,
    overlayEffectsEnabled: false, overlayOpacity: 0.8, setupWizardCompleted: true, currentLevel: 28,
    logFilePath: 'E:\\Games\\PoE2\\logs\\Client.txt', logFileSelectionMode: 'manual',
    overlayBounds: { x: 20, y: 40, width: 450, height: 650 }, companionBounds: { x: 100, y: 100, width: 1000, height: 800 },
    hotkeys: { openCompanion: 'Ctrl+F9' }, bestRun: { totalElapsedMs: 6000, finishedAt: 6000, actSplits },
    runTimer: timer, runHistory: Array.from({ length: 25 }, (_, i) => ({ id: `run-${i}`, label: `Run ${i}`, savedAt: 10000 + i,
      totalElapsedMs: 3000, currentAct: 1, status: 'paused', actSplits: [], longestZones: [], zoneTimeHistory: [], runTimer: timer })) };
}

test('schema-3 upgrade preserves settings, retires old progress and records; original survives backup rotation', () => withConfig((file, dir) => {
  const legacy = legacyFixture(); const raw = JSON.stringify(legacy, null, 1); writeFileSync(file, raw);
  const store = new ConfigStore(file); const migrated = store.load();
  assert.equal(CURRENT_CONFIG_SCHEMA_VERSION, 6); assert.equal(migrated.configSchemaVersion, 6);
  for (const key of ['appLanguage', 'gameNamesLanguage', 'theme', 'overlayScale', 'overlayEffectsEnabled', 'overlayOpacity', 'setupWizardCompleted', 'logFilePath', 'logFileSelectionMode', 'overlayBounds', 'companionBounds'] as const) assert.deepEqual(migrated[key], legacy[key], key);
  assert.equal(migrated.hotkeys.openCompanion, 'Ctrl+F9'); assert.deepEqual(migrated.runTimer, DEFAULT_RUN_TIMER); assert.equal(migrated.currentLevel, null); assert.equal(migrated.ignoreExistingLogOnNextStart, true);
  assert.equal(migrated.campaignProfile, 'release-1.0'); assert.deepEqual(migrated.bestRunsByProfile, {}); assert.equal(migrated.bestRun, null);
  assert.equal(migrated.runHistory.length, 0);
  store.update({ currentLevel: 29 }); store.update({ currentLevel: 30 });
  const archives = readdirSync(dir).filter(name => name.includes('.pre-migration-'));
  assert.equal(archives.length, 1); assert.equal(readFileSync(join(dir, archives[0]), 'utf8'), raw);
  assert.equal(new ConfigStore(file).load().runHistory.length, 0);
  assert.equal(readdirSync(dir).filter(name => name.includes('.pre-migration-')).length, 1);
}));

test('schema-4 upgrade removes only retired and mixed history, preserves clean release data, and stays clean after backup recovery', () => withConfig((file) => {
  const old = legacyFixture();
  const clean = { ...old.runHistory[0], id: 'release', campaignProfile: 'release-1.0' };
  const retired = { ...old.runHistory[0], id: 'legacy', campaignProfile: 'legacy-0.5' };
  const mixed = { ...clean, id: 'mixed', runTimer: { ...clean.runTimer, mixedCampaignProfiles: true } };
  const pb = { totalElapsedMs: 7000, finishedAt: 9000, actSplits: Array.from({length: 7}, (_, i) => ({act: i + 1, elapsedMs: (i + 1) * 1000, timestamp: (i + 1) * 1000})) };
  const raw = { ...old, configSchemaVersion: 4, campaignProfile: 'release-1.0',
    runHistory: [retired, clean, mixed, old.runHistory[0]], bestRunsByProfile: {'legacy-0.5': old.bestRun, 'release-1.0': pb},
    campaignBonusProgress: {fixture: {state: 'done', detectedBy: 'manual', timestamp: '2026-12-08T00:00:00Z'}},
    overlayVisibleSections: {league: false}, currentLevel: 28 };
  writeFileSync(file, JSON.stringify(raw));
  const store = new ConfigStore(file); const migrated = store.load();
  assert.equal(migrated.campaignProfile, 'release-1.0');
  assert.deepEqual(migrated.runHistory.map(run => run.id), ['release']);
  assert.deepEqual(migrated.bestRunsByProfile, {'release-1.0': pb});
  assert.equal(migrated.bestRun, null);
  assert.equal(migrated.currentLevel, 28); assert.equal(migrated.runTimer.status, 'paused');
  assert.equal(migrated.campaignBonusProgress.fixture?.state, 'done');
  assert.equal(migrated.overlayVisibleSections.league, false);
  // The initial .bak is the pre-upgrade file. Recovery must apply the same filter.
  writeFileSync(file, 'invalid');
  const recovered = new ConfigStore(file).load();
  assert.deepEqual(recovered, migrated);
  assert.deepEqual(new ConfigStore(file).load(), migrated);
}));

test('schema-4 upgrade clears old active progress without deleting independently saved release runs', () => withConfig((file) => {
  const old = legacyFixture();
  const clean = { ...old.runHistory[0], id: 'release', campaignProfile: 'release-1.0' };
  for (const profile of ['legacy-0.5', 'release-1.0']) {
    writeFileSync(file, JSON.stringify({ ...old, configSchemaVersion: 4, campaignProfile: profile,
      runTimer: { ...old.runTimer, ...(profile === 'release-1.0' ? {mixedCampaignProfiles: true} : {}) },
      lastZoneName: 'Holten', campaignBonusProgress: {fixture: {state: 'done', detectedBy: 'manual', timestamp: '2026-12-08T00:00:00Z'}},
      runHistory: [clean, old.runHistory[0]] }));
    const migrated = new ConfigStore(file).load();
    assert.deepEqual(migrated.runHistory.map(run => run.id), ['release']);
    assert.equal(migrated.currentLevel, null); assert.equal(migrated.lastZoneName, null);
    assert.deepEqual(migrated.campaignBonusProgress, {}); assert.deepEqual(migrated.zoneProgress, {});
    assert.deepEqual(migrated.runTimer, DEFAULT_RUN_TIMER); assert.equal(migrated.ignoreExistingLogOnNextStart, true);
    assert.equal(migrated.runTimerSettings.autoStart, false); assert.equal(migrated.theme, old.theme);
  }
}));

test('migration archive write failure cannot overwrite original, even on a subsequent settings save', () => withConfig((file) => {
  const raw = JSON.stringify(legacyFixture()); writeFileSync(file, raw);
  const digest = createHash('sha256').update(raw).digest('hex');
  const unblock = blockConfigRename(`${file}.pre-migration-${digest}.json`);
  const store = new ConfigStore(file); store.load();
  assert.equal(readFileSync(file, 'utf8'), raw);
  assert.throws(() => store.update({ currentLevel: 31 })); assert.equal(readFileSync(file, 'utf8'), raw);
  unblock(); store.update({ currentLevel: 31 });
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).currentLevel, 31);
  assert.equal(readFileSync(`${file}.pre-migration-${digest}.json`, 'utf8'), raw);
}));

import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';

test('release tag must match the exact package version before publishing', () => {
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const run = (tag: string, type = 'tag') => spawnSync(process.execPath, ['scripts/check-release-tag.cjs'], {
    env: { ...process.env, GITHUB_REF_NAME: tag, GITHUB_REF_TYPE: type }, encoding: 'utf8'
  });
  assert.equal(run(version).status, 0);
  assert.notEqual(run('0.0.0').status, 0);
  assert.notEqual(run(version, 'branch').status, 0);
});

test('release installer launcher refuses invalid artifacts and invokes exact version without a shell', () => {
  const script = readFileSync('scripts/launch-release-installer.cjs', 'utf8');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const calls: any[] = [];
  const child = new EventEmitter() as EventEmitter & { unref: () => void }; child.unref = () => {};
  function run(platform: string, verifiedStatus: number) {
    calls.length = 0;
    const processMock = { platform, execPath: 'node.exe', exit: (code: number) => { throw new Error(`exit ${code}`); } };
    runInNewContext(script, { process: processMock, console: { error: () => {} }, __dirname: join(process.cwd(), 'scripts'),
      require: (id: string) => id === '../package.json' ? pkg : id === 'node:path' ? require(id) : {
        spawnSync: (...args: any[]) => { calls.push(['verify', ...args]); return { status: verifiedStatus }; },
        spawn: (...args: any[]) => { calls.push(['launch', ...args]); return child; }
      }
    });
  }
  assert.throws(() => run('linux', 0), /exit 1/); assert.equal(calls.length, 0);
  assert.throws(() => run('win32', 1), /exit 1/); assert.equal(calls.length, 1);
  run('win32', 0); assert.equal(calls.length, 2); assert.equal(calls[1][0], 'launch');
  assert.equal(calls[1][1], join(process.cwd(), 'release', pkg.build.artifactName.replace('${version}', pkg.version).replace('${ext}', 'exe')));
  assert.equal(calls[1][3].shell, false); assert.equal(calls[1][3].detached, true);
});

test('schema-5 upgrade removes retired Qimah from active and archived release progress on disk', () => withConfig((file) => {
  const old = legacyFixture();
  const retired = 'int2_kima_pillar_choice';
  const retained = 'act1_clearfell_beira_cold_res';
  const mark = { state: 'done', timestamp: '2026-12-08T00:00:00Z', detectedBy: 'manual' };
  const progress = { [retired]: { ...mark, selectedChoice: 'resistances' }, [retained]: mark };
  const raw = { ...old, configSchemaVersion: 5, campaignProfile: 'release-1.0', campaignBonusProgress: progress,
    runHistory: [{ ...old.runHistory[0], campaignProfile: 'release-1.0', progress: { campaignBonusProgress: progress } }] };
  writeFileSync(file, JSON.stringify(raw));
  const store = new ConfigStore(file); const migrated = store.load();
  assert.equal(migrated.configSchemaVersion, 6);
  assert.equal(migrated.campaignBonusProgress[retired], undefined);
  assert.equal(migrated.campaignBonusProgress[retained]?.state, 'done');
  assert.equal(migrated.runHistory[0].progress?.campaignBonusProgress[retired], undefined);
  assert.equal(migrated.runHistory[0].progress?.campaignBonusProgress[retained]?.state, 'done');
  assert.ok(!readFileSync(file, 'utf8').includes(retired));
  assert.equal(new ConfigStore(file).load().campaignBonusProgress[retired], undefined);
}));
