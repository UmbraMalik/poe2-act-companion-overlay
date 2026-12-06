import test from 'node:test';
import assert from 'node:assert/strict';
import { getCampaignXpGap } from '../src/shared/campaign-xp';
import { getCampaignXpStatus } from '../src/renderer/companion-helpers';
import { extractGeneratedAreaLevel } from '../src/main/services/log-parser';
import { createTestAppInstance, getZoneById, loadGuideService } from './helpers/zoneTestUtils';
import type { GuideService } from '../src/main/services/guide-service';
import { ZoneMatchExtractor } from '../src/main/services/zone-match-extractor';

const generation = (level: number) => `Generating level ${level} area "G1_11" with seed 123`;
const grounds = '[SCENE] Set Source [Hunting Grounds]';

test('XP threshold increases only at full multiples of 16', () => {
  for (const [level, threshold] of [[1, 3], [15, 3], [16, 4], [31, 4], [32, 5], [47, 5], [48, 6], [63, 6], [64, 7]]) {
    assert.equal(getCampaignXpGap(level, level)?.threshold, threshold);
  }
});
test('XP gap is symmetric, including the exact boundary', () => {
  for (const [area, excess] of [[19, 1], [20, 0], [24, 0], [28, 0], [29, 1], [32, 4]]) {
    assert.equal(getCampaignXpGap(24, area)?.excess, excess);
  }
  assert.equal(getCampaignXpGap(1, 1)?.minimumAreaLevel, 1);
});
test('missing, fractional, non-finite and out-of-model levels stay unknown', () => {
  for (const value of [null, undefined, NaN, Infinity, 0, -1, 24.5, 66]) {
    assert.equal(getCampaignXpGap(24, value), null);
    assert.equal(getCampaignXpGap(value ?? null, 24), null);
  }
});
test('area level is extracted from complete generation records only', () => {
  assert.equal(extractGeneratedAreaLevel(generation(11)), 11);
  assert.equal(extractGeneratedAreaLevel(grounds), null);
  assert.equal(extractGeneratedAreaLevel(generation(0)), null);
  assert.equal(extractGeneratedAreaLevel(generation(999)), null);
});
test('pending area level follows the matched scene and cannot leak to the next zone', () => {
  const extractor = new ZoneMatchExtractor(loadGuideService() as unknown as GuideService);
  assert.equal(extractor.extractFromLogLine(generation(11)), null);
  assert.equal(extractor.extractFromLogLine('[SCENE] Set Source [Act 1]'), null);
  assert.equal(extractor.extractFromLogLine(grounds)?.areaLevel, 11);
  assert.equal(extractor.extractFromLogLine('[SCENE] Set Source [Freythorn]')?.areaLevel, null);
  extractor.extractFromLogLine(generation(11));
  extractor.reset();
  assert.equal(extractor.extractFromLogLine(grounds)?.areaLevel, null);
});
test('a new generation replaces the pending level and an unmatched area cannot claim it', () => {
  const extractor = new ZoneMatchExtractor(loadGuideService() as unknown as GuideService);
  extractor.extractFromLogLine(generation(10));
  extractor.extractFromLogLine(generation(12));
  assert.equal(extractor.extractFromLogLine(grounds)?.areaLevel, 12);
  extractor.extractFromLogLine('Generating level 49 area "UNKNOWN_AREA_XYZ" with seed 1');
  assert.equal(extractor.extractFromLogLine(grounds)?.areaLevel, null);
});
test('XP labels use the actual area level, not the recommended level; RU and EN are localized', () => {
  const guide = getZoneById('a1_hunting_grounds')!;
  const snapshot = {
    currentGuideEntry: guide,
    currentZone: { rawZoneName: guide.zone_en, guide, sceneKind: 'gameplay' as const, actHint: guide.act, areaLevel: 29 },
    config: { currentLevel: 24 }
  };
  assert.equal(getCampaignXpStatus(snapshot, 'en')?.penalty, true);
  assert.match(getCampaignXpStatus(snapshot, 'en')!.longLabel, /Area 29.*±4.*1 levels/);
  assert.match(getCampaignXpStatus(snapshot, 'ru')!.shortLabel, /штраф.*1/);
  snapshot.currentZone.areaLevel = 28;
  assert.equal(getCampaignXpStatus(snapshot, 'ru')?.penalty, false);
  assert.equal(getCampaignXpStatus({ ...snapshot, currentZone: { ...snapshot.currentZone, areaLevel: null } }, 'en')?.penalty, null);
  assert.equal(getCampaignXpStatus({ ...snapshot, currentZone: { ...snapshot.currentZone, sceneKind: 'town' } }, 'en'), null);
});
test('live log propagates the matched level to both snapshots and duplicate names do not clear it', () => {
  const app = createTestAppInstance();
  app.processRunTimerActivityFromLogLine(generation(11), 'append');
  app.processRunTimerActivityFromLogLine(grounds, 'append');
  assert.equal(app.getSnapshot().currentZone.areaLevel, 11);
  assert.equal(app.getOverlaySnapshot().currentZone.areaLevel, 11);
  app.processRunTimerActivityFromLogLine(grounds, 'append');
  assert.equal(app.getSnapshot().currentZone.areaLevel, 11);
  const before = app.getSnapshot().config.runTimer;
  app.processRunTimerActivityFromLogLine(generation(12), 'append');
  app.processRunTimerActivityFromLogLine(grounds, 'append');
  assert.equal(app.getSnapshot().currentZone.areaLevel, 12);
  assert.deepEqual(app.getSnapshot().config.runTimer, before);
  app.processRunTimerActivityFromLogLine('[SCENE] Set Source [Freythorn]', 'append');
  assert.equal(app.getSnapshot().currentZone.areaLevel ?? null, null);
});
test('bootstrap captures area level; town and simulation clear it', () => {
  const app = createTestAppInstance();
  app.processRunTimerActivityFromLogLine(generation(11), 'bootstrap');
  app.processRunTimerActivityFromLogLine(grounds, 'bootstrap');
  assert.equal(app.getSnapshot().currentZone.areaLevel, 11);
  app.processRunTimerActivityFromLogLine('[SCENE] Set Source [Clearfell Encampment]', 'append');
  assert.equal(app.getSnapshot().currentZone.areaLevel ?? null, null);
  app.setCurrentZone('Hunting Grounds', 'simulation', getZoneById('a1_hunting_grounds'));
  assert.equal(app.getSnapshot().currentZone.areaLevel ?? null, null);
});

