import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG } from '../src/shared/defaults';
import type { SavedRunHistoryEntry, ZoneTimeEntry } from '../src/shared/types';
import { formatSignedPaceDuration, getRunPaceSnapshot } from '../src/renderer/run-pace';

function zone(zoneId: string, elapsedMs: number, act = 2): ZoneTimeEntry {
  return {
    zoneId,
    zone_ru: zoneId,
    act,
    elapsedMs,
    enteredAt: 1,
    leftAt: 1 + elapsedMs
  };
}

function savedRun(id: string, totalElapsedMs: number, status: SavedRunHistoryEntry['status'] = 'finished'): SavedRunHistoryEntry {
  const actSplits = [
    { act: 1, elapsedMs: 60 * 60_000, timestamp: 1 },
    { act: 2, elapsedMs: 150 * 60_000, timestamp: 2 }
  ];
  if (status === 'finished') for (let act = 3; act <= 6; act++) actSplits.push({act,elapsedMs:150*60_000+(totalElapsedMs-150*60_000)*(act-2)/4,timestamp:act});
  return {
    campaignProfile: 'legacy-0.5',
    id,
    label: id,
    savedAt: id === 'fast' ? 2 : 1,
    totalElapsedMs,
    currentAct: 2,
    status,
    actSplits,
    longestZones: [],
    zoneTimeHistory: [
      zone('zone-1', 10 * 60_000),
      zone('zone-2', 20 * 60_000),
      { ...zone('zone-3', 15 * 60_000), runElapsedAtEntryMs: 90 * 60_000 }
    ],
    runTimer: {
      ...DEFAULT_CONFIG.runTimer,
      status,
      elapsedMs: totalElapsedMs,
      actSplits,
      finishedAt: status === 'finished' ? 6 : null
    }
  };
}

test('live pace uses the fastest finished comparable run and compares accumulated entry times', () => {
  const snapshot = getRunPaceSnapshot({
    campaignProfile: 'legacy-0.5' as const,
    runHistory: [savedRun('slow', 6 * 60 * 60_000), savedRun('fast', 5 * 60 * 60_000)],
    zoneId: 'zone-3',
    currentRunElapsedMs: 100 * 60_000,
    currentZoneEntryElapsedMs: 100 * 60_000,
    currentActStartElapsedMs: 60 * 60_000,
    currentAct: 2,
    currentActElapsedMs: 40 * 60_000,
    targetRunTimeMs: 5 * 60 * 60_000,
    timerStatus: 'running'
  });

  assert.equal(snapshot.referenceRun?.id, 'fast');
  assert.equal(snapshot.referenceCheckpointMs, 90 * 60_000);
  assert.equal(snapshot.currentCheckpointMs, 100 * 60_000);
  assert.equal(snapshot.checkpointDeltaMs, 10 * 60_000);
  assert.equal(snapshot.projectedFinishMs, 5 * 60 * 60_000 + 10 * 60_000);
  assert.equal(snapshot.targetDeltaMs, 10 * 60_000);
  assert.equal(snapshot.bestActElapsedMs, 30 * 60_000);
  assert.equal(snapshot.actDeltaMs, 10 * 60_000);
  assert.equal(snapshot.tone, 'behind');
});

test('entry pace stays stable while time in the current zone advances', () => {
  const base = {
    campaignProfile: 'legacy-0.5' as const,
    runHistory: [savedRun('fast', 5 * 60 * 60_000)],
    zoneId: 'zone-3',
    currentZoneEntryElapsedMs: 91 * 60_000,
    currentActStartElapsedMs: 60 * 60_000,
    currentAct: 2 as const,
    targetRunTimeMs: null,
    timerStatus: 'running' as const
  };
  const first = getRunPaceSnapshot({
    ...base,
    currentRunElapsedMs: 91 * 60_000,
    currentActElapsedMs: 31 * 60_000
  });
  const later = getRunPaceSnapshot({
    ...base,
    currentRunElapsedMs: 92 * 60_000,
    currentActElapsedMs: 32 * 60_000
  });

  assert.equal(first.checkpointDeltaMs, 1 * 60_000);
  assert.equal(later.checkpointDeltaMs, 1 * 60_000);
  assert.equal(first.actDeltaMs, 1 * 60_000);
  assert.equal(later.actDeltaMs, 1 * 60_000);
});

test('live pace stays empty until the timer is active or a comparable checkpoint exists', () => {
  const notStarted = getRunPaceSnapshot({
    campaignProfile: 'legacy-0.5' as const,
    runHistory: [savedRun('fast', 5 * 60 * 60_000)],
    zoneId: 'zone-3',
    currentRunElapsedMs: 0,
    currentAct: 1,
    currentActElapsedMs: 0,
    targetRunTimeMs: null,
    timerStatus: 'not_started'
  });
  const missingZone = getRunPaceSnapshot({
    campaignProfile: 'legacy-0.5' as const,
    runHistory: [savedRun('fast', 5 * 60 * 60_000)],
    zoneId: 'unknown-zone',
    currentRunElapsedMs: 100 * 60_000,
    currentZoneEntryElapsedMs: 100 * 60_000,
    currentActStartElapsedMs: 60 * 60_000,
    currentAct: 1,
    currentActElapsedMs: 35 * 60_000,
    targetRunTimeMs: null,
    timerStatus: 'running'
  });

  assert.equal(notStarted.referenceRun, null);
  assert.equal(notStarted.projectedFinishMs, null);
  assert.equal(missingZone.referenceRun, null);
  assert.equal(missingZone.checkpointDeltaMs, null);
});

test('signed pace formatting makes direction explicit', () => {
  assert.equal(formatSignedPaceDuration(-65_000), '−01:05');
  assert.equal(formatSignedPaceDuration(65_000), '+01:05');
  assert.equal(formatSignedPaceDuration(0), '±00:00');
  assert.equal(formatSignedPaceDuration(null), '—');
});


test('current pace defaults to release 1.0 instead of retired history', () => {
  const old = savedRun('old', 6 * 60 * 60_000, 'paused');
  const release: SavedRunHistoryEntry = { ...old, id: 'release', campaignProfile: 'release-1.0' };
  const pace = getRunPaceSnapshot({
    runHistory: [old, release], zoneId: 'zone-3', currentRunElapsedMs: 100 * 60_000,
    currentZoneEntryElapsedMs: 100 * 60_000,
    currentActStartElapsedMs: 60 * 60_000,
    currentAct: 2, currentActElapsedMs: 40 * 60_000, targetRunTimeMs: null, timerStatus: 'running'
  });
  assert.equal(pace.referenceRun?.id, 'release');
});
