import test from 'node:test';
import assert from 'node:assert/strict';
import type { GuideEntry } from '../src/shared/types';
import type { RouteZoneStatus } from '../src/renderer/companion-helpers';
import { getNowRouteProgress } from '../src/renderer/current-run-hub-model';
import { getRouteListNextIndex, getRouteListStatusLabel, getRouteListTaskIcon, hasUnclaimedVisitedBonus } from '../src/renderer/route-list-polish';

const zone = (id: string, status: RouteZoneStatus['status']) => ({ guide: { id } as GuideEntry, status });

test('returning to a visited act retains the next step even when visited already', () => {
  const progress = getNowRouteProgress([zone('a', 'visited'), zone('b', 'current'), zone('c', 'visited'), zone('d', 'completed')], []);
  assert.equal(getRouteListNextIndex(progress), 2);
  assert.equal(progress.currentCount, 4);
});

test('without a current zone, show first unresolved zone rather than infer completion by act order', () => {
  const progress = getNowRouteProgress([zone('a', 'visited'), zone('b', 'pending'), zone('c', 'visited')], []);
  assert.equal(getRouteListNextIndex(progress), 1);
  assert.equal(progress.currentCount, 2);
});

test('empty route, last step, and entirely marked route do not invent a next index', () => {
  assert.equal(getRouteListNextIndex(getNowRouteProgress([], [])), -1);
  assert.equal(getRouteListNextIndex(getNowRouteProgress([zone('a', 'current')], [])), -1);
  assert.equal(getRouteListNextIndex(getNowRouteProgress([zone('a', 'completed')], [])), -1);
});

test('unclaimed bonus is distinct from visiting a zone and from current or future bonus', () => {
  assert.equal(hasUnclaimedVisitedBonus(true, 'visited', [{ done: false }]), true);
  assert.equal(hasUnclaimedVisitedBonus(true, 'completed', [{ done: true }, { done: false }]), true);
  assert.equal(hasUnclaimedVisitedBonus(true, 'missed', [{ done: false }]), true);
  assert.equal(hasUnclaimedVisitedBonus(true, 'current', [{ done: false }]), false);
  assert.equal(hasUnclaimedVisitedBonus(false, 'pending', [{ done: false }]), false);
  assert.equal(hasUnclaimedVisitedBonus(false, 'missed', [{ done: false }]), false);
  assert.equal(hasUnclaimedVisitedBonus(true, 'visited', [{ done: true }]), false);
  assert.equal(hasUnclaimedVisitedBonus(true, 'visited', []), false);
});

test('labels distinguish visited from marked tasks in both languages', () => {
  for (const language of ['ru', 'en'] as const) {
    const statuses = ['current', 'visited', 'completed', 'missed', 'pending'] as const;
    assert.equal(new Set(statuses.map((status) => getRouteListStatusLabel(status, language))).size, 5);
  }
});

test('icons derive from checklist types, not localized text', () => {
  assert.equal(getRouteListTaskIcon('boss'), 'swords');
  for (const type of ['permanent_reward', 'passive', 'resistance', 'spirit', 'life', 'mana'] as const) assert.equal(getRouteListTaskIcon(type), 'diamond');
  for (const type of ['reward', 'currency', 'crafting'] as const) assert.equal(getRouteListTaskIcon(type), 'gift');
  assert.equal(getRouteListTaskIcon('route_task'), 'compass');
  assert.equal(getRouteListTaskIcon(), 'compass');
});