test('Grim Tangle shows the real level-gap result when the log includes the area level', () => {
  const extractor = new ZoneMatchExtractor(loadGuideService() as unknown as GuideService);
  const guide = getZoneById('a1_grim_tangle')!;
  // Synthetic area level for regression testing, not a claim about the live game.
  extractor.extractFromLogLine('Generating level 6 area "G1_6" with seed 123');
  const match = extractor.extractFromLogLine('[SCENE] Set Source [Grim Tangle]');
  assert.equal(match?.guide?.id, guide.id);
  assert.equal(match?.areaLevel, 6);
  const snapshot = {
    currentGuideEntry: guide,
    currentZone: { rawZoneName: guide.zone_en, guide, sceneKind: 'gameplay' as const, actHint: guide.act, areaLevel: match!.areaLevel },
    config: { currentLevel: 2 }
  };
  assert.equal(getCampaignXpStatus(snapshot, 'ru')?.penalty, true);
  assert.equal(getCampaignXpStatus({ ...snapshot, currentZone: { ...snapshot.currentZone, areaLevel: null } }, 'ru')?.shortLabel, 'XP: нет данных');
  assert.equal(getCampaignXpStatus({ ...snapshot, currentZone: { ...snapshot.currentZone, areaLevel: null } }, 'en')?.shortLabel, 'XP: no data');
});
