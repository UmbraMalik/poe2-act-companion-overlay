import test from 'node:test';
import { getCampaignBonuses } from './helpers/bonusTestUtils';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import { buildRunShareData, isSharePngDataUrl } from '../src/shared/run-share';
import type { AppConfig, CampaignBonusDefinition, SavedRunHistoryEntry, RunTimerState } from '../src/shared/types';
import { readText } from './helpers/loadJson';

const splits = Array.from({ length: 6 }, (_, index) => ({ act: index + 1, elapsedMs: (index + 1) * 1000, timestamp: (index + 1) * 2000 }));
const finished: RunTimerState = { ...DEFAULT_RUN_TIMER, status: 'finished', finishReason: 'endgame_t15', elapsedMs: 6000, actSplits: splits, finishedAt: 12000, pauseCount: 2 };
const bonuses = [{ id: 'one', act: 1 }, { id: 'two', act: 2 }, { id: 'release', act: 5, campaignProfiles: ['release-1.0'] }] as CampaignBonusDefinition[];
const progress = { one: { state: 'done' as const, timestamp: '2026-12-06', detectedBy: 'manual' as const, logLine: 'secret' } };
const config: AppConfig = { ...DEFAULT_CONFIG, campaignProfile: 'legacy-0.5', currentLevel: 34, campaignBonusProgress: progress, runTimer: finished,
  lastRunSummary: { totalElapsedMs: 6000, finishedAt: 12000, actSplits: splits, missedRequiredRewards: [], skippedRequiredItems: [], unfinishedChecklistItems: [], pauseCount: 2, longestZones: [], townTimeTotalMs: 0, isNewPb: true } };
const previousSplits = splits.map(split => ({ ...split, elapsedMs: split.elapsedMs * 2, timestamp: split.timestamp - 12000 }));
const prior: SavedRunHistoryEntry = { id: 'prior', label: 'private name', savedAt: 1, campaignProfile: 'legacy-0.5', totalElapsedMs: 12000, currentAct: 6, status: 'finished', actSplits: previousSplits, longestZones: [], zoneTimeHistory: [], runTimer: { ...finished, elapsedMs: 12000, actSplits: previousSplits, finishedAt: 1 } };

