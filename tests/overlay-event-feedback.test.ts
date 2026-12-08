import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import { EMPTY_OVERLAY_EVENTS, getCompletedActDuration, getOverlayFeedbackEvents, type OverlayFeedbackFrame } from '../src/renderer/overlay-event-feedback';
import type { RunTimerActSplit, SavedRunHistoryEntry } from '../src/shared/types';
const split = (act: number, elapsedMs: number): RunTimerActSplit => ({ act, elapsedMs, timestamp: 1000 + elapsedMs });
const frame = (patch: Partial<OverlayFeedbackFrame> = {}): OverlayFeedbackFrame => ({
  profile: 'release-1.0', timer: { ...DEFAULT_RUN_TIMER, startedAt: 1000, status: 'running', actSplits: [split(1, 100)] },
  bonusIds: [], xpPenalty: false, level: 10, reminders: [{id: 'a', level: 12}], history: [], bestSplits: [], ...patch
});
const act2 = (elapsedMs: number) => ({ ...frame().timer, actSplits: [split(1, 100), split(2, elapsedMs)] });
const saved = (profile: OverlayFeedbackFrame['profile'], startedAt: number, splits: RunTimerActSplit[]): SavedRunHistoryEntry => ({
  campaignProfile: profile, id: `saved-${startedAt}`, label: '', savedAt: 10000, totalElapsedMs: 1000, currentAct: 2,
  status: 'finished', actSplits: splits, longestZones: [], zoneTimeHistory: [], runTimer: { ...DEFAULT_RUN_TIMER, startedAt, actSplits: splits }
});
test('initial snapshot, profile switch and different run never replay old events', () => {
  const next = frame({bonusIds: ['b'], xpPenalty: true, level: 12});
  assert.deepEqual(getOverlayFeedbackEvents(null, next), EMPTY_OVERLAY_EVENTS);
  assert.deepEqual(getOverlayFeedbackEvents(frame({profile: 'legacy-0.5'}), next), EMPTY_OVERLAY_EVENTS);
  assert.deepEqual(getOverlayFeedbackEvents(frame({timer: {...frame().timer, startedAt: 3}}), next), EMPTY_OVERLAY_EVENTS);
});
test('bonus and XP trigger only on transition; removal does not flash', () => {
  const old = frame(), next = frame({bonusIds: ['b'], xpPenalty: true});
  assert.deepEqual(getOverlayFeedbackEvents(old, next), {bonus: true, record: false, xp: true, reminders: []});
  assert.deepEqual(getOverlayFeedbackEvents(next, next), EMPTY_OVERLAY_EVENTS);
  assert.deepEqual(getOverlayFeedbackEvents(next, old), EMPTY_OVERLAY_EVENTS);
});
test('new reminder range and reaching an existing reminder level trigger once', () => {
  const old = frame(), next = frame({level: 12, reminders: [{id:'a',level:12}, {id:'b',level:14}]});
  assert.deepEqual(getOverlayFeedbackEvents(old,next).reminders, ['a','b']);
  assert.deepEqual(getOverlayFeedbackEvents(next,next).reminders, []);
  assert.deepEqual(getOverlayFeedbackEvents(next,old).reminders, []);
});
test('act duration uses cumulative split difference and rejects missing or invalid values', () => {
  assert.equal(getCompletedActDuration([split(1,100),split(2,250)],2),150);
  assert.equal(getCompletedActDuration([split(2,250)],2),null);
  assert.equal(getCompletedActDuration([split(1,100),split(2,99)],2),null);
});
test('new act PB must beat every comparable historical split; no repeat on same act', () => {
  const old = frame({bestSplits:[split(1,80),split(2,300)], history:[saved('release-1.0', 99, [split(1,100),split(2,250)])]});
  const next = frame({timer:act2(240)});
  assert.equal(getOverlayFeedbackEvents(old,next).record,true);
  assert.equal(getOverlayFeedbackEvents(old,frame({timer:act2(250)})).record,false);
  assert.equal(getOverlayFeedbackEvents(next,next).record,false);
});
test('no PB from wrong profile, same run, missing comparison, or uncompleted act', () => {
  const next = frame({timer:act2(200)});
  const old = frame({history:[saved('legacy-0.5',99,[split(1,100),split(2,400)]),saved('release-1.0',1000,[split(1,100),split(2,400)])]});
  assert.equal(getOverlayFeedbackEvents(old,next).record,false);
  assert.equal(getOverlayFeedbackEvents(frame({bestSplits:[split(2,500)]}),next).record,false);
  assert.equal(getOverlayFeedbackEvents(frame({timer:{...frame().timer,status:'paused'},bestSplits:[split(1,100),split(2,500)]}),next).record,false);
});
test('companion reached-only mode flashes crossed thresholds, never future or already reached ones', () => {
  const reminders = [{id:'old',level:8},{id:'a',level:10},{id:'b',level:11},{id:'c',level:16}];
  const old = frame({level:8, reminders, reminderTrigger:'reached'});
  const next = frame({level:11, reminders, reminderTrigger:'reached'});
  assert.deepEqual(getOverlayFeedbackEvents(old,next).reminders,['a','b']);
  assert.deepEqual(getOverlayFeedbackEvents(next,next).reminders,[]);
  assert.deepEqual(getOverlayFeedbackEvents(next,old).reminders,[]);
  assert.deepEqual(getOverlayFeedbackEvents(frame({level:null,reminders,reminderTrigger:'reached'}),next).reminders,[]);
});
