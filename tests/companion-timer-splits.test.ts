import test from 'node:test';
import assert from 'node:assert/strict';
import { getTimerSplitOverview } from '../src/renderer/companion-timer-splits';
import type { ActTimeRow } from '../src/renderer/companion-helpers';
const row = (act: number, elapsedMs: number, timestamp: number | null, status: ActTimeRow['status'] = 'finished'): ActTimeRow => ({act, elapsedMs, totalElapsedMs: elapsedMs, timestamp, status});

test('release campaign shows six acts and excludes the active split from recorded counts', () => {
  const model = getTimerSplitOverview([row(1, 30, 1), row(2, 80, null, 'current')], 'release-1.0');
  assert.equal(model.acts.length, 6); assert.equal(model.recorded, 1);
  assert.equal(model.last?.act, 1); assert.equal(model.longest?.act, 1);
  assert.equal(model.acts[1].row?.status, 'current'); assert.equal(model.acts[2].row, null);
});
test('legacy Interludes occupy slot five, with endgame separately recorded', () => {
  const model = getTimerSplitOverview([row(5, 40, 1), row(6, 90, 2)], 'legacy-0.5');
  assert.equal(model.count, 5); assert.equal(model.recorded, 1); assert.equal(model.endgame?.act, 6);
  assert.equal(model.last?.act, 6); assert.equal(model.longest?.act, 5);
});
test('release Act six is not endgame and endgame does not inflate campaign totals', () => {
  const model = getTimerSplitOverview([row(6, 40, 1), row(7, 90, 2)], 'release-1.0');
  assert.equal(model.acts[5].row?.act, 6); assert.equal(model.endgame?.act, 7); assert.equal(model.recorded, 1); assert.equal(model.longest?.act, 6);
});
test('last recorded split is selected by timestamp, not act number', () => {
  const model = getTimerSplitOverview([row(1, 80, 9), row(4, 90, 3)], 'release-1.0');
  assert.equal(model.last?.act, 1); assert.equal(model.longest?.act, 4);
});
test('duplicate rows prefer recorded split and newest recorded entry without double counting', () => {
  const model = getTimerSplitOverview([row(1, 30, 1), row(1, 40, 2), row(1, 999, null, 'current')], 'release-1.0');
  assert.equal(model.recorded, 1); assert.equal(model.acts[0].row?.elapsedMs, 40);
});
test('empty and invalid rows do not manufacture recorded splits', () => {
  const model = getTimerSplitOverview([row(0, 30, 1), row(8, 30, 1), row(1.5, 30, 1)], 'release-1.0');
  assert.equal(model.recorded, 0); assert.equal(model.last, null); assert.equal(model.longest, null);
  assert.ok(model.acts.every(act => act.row === null));
});
