import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActTimeRow } from '../src/renderer/companion-helpers';
import { getActTimesPresentation } from '../src/renderer/companion-act-times-model';

const row = (act: number, elapsedMs: number, timestamp: number | null, status: ActTimeRow['status'] = 'finished', totalElapsedMs = elapsedMs): ActTimeRow => ({ act, elapsedMs, totalElapsedMs, timestamp, status });

test('compares only finished campaign splits and preserves cumulative totals', () => {
  const model = getActTimesPresentation([row(1, 60_000, 1), row(2, 120_000, 2, 'finished', 180_000), row(3, 900_000, null, 'current', 1_080_000), row(7, 4_000_000, 3)], 'release-1.0');
  assert.equal(model.recorded, 2);
  assert.equal(model.averageMs, 90_000);
  assert.equal(model.fastestMs, 60_000);
  assert.equal(model.slowestMs, 120_000);
  assert.equal(model.acts[0].share, 50);
  assert.equal(model.acts[0].deltaMs, -30_000);
  assert.equal(model.acts[0].rank, 'fastest');
  assert.equal(model.acts[1].rank, 'slowest');
  assert.equal(model.acts[1].row?.totalElapsedMs, 180_000);
  assert.equal(model.acts[2].share, null);
  assert.equal(model.acts[2].deltaMs, null);
  assert.equal(model.endgame?.act, 7);
});

test('release includes acts five and six without inventing times; old profile has five slots', () => {
  const release = getActTimesPresentation([], 'release-1.0');
  assert.equal(release.acts.length, 6);
  assert.equal(release.recorded, 0);
  assert.equal(release.averageMs, null);
  assert.ok(release.acts.every(entry => entry.row === null && entry.deltaMs === null));
  const legacy = getActTimesPresentation([row(5, 60, 1), row(6, 80, 2)], 'legacy-0.5');
  assert.equal(legacy.acts.length, 5);
  assert.equal(legacy.recorded, 1);
  assert.equal(legacy.slowestMs, 60);
  assert.equal(legacy.endgame?.act, 6);
});

test('equal durations and single splits are not marked simultaneously fastest and longest', () => {
  const tied = getActTimesPresentation([row(1, 60, 1), row(2, 60, 2)], 'release-1.0');
  assert.equal(tied.fastest.length, 2);
  assert.equal(tied.slowest.length, 2);
  assert.ok(tied.acts.every(entry => entry.rank === null));
  const single = getActTimesPresentation([row(1, 60, 1)], 'release-1.0');
  assert.equal(single.acts[0].rank, null);
});

test('zero-duration recorded splits count but do not distort speed comparisons', () => {
  const model = getActTimesPresentation([row(1, 0, 1), row(2, 100, 2)], 'release-1.0');
  assert.equal(model.recorded, 2);
  assert.equal(model.comparableCount, 1);
  assert.equal(model.averageMs, 100);
  assert.equal(model.acts[0].share, null);
  assert.equal(model.acts[0].rank, null);
});

test('invalid and synthetic finished rows are excluded; duplicates use recorded row', () => {
  const model = getActTimesPresentation([row(1, 60, 1), row(1, 80, 2), row(1, 1000, null, 'current'), row(2, 20, null), row(3, NaN, 3), row(4, -1, 4)], 'release-1.0');
  assert.equal(model.recorded, 1);
  assert.equal(model.averageMs, 80);
  assert.equal(model.acts[0].row?.elapsedMs, 80);
  assert.equal(model.acts[1].row, null);
  assert.equal(model.last?.act, 1);
});

test('last recorded split follows timestamp, not act order', () => {
  const model = getActTimesPresentation([row(2, 100, 10), row(4, 90, 8)], 'release-1.0');
  assert.equal(model.last?.act, 2);
});
