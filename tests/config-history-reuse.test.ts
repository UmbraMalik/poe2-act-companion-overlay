import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigStore } from '../src/main/services/config-store';
import { DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import type { SavedRunHistoryEntry } from '../src/shared/types';

test('unrelated config updates preserve normalized archives and defensive copies; explicit history changes still normalize', () => {
  const dir = mkdtempSync(join(tmpdir(), 'poe-history-cache-'));
  try {
    const path = join(dir, 'config.json');
    const store = new ConfigStore(path);
    store.load();
    const entry: SavedRunHistoryEntry = {
      id: 'archive', label: 'archive', campaignProfile: 'release-1.0', savedAt: 1000,
      totalElapsedMs: 1000, currentAct: 1, status: 'paused',
      actSplits: [], longestZones: [], zoneTimeHistory: [], runTimer: { ...DEFAULT_RUN_TIMER, status: 'paused' },
      progress: { lastZoneName: null, currentLevel: 20, zoneProgress: {}, visitedZones: [], campaignBonusProgress: {}, levelRemindersState: { shown: [], dismissed: [], activeLevelReminderId: null } }
    };
    const original = store.update({ runHistory: [entry] }).runHistory;
    const noChange = store.update({ overlayOpacity: store.get().overlayOpacity });
    assert.deepEqual(noChange.runHistory, original);
    noChange.runHistory[0].progress!.currentLevel = 99;
    assert.deepEqual(store.get().runHistory, original);
    const changed = store.update({ overlayOpacity: 0.5 });
    assert.deepEqual(changed.runHistory, original);
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')).runHistory, original);
    assert.deepEqual(new ConfigStore(path).load().runHistory, original);
    assert.deepEqual(store.update({ runHistory: [{ ...entry, id: '' }] }).runHistory, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
