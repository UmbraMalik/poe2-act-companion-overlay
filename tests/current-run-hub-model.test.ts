import test from 'node:test';
import assert from 'node:assert/strict';
import type { GuideEntry } from '../src/shared/types';
import type { RouteZoneStatus } from '../src/renderer/companion-helpers';
import { getCampaignXpGap } from '../src/shared/campaign-xp';
import { getNowRouteProgress, getNowXpScale } from '../src/renderer/current-run-hub-model';

const zone = (id: string, status: RouteZoneStatus['status']) => ({ guide: { id } as GuideEntry, status });

test('nonlinear route does not count skipped earlier zones', () => {
  const result = getNowRouteProgress([zone('a', 'pending'), zone('b', 'visited'), zone('c', 'pending'), zone('d', 'current')], []);
  assert.equal(result.currentIndex, 3);
  assert.equal(result.currentCount, 2);
  assert.equal(result.percent, 50);
});

test('visited missed zones count; unvisited missed zones do not', () => {
  const result = getNowRouteProgress([zone('a', 'missed'), zone('b', 'missed'), zone('c', 'completed'), zone('d', 'current')], [{ zoneId: 'a' }, { zoneId: 'a' }]);
  assert.equal(result.currentCount, 3);
  assert.equal(result.segments[0].counted, true);
  assert.equal(result.segments[1].counted, false);
});

test('empty and unknown route have no fabricated progress', () => {
  assert.deepEqual(getNowRouteProgress([], []), { segments: [], total: 0, currentCount: 0, percent: 0, currentIndex: -1 });
  assert.equal(getNowRouteProgress([zone('a', 'pending')], [{ zoneId: 'unrelated' }]).percent, 0);
});

test('safe range and both markers share an accurate scale', () => {
  const gap = getCampaignXpGap(24, 29)!;
  const scale = getNowXpScale(24, 29, gap);
  assert.equal(scale.min, 18);
  assert.equal(scale.max, 31);
  assert.ok(scale.safeStart < scale.character && scale.character < scale.safeEnd);
  assert.ok(scale.area > scale.safeEnd);
});

test('both boundaries and low-level cases remain in the scale', () => {
  for (const [character, area] of [[1, 1], [24, 20], [24, 28], [65, 1], [1, 65]]) {
    const gap = getCampaignXpGap(character, area)!;
    const scale = getNowXpScale(character, area, gap);
    for (const value of [scale.character, scale.area, scale.safeStart, scale.safeEnd]) assert.ok(value >= 0 && value <= 100);
    assert.equal(scale.area >= scale.safeStart && scale.area <= scale.safeEnd, gap.excess === 0);
  }
});
