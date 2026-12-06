import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import { campaignSplitTime, getCampaignCompletion, getCompanionNotices, getNewRecordedSplits, achievementKindForNotice } from '../src/renderer/companion-polish-model';
import type { AppSnapshot, RunTimerState, CampaignProfile } from '../src/shared/types';

const timer = (count: number, patch: Partial<RunTimerState> = {}): RunTimerState => ({ ...DEFAULT_RUN_TIMER, status: 'running', startedAt: 100, actSplits: Array.from({length: count}, (_, i) => ({act:i+1,elapsedMs:(i+1)*1000,timestamp:100+(i+1)*1000})), ...patch });
const snapshot = (runTimer: RunTimerState, profile: CampaignProfile = 'release-1.0', actHint = 6): AppSnapshot => ({
  config: {campaignProfile: profile, runTimer, currentLevel: 8, campaignBonusProgress: {}, runHistory: []},
  currentZone: {actHint, sceneKind:'gameplay', areaLevel:11}, currentGuideEntry: {}, runtime:{lastZoneSource:'log',lastGameplayAct:actHint}, vendorCheckpoints:[], powerSpikes:[], campaignBonuses:[]
} as unknown as AppSnapshot);

test('campaign uses five legacy or six release splits, not T15', () => {
  assert.equal(campaignSplitTime(timer(5),'legacy-0.5'),5000);
  assert.equal(campaignSplitTime(timer(5),'release-1.0'),null);
  assert.equal(campaignSplitTime(timer(7),'release-1.0'),6000);
});
test('manual finish of the last act and missing splits do not prove completion', () => {
  assert.equal(campaignSplitTime(timer(6,{status:'finished',finishedAt:6100}),'release-1.0'),null);
  const incomplete = timer(6); incomplete.actSplits.splice(2,1);
  assert.equal(campaignSplitTime(incomplete,'release-1.0'),null);
  assert.equal(campaignSplitTime(timer(6,{mixedCampaignProfiles:true}),'release-1.0'),null);
});
test('completion needs endgame evidence, never a simulated transition', () => {
  assert.equal(getCampaignCompletion(snapshot(timer(6))),null);
  const cleared = snapshot(timer(6),'release-1.0',7);
  assert.equal(getCampaignCompletion(cleared)?.elapsed,6000);
  cleared.runtime.lastZoneSource = 'simulation';
  assert.equal(getCampaignCompletion(cleared),null);
});
test('recorded splits only: no feedback for a return to a previous zone or manual finish', () => {
  assert.deepEqual(getNewRecordedSplits(timer(2),timer(2),'release-1.0'),[]);
  assert.deepEqual(getNewRecordedSplits(timer(2),timer(3,{finishedAt:3100,status:'finished'}),'release-1.0'),[]);
  assert.equal(getNewRecordedSplits(timer(2),timer(3),'release-1.0')[0].act,3);
  assert.deepEqual(getNewRecordedSplits(timer(2),timer(3,{startedAt:101}),'release-1.0'),[]);
});
test('mount, profile changes, and repeats never replay notices', () => {
  const old = snapshot(timer(1)), next = snapshot(timer(2));
  assert.deepEqual(getCompanionNotices(null,next),[]);
  assert.deepEqual(getCompanionNotices(next,next),[]);
  assert.deepEqual(getCompanionNotices(snapshot(timer(1),'legacy-0.5'),next),[]);
  assert.deepEqual(getCompanionNotices(old,next).map(e=>e.kind),['split']);
});
test('XP notice fires only when entering penalty state', () => {
  const old = snapshot(timer(1)), next = snapshot(timer(1)); next.config.currentLevel = 3;
  assert.deepEqual(getCompanionNotices(old,next).map(e=>e.kind),['xp']);
  assert.deepEqual(getCompanionNotices(next,next),[]);
});
test('campaign event fires on transition, not each snapshot', () => {
  const old = snapshot(timer(5)), next = snapshot(timer(6),'release-1.0',7);
  assert.deepEqual(getCompanionNotices(old,next).map(e=>e.kind),['split','campaign']);
  assert.deepEqual(getCompanionNotices(next,next),[]);
});

test('achievement seals decorate only real completion, split, record and bonus notices', () => {
  assert.equal(achievementKindForNotice('campaign'), 'act');
  assert.equal(achievementKindForNotice('split'), 'act');
  assert.equal(achievementKindForNotice('record'), 'record');
  assert.equal(achievementKindForNotice('bonus'), 'reward');
  assert.equal(achievementKindForNotice('xp'), null);
  assert.equal(achievementKindForNotice('reminder'), null);
  const old = snapshot(timer(1)), next = snapshot(timer(2));
  assert.deepEqual(getCompanionNotices(old, next).map(e => achievementKindForNotice(e.kind)), ['act']);
  assert.deepEqual(getCompanionNotices(next, next), []);
  next.runtime.lastZoneSource = 'simulation';
  assert.deepEqual(getCompanionNotices(old, next), []);
});
