import test from 'node:test';
import assert from 'node:assert/strict';
import { getCampaignActCount, getEndgameT15Act, isGuideInCampaign, isCampaignBonusInProfile, normalizeCampaignProfile } from '../src/shared/campaign-profile';
import { isEndgameT15Act } from '../src/shared/timers';
import { inferActHintFromInternalAreaId, inferActHintFromTownScene } from '../src/main/scene-classifier';
import { normalizeAppConfig, normalizeSavedRunHistoryEntry } from '../src/main/services/config-store';
import { DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import type { AppSnapshot, RunTimerState } from '../src/shared/types';
import { invokeIpcHandlerWithEvent, mockIpcEvent, resetElectronMockState } from './helpers/electron-mock';
import { createTestAppInstance } from './helpers/zoneTestUtils';

test('legacy act 5 and endgame 6 stay intact while 1.0 separates act 6 from endgame 7', () => {
  assert.equal(getCampaignActCount('legacy-0.5'), 5);
  assert.equal(getCampaignActCount('release-1.0'), 6);
  assert.equal(getEndgameT15Act('legacy-0.5'), 6);
  assert.equal(getEndgameT15Act('release-1.0'), 7);
  assert.equal(isEndgameT15Act(6, 'release-1.0'), false);
  assert.equal(isEndgameT15Act(7, 'release-1.0'), true);
  assert.equal(isEndgameT15Act(6, 'legacy-0.5'), true);
});

test('old interlude guides do not masquerade as new act 5', () => {
  assert.equal(isGuideInCampaign({ act: 5 }, 'legacy-0.5'), true);
  assert.equal(isGuideInCampaign({ act: 'interlude' }, 'release-1.0'), false);
  assert.equal(isGuideInCampaign({ act: 5 }, 'release-1.0'), false);
  assert.equal(isGuideInCampaign({ act: 4 }, 'release-1.0'), true);
  assert.equal(isGuideInCampaign({ act: 5, campaignProfiles: ['release-1.0'] }, 'release-1.0'), true);
});

test('area inference routes new release act 6 but never repurposes old P3 areas', () => {
  assert.equal(inferActHintFromInternalAreaId('C_G6_1', 'release-1.0'), 6);
  assert.equal(inferActHintFromInternalAreaId('P3_2', 'release-1.0'), null);
  assert.equal(inferActHintFromInternalAreaId('P3_2', 'legacy-0.5'), 5);
  assert.equal(inferActHintFromTownScene('ziggurat refuge', 'release-1.0'), 7);
});

test('older configs and saved history entries get the original campaign profile', () => {
  assert.equal(normalizeCampaignProfile(undefined), 'legacy-0.5');
  const config = normalizeAppConfig({});
  assert.equal(config.campaignProfile, 'legacy-0.5');
  const entry = normalizeSavedRunHistoryEntry({ id: 'old', savedAt: 100, totalElapsedMs: 1234, currentAct: 6 });
  assert.equal(entry?.campaignProfile, 'legacy-0.5');
});

test('new Act 5 bonuses and explicit provisional rewards are allowed; other legacy rewards stay hidden', () => {
  assert.equal(isCampaignBonusInProfile({ act: 5 }, 'release-1.0'), false);
  assert.equal(isCampaignBonusInProfile({ act: 5, releaseActs56Preview: true }, 'release-1.0'), true);
  assert.equal(isCampaignBonusInProfile({ act: 'interlude' }, 'release-1.0'), false);
  assert.equal(isCampaignBonusInProfile({ act: 5, campaignProfiles: ['release-1.0'] }, 'release-1.0'), true);
  assert.equal(isCampaignBonusInProfile({ act: 5, campaignProfiles: ['release-1.0'] }, 'legacy-0.5'), false);
  assert.equal(isCampaignBonusInProfile({ act: 6, campaignProfiles: ['release-1.0'] }, 'release-1.0'), true);
  assert.equal(isCampaignBonusInProfile({ act: 2 }, 'release-1.0'), true);
});

for (const status of ['not_started', 'armed', 'running', 'paused', 'finished'] as const) {
  test(`settings IPC switches campaign profiles in both directions without changing the ${status} timer`, async () => {
    resetElectronMockState();
    const app = createTestAppInstance() as any;
    const { BrowserWindow } = require('electron') as typeof import('electron');
    app.settingsWindow = new BrowserWindow();
    const event = mockIpcEvent(app.settingsWindow, 'settings');
    const timer: RunTimerState = {
      ...DEFAULT_RUN_TIMER,
      status,
      ...(status === 'running' || status === 'paused' || status === 'finished' ? {
        startedAt: 1000,
        resumedAt: status === 'running' ? 3000 : null,
        pausedAt: status === 'paused' ? 4000 : null,
        finishedAt: status === 'finished' ? 4000 : null,
        elapsedMs: 2000,
        actSplits: [{ act: 1, elapsedMs: 1000, timestamp: 2000 }]
      } : {})
    };
    app.config = app.configStore.update({ campaignProfile: 'legacy-0.5', runTimer: timer });
    const before = app.getSnapshot().config;
    app.registerIpc();
    for (const profile of ['release-1.0', 'legacy-0.5'] as const) {
      const snapshot = await invokeIpcHandlerWithEvent<AppSnapshot>('app:update-settings', event, { campaignProfile: profile });
      assert.equal(snapshot.config.campaignProfile, profile);
      const { mixedCampaignProfiles, ...unchangedTimer } = snapshot.config.runTimer;
      assert.deepEqual(unchangedTimer, before.runTimer);
      assert.equal(mixedCampaignProfiles, status === 'running' || status === 'paused' || status === 'finished' ? true : undefined);
      assert.deepEqual(snapshot.config.townTimer, before.townTimer);
      assert.deepEqual(snapshot.config.zoneProgress, before.zoneProgress);
      assert.deepEqual(snapshot.config.campaignBonusProgress, before.campaignBonusProgress);
      assert.deepEqual(snapshot.config.runHistory, before.runHistory);
      assert.deepEqual(snapshot.config.bestRunsByProfile, before.bestRunsByProfile);
    }
  });
}
