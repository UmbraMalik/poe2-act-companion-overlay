import { blockConfigRename } from './helpers/config-failure';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigStore } from '../src/main/services/config-store';
import { CURRENT_CONFIG_SCHEMA_VERSION, DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import type { SavedRunHistoryEntry } from '../src/shared/types';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { makeRunTimer, withMockedNow } from './helpers/timerTestUtils';

function temp<T>(fn: (path: string, dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), 'poe-config-recovery-'));
  try { return fn(join(dir, 'config.json'), dir); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
function entry(i: number): SavedRunHistoryEntry {
  return { id: `run-${i}`, label: `run-${i}`, campaignProfile: 'release-1.0', savedAt: i+1000,
    totalElapsedMs: 3000, currentAct: 1, status: 'paused', actSplits: [], longestZones: [], zoneTimeHistory: [],
    runTimer: { ...DEFAULT_RUN_TIMER, status: 'paused', elapsedMs: 3000 },
    progress: { lastZoneName: 'Clearfell', currentLevel: 12, zoneProgress: {}, visitedZones: [], campaignBonusProgress: {},
      levelRemindersState: { shown: [], dismissed: [], activeLevelReminderId: null } } };
}

test('backup holds the previous successful commit, including archived progress; corrupt primary recovers it', () => temp((path, dir) => {
  const store = new ConfigStore(path);
  store.load();
  const expected = store.update({ runHistory: [entry(1)], currentLevel: 25, overlayScale: 70 });
  store.update({ currentLevel: 26 });
  assert.deepEqual(read(`${path}.bak`), expected);
  const bad = '{"runHistory":[';
  writeFileSync(path, bad);
  const restored = new ConfigStore(path).load();
  assert.deepEqual(restored, expected);
  assert.deepEqual(read(path), expected);
  assert.deepEqual(read(`${path}.bak`), expected);
  const archived = readdirSync(dir).filter(name => name.startsWith('config.corrupt-'));
  assert.equal(archived.length, 1);
  assert.equal(readFileSync(join(dir, archived[0]), 'utf8'), bad);
}));

test('valid primary wins over an older backup and an uncommitted newer temp file', () => temp(path => {
  const store = new ConfigStore(path); store.load();
  const expected = store.update({ currentLevel: 35 });
  writeFileSync(`${path}.tmp`, JSON.stringify({ ...expected, currentLevel: 99 }));
  assert.deepEqual(new ConfigStore(path).load(), expected);
  assert.equal(read(path).currentLevel, 35);
}));

test('missing primary recovers backup instead of creating a new profile', () => temp(path => {
  const store = new ConfigStore(path); store.load();
  const expected = store.update({ currentLevel: 25, runHistory: [entry(2)] });
  store.update({ currentLevel: 26 });
  rmSync(path);
  assert.deepEqual(new ConfigStore(path).load(), expected);
  assert.deepEqual(read(path), expected);
}));

test('non-object or empty JSON is corruption; both damaged files are preserved before defaults', () => temp((path, dir) => {
  writeFileSync(path, 'null'); writeFileSync(`${path}.bak`, '[]');
  const loaded = new ConfigStore(path).load();
  assert.equal(loaded.configSchemaVersion, CURRENT_CONFIG_SCHEMA_VERSION);
  const originals = readdirSync(dir).filter(name => name.includes('.corrupt-')).map(name => readFileSync(join(dir, name), 'utf8')).sort();
  assert.deepEqual(originals, ['[]','null']);
  assert.deepEqual(read(path), loaded);
  assert.deepEqual(read(`${path}.bak`), loaded);
  writeFileSync(path, '{}');
  assert.deepEqual(new ConfigStore(path).load(), loaded);
}));

test('primary read I/O error fails closed without overwriting either file', () => temp(path => {
  mkdirSync(path);
  const backup = JSON.stringify({ currentLevel: 30 });
  writeFileSync(`${path}.bak`, backup);
  assert.throws(() => new ConfigStore(path).load());
  assert.equal(readFileSync(`${path}.bak`, 'utf8'), backup);
  assert.equal(existsSync(`${path}.tmp`), false);
}));

test('unreadable recovery candidate fails closed and leaves corrupt primary intact', () => temp(path => {
  writeFileSync(path, 'bad-json'); mkdirSync(`${path}.bak`);
  assert.throws(() => new ConfigStore(path).load());
  assert.equal(readFileSync(path, 'utf8'), 'bad-json');
}));

test('newer schema is never silently downgraded or restored over', () => temp(path => {
  const future = JSON.stringify({ configSchemaVersion: CURRENT_CONFIG_SCHEMA_VERSION + 1, currentLevel: 99 });
  writeFileSync(path, future); writeFileSync(`${path}.bak`, JSON.stringify({ currentLevel: 10 }));
  assert.throws(() => new ConfigStore(path).load(), /newer application version/);
  assert.equal(readFileSync(path, 'utf8'), future);
}));

test('backup write failure aborts reset without changing memory or primary; retry succeeds', () => temp(path => {
  const store = new ConfigStore(path); store.load();
  const before = store.update({ currentLevel: 25, runHistory: [entry(1)] });
  const unblock = blockConfigRename(path + '.bak');
  assert.throws(() => store.resetProgress(entry(2), false));
  assert.deepEqual(store.get(), before);
  assert.deepEqual(read(path), before);
  unblock();
  assert.equal(store.resetProgress(entry(2), false).runHistory.length, 2);
  assert.deepEqual(read(`${path}.bak`), before);
}));

test('failed primary replacement after backup rotation retains previous committed state and can retry', () => temp(path => {
  const store = new ConfigStore(path); store.load();
  const before = store.update({ currentLevel: 25, runHistory: [entry(1)] });
  const unblock = blockConfigRename(path);
  assert.throws(() => store.update({ currentLevel: 26 }));
  assert.deepEqual(store.get(), before);
  assert.deepEqual(read(path), before);
  assert.deepEqual(read(`${path}.bak`), before);
  unblock();
  assert.equal(store.update({ currentLevel: 26 }).currentLevel, 26);
}));

test('failed repair of primary preserves valid backup and corrupt bytes for retry', () => temp((path, dir) => {
  const store = new ConfigStore(path); const original = store.load();
  writeFileSync(path, 'bad'); const unblock = blockConfigRename(path);
  assert.throws(() => new ConfigStore(path).load());
  assert.deepEqual(read(`${path}.bak`), original);
  assert.equal(readFileSync(path, 'utf8'), 'bad');
  assert.ok(readdirSync(dir).some(name => name.startsWith('config.corrupt-')));
  unblock();
  assert.deepEqual(new ConfigStore(path).load(), original);
}));

test('no-op update leaves both config and backup bytes unchanged', () => temp(path => {
  const store = new ConfigStore(path); store.load(); store.update({ currentLevel: 25 });
  const a = readFileSync(path, 'utf8'), b = readFileSync(`${path}.bak`, 'utf8');
  store.update({ currentLevel: 25 });
  assert.equal(readFileSync(path, 'utf8'), a); assert.equal(readFileSync(`${path}.bak`, 'utf8'), b);
}));

test('history retains more than twenty entries on manual save, reset and reload; manual reset preserves PB', () => {
  const app: any = createTestAppInstance();
  const history = Array.from({ length: 30 }, (_, i) => entry(i));
  const splits = Array.from({ length: 7 }, (_, i) => ({ act: i+1, elapsedMs: (i+1)*1000, timestamp: (i+2)*1000 }));
  const pb = { totalElapsedMs: 7000, finishedAt: 8000, actSplits: splits };
  app.config = app.configStore.update({ campaignProfile: 'release-1.0', runHistory: history,
    bestRunsByProfile: { 'release-1.0': pb }, currentLevel: 25,
    runTimer: makeRunTimer({ status: 'running', startedAt: 1000, resumedAt: 1000 }) });
  withMockedNow(5000, () => app.saveCurrentRunToHistory('manual'));
  assert.equal(app.config.runHistory.length, 31);
  withMockedNow(6000, () => app.resetLocalProgress());
  assert.equal(app.config.runHistory.length, 32);
  assert.equal(app.config.runHistory[0].progress.currentLevel, 25);
  assert.equal(app.config.currentLevel, null);
  assert.equal(app.config.runTimer.status, 'not_started');
  assert.equal(app.config.bestRun, null);
  assert.deepEqual(app.config.bestRunsByProfile['release-1.0'], pb);
  assert.deepEqual(app.config.runHistory.slice(2).map((r: SavedRunHistoryEntry) => r.id), history.map(r => r.id));
  assert.equal(app.configStore.load().runHistory.length, 32);
  app.restoreSavedRun(app.config.runHistory[0].id);
  assert.equal(app.config.currentLevel, 25);
  assert.equal(app.config.runTimer.status, 'paused');
});

test('failed restore does not change the active run or runtime scene', () => {
  const app: any = createTestAppInstance();
  app.config = app.configStore.update({ runHistory: [entry(1)], currentLevel: 30 });
  const before = app.config, zone = app.currentZone, act = app.runtime.lastGameplayAct;
  app.configStore.update = () => { throw new Error('disk failure'); };
  assert.throws(() => app.restoreSavedRun('run-1'), /disk failure/);
  assert.equal(app.config, before);
  assert.equal(app.currentZone, zone);
  assert.equal(app.runtime.lastGameplayAct, act);
});

test('invalid UTF-8 in otherwise parseable JSON is recovered and original bytes are preserved', () => temp((path, dir) => {
  const store = new ConfigStore(path); store.load();
  const expected = store.update({ currentLevel: 25 }); store.update({ currentLevel: 26 });
  const damaged = Buffer.concat([Buffer.from('{"appLanguage":"'), Buffer.from([0xff,0xfe]), Buffer.from('"}')]);
  writeFileSync(path, damaged);
  const recovered = new ConfigStore(path);
  assert.deepEqual(recovered.load(), expected);
  assert.equal(recovered.getRecoveryStatus(), 'restored');
  const archived = readdirSync(dir).find(name => name.startsWith('config.corrupt-'))!;
  assert.deepEqual(readFileSync(join(dir, archived)), damaged);
}));

test('manual reset with a failing disk write does not clear the runtime or current run', () => {
  const app: any = createTestAppInstance();
  app.config = app.configStore.update({ currentLevel: 30,
    runTimer: makeRunTimer({ status: 'running', startedAt: 1000, resumedAt: 1000 }) });
  const before = app.config, zone = app.currentZone;
  const unblock = blockConfigRename(app.configStore.configPath);
  try {
    assert.throws(() => withMockedNow(5000, () => app.resetLocalProgress()));
    assert.equal(app.config, before); assert.equal(app.currentZone, zone);
    assert.equal(read(app.configStore.configPath).currentLevel, 30);
  } finally { unblock(); }
});

test('migration preserves original legacy data in the backup before replacing the primary', () => temp(path => {
  const legacy = { appLanguage: 'en', overlayScale: 70, runHistory: [{...entry(1), campaignProfile: 'legacy-0.5'}] };
  writeFileSync(path, JSON.stringify(legacy));
  const store = new ConfigStore(path);
  const migrated = store.load();
  assert.equal(migrated.configSchemaVersion, CURRENT_CONFIG_SCHEMA_VERSION);
  assert.equal(migrated.runHistory.length, 0);
  assert.deepEqual(read(`${path}.bak`), legacy);
  assert.equal(store.getRecoveryStatus(), null);
}));

test('primary rename failure leaves the validated prior commit recoverable', () => temp(path => {
  const store = new ConfigStore(path); store.load();
  const previous = store.update({ currentLevel: 30 });
  const unblock = blockConfigRename(path);
  try { assert.throws(() => store.update({ currentLevel: 31 })); } finally { unblock(); }
  rmSync(path);
  assert.deepEqual(store.get(), previous);
  assert.deepEqual(read(`${path}.bak`), previous);
  assert.deepEqual(new ConfigStore(path).load(), previous);
}));

// Inject filesystem failures deterministically rather than depending on Windows AV timing.
test('transient backup and primary rename locks retry without rewriting synced data', () => temp(path => {
  const store = new ConfigStore(path); store.load();
  const before = store.update({ currentLevel: 25 });
  const fs = require('node:fs') as typeof import('node:fs');
  const realRename = fs.renameSync;
  const realOpen = fs.openSync;
  const renames = new Map<string, number>();
  const writes = new Map<string, number>();
  const rename = test.mock.method(fs, 'renameSync', (from: Parameters<typeof fs.renameSync>[0], to: Parameters<typeof fs.renameSync>[1]) => {
    const key = String(to);
    if (key === path || key === `${path}.bak`) {
      const count = (renames.get(key) ?? 0) + 1;
      renames.set(key, count);
      if (count < 3) throw Object.assign(new Error('simulated lock'), { code: 'EPERM' });
    }
    realRename(from, to);
  });
  const open = test.mock.method(fs, 'openSync', (...args: Parameters<typeof fs.openSync>) => {
    const key = String(args[0]);
    for (const target of [path + '.bak', path]) {
      if (key.startsWith(target + '.') && /^[0-9a-f-]{36}\.tmp$/i.test(key.slice(target.length + 1))) {
        writes.set(target, (writes.get(target) ?? 0) + 1);
      }
    }
    return realOpen(...args);
  });
  try {
    assert.equal(store.update({ currentLevel: 26 }).currentLevel, 26);
    assert.deepEqual(read(`${path}.bak`), before);
    assert.equal(read(path).currentLevel, 26);
    for (const target of [path, `${path}.bak`]) {
      assert.equal(renames.get(target), 3);
      assert.equal(writes.get(target), 1);
      assert.equal(readdirSync(join(path, '..')).some(name => name.endsWith('.tmp')), false);
    }
  } finally { open.mock.restore(); rename.mock.restore(); }
}));

for (const [code, expectedAttempts] of [['EPERM', 5], ['ENOSPC', 1], ['ENOENT', 1]] as const) {
  test(`persistent ${code} during primary rename fails closed and cleans temp`, () => temp(path => {
    const store = new ConfigStore(path); store.load();
    const before = store.update({ currentLevel: 25 });
    const fs = require('node:fs') as typeof import('node:fs');
    const realRename = fs.renameSync;
    const failure = Object.assign(new Error('simulated failure'), { code });
    let attempts = 0;
    const rename = test.mock.method(fs, 'renameSync', (from: Parameters<typeof fs.renameSync>[0], to: Parameters<typeof fs.renameSync>[1]) => {
      if (to === path) { attempts++; throw failure; }
      realRename(from, to);
    });
    try {
      assert.throws(() => store.update({ currentLevel: 26 }), error => error === failure);
      assert.equal(attempts, expectedAttempts);
      assert.deepEqual(store.get(), before);
      assert.deepEqual(read(path), before);
      assert.deepEqual(read(`${path}.bak`), before);
      assert.equal(existsSync(`${path}.tmp`), false);
    } finally { rename.mock.restore(); }
    assert.equal(store.update({ currentLevel: 26 }).currentLevel, 26);
  }));
}