test('finished card uses confirmed T15 and same-profile earlier PB', () => {
  const data = buildRunShareData({ ...config, runHistory: [prior] }, bonuses, null)!;
  assert.equal(data.outcome, 't15'); assert.equal(data.personalBest, true); assert.equal(data.previousBestDeltaMs, -6000);
  assert.deepEqual(data.bonuses, { done: 1, total: 2 }); assert.equal(data.level, 34); assert.equal(data.completedActs, 5);
  assert.equal(data.pauses, 2); assert.doesNotMatch(JSON.stringify(data), /private|secret|logLine/);
});
test('manual finish does not become a PB or count its final synthetic split', () => {
  const timer: RunTimerState = { ...finished, finishReason: 'manual', finishedAt: 6000, actSplits: splits.slice(0, 3), elapsedMs: 3000 };
  const data = buildRunShareData({ ...config, runTimer: timer, lastRunSummary: { ...config.lastRunSummary!, actSplits: timer.actSplits, totalElapsedMs: 3000 } }, bonuses, null)!;
  assert.equal(data.outcome, 'saved'); assert.equal(data.completedActs, 2); assert.equal(data.personalBest, false);
});
test('archived run without progress never uses current character data', () => {
  const data = buildRunShareData({ ...config, runHistory: [prior] }, bonuses, 'prior')!;
  assert.equal(data.level, null); assert.equal(data.bonuses, null); assert.equal(data.personalBest, false);
  assert.equal(buildRunShareData(config, bonuses, 'missing'), null);
});
test('archived progress is used without exposing archived raw data', () => {
  const saved = { ...prior, progress: { lastZoneName: 'private', currentLevel: 65, zoneProgress: {}, visitedZones: [], campaignBonusProgress: progress, levelRemindersState: config.levelRemindersState } };
  const data = buildRunShareData({ ...config, runHistory: [saved] }, bonuses, 'prior')!;
  assert.equal(data.level, 65); assert.deepEqual(data.bonuses, { done: 1, total: 2 }); assert.doesNotMatch(JSON.stringify(data), /secret|private/);
});
test('mixed profile and unfinished current run do not advertise completion', () => {
  const mixed = buildRunShareData({ ...config, runTimer: { ...finished, mixedCampaignProfiles: true } }, bonuses, null)!;
  assert.equal(mixed.completedActs, null); assert.equal(mixed.outcome, 'saved'); assert.equal(mixed.personalBest, false); assert.equal(mixed.bonuses, null);
  assert.equal(buildRunShareData({ ...config, runTimer: { ...finished, status: 'running' } }, bonuses, null), null);
});
test('PNG input is bounded and cannot be an arbitrary data URL', () => {
  assert.equal(isSharePngDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  for (const bad of [null, 'file:///tmp/image.png', 'data:image/svg+xml;base64,iVBORw0KGgo=', 'data:image/png;base64,ABC', 'data:image/png;base64,iVBORw0KGgo' + 'A'.repeat(6_000_000)]) assert.equal(isSharePngDataUrl(bad), false);
});
test('Rive is dev-only, loaded locally and cleaned up; export IPC is role-scoped', () => {
  const page = readText('src/renderer/pages/SettingsPage.tsx');
  assert.match(page, /import\.meta\.env\.DEV \? lazy\(\(\) => import\('\.\.\/settings\/VisualEffectsLab'\)\) : null/);
  const rive = readText('src/renderer/settings/RiveDevPreview.tsx');
  assert.match(rive, /RuntimeLoader\.setWasmUrl\(wasm\.default\)/); assert.match(rive, /enableRiveAssetCDN: false/); assert.match(rive, /\.cleanup\(\)/);
  assert.match(readText('vite.config.ts'), /apply: 'serve'[\s\S]*?context\.path === '\/settings\.html'/);
  const ipc = readText('src/main/ipc-security.ts');
  assert.match(ipc, /allow\(\['companion'\], \['app:get-run-share-data'\]\)/);
  assert.match(ipc, /allow\(\['companion', 'settings'\], \['app:export-run-share-card'\]\)/);
});

test('achievement artwork stays finite, reduced-motion safe and confined to Companion and dev lab', () => {
  const artwork = readText('src/renderer/RunAchievement.tsx');
  const css = readText('src/renderer/styles/62-run-share.css');
  assert.match(artwork, /useId\(\)/);
  assert.match(artwork, /intensity !== 'off' && intensity !== 'subtle' && !compact/);
  assert.doesNotMatch(artwork, /setInterval|requestAnimationFrame|setTimeout|Math\.random/);
  assert.doesNotMatch(css, /animation[^;{}]*infinite/);
  assert.match(css, /prefers-reduced-motion:reduce[\s\S]*?animation:none/);
  assert.match(readText('src/renderer/CompanionFeedback.tsx'), /achievementKindForNotice\(event\.kind\)/);
  assert.match(readText('src/renderer/CompanionFeedback.tsx'), /kind && intensity !== 'off'/);
  assert.match(readText('src/renderer/CompanionHeader.tsx'), /<AchievementSeal kind="launch"/);
  assert.match(readText('src/renderer/settings/VisualEffectsLab.tsx'), /<AchievementSeal key=/);
  assert.doesNotMatch(readText('src/renderer/pages/OverlayPage.tsx'), /AchievementSeal|RunAchievement|RiveDevPreview/);
});

test('share date and individual times derive from recorded history, not current date or synthetic final split', () => {
  const data = buildRunShareData({...config,runHistory:[prior]}, bonuses,'prior')!;
  assert.equal(data.recordedAt, 1);
  assert.deepEqual(data.actTimes, Array.from({length:5}, (_,index)=>({act:index+1,durationMs:2000})));
  const timer: RunTimerState = {...finished,finishReason:'manual',finishedAt:6000,actSplits:splits.slice(0,3),elapsedMs:3000};
  const partial = buildRunShareData({...config,runTimer:timer,lastRunSummary:{...config.lastRunSummary!,actSplits:timer.actSplits,totalElapsedMs:3000}},bonuses,null)!;
  assert.deepEqual(partial.actTimes,[{act:1,durationMs:1000},{act:2,durationMs:1000}]);
});


test('release share cards count all 32 listed rewards using the real dataset', () => {
  const actual = getCampaignBonuses();
  const previewId = actual.find(b => b.releaseActs56Preview)!.id;
  const data = buildRunShareData({ ...config, campaignProfile: 'release-1.0', campaignBonusProgress: { [previewId]: progress.one } }, actual, null)!;
  assert.deepEqual(data.bonuses, { done: 1, total: 32 });
});
