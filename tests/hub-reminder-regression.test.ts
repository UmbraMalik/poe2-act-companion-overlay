import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestAppInstance, getGuideData, getZoneById } from './helpers/zoneTestUtils';
import { readJson } from './helpers/loadJson';
import { getRouteOverviewForAct } from '../src/renderer/companion-helpers';
import { getImportantOverlayLines, getOverlayUpcomingReminders } from '../src/renderer/pages/overlay-content';
import { getCompactReminderItem } from '../src/renderer/reminder-copy';
import { DEFAULT_CONFIG } from '../src/shared/defaults';
import type { AppConfig, OverlaySnapshot, PowerSpike } from '../src/shared/types';
import { translateDataText } from '../src/i18n/data';

const hubIds = ['a1_clearfell_encampment', 'a2_ardura_caravan', 'a3_ziggurat_encampment', 'a4_kingsmarch'];
for (const id of hubIds) {
  test(`live RU/EN hub visit persists and appears in route: ${id}`, () => {
    const hub = getZoneById(id)!;
    for (const rawName of [hub.zone_ru, hub.zone_en]) {
      const app = createTestAppInstance();
      const before = app.getSnapshot().config;
      app.processRunTimerActivityFromLogLine(`[SCENE] Set Source [${rawName}]`, 'append');
      const first = app.getSnapshot();
      assert.equal(first.currentZone.sceneKind, 'town');
      assert.equal(first.currentGuideEntry?.id, id);
      assert.equal(first.config.visitedZones.find((row: AppConfig['visitedZones'][number]) => row.zoneId === id)?.visitCount, 1);
      app.processRunTimerActivityFromLogLine(`[SCENE] Set Source [${rawName}]`, 'append');
      assert.equal(app.getSnapshot().config.visitedZones.find((row: AppConfig['visitedZones'][number]) => row.zoneId === id)?.visitCount, 1);
      assert.deepEqual(first.config.campaignBonusProgress, before.campaignBonusProgress);
      assert.deepEqual(first.config.zoneProgress[id]?.itemStates, {});
      assert.deepEqual(first.config.runTimer, before.runTimer);
      app.setSceneWithoutGuide('Unmapped area', 'log', 'unknown', hub.act);
      assert.equal(getRouteOverviewForAct(app.getSnapshot(), hub.act).find(row => row.guide.id === id)?.status, 'visited');
      app.processRunTimerActivityFromLogLine(`[SCENE] Set Source [${rawName}]`, 'append');
      assert.equal(app.getSnapshot().config.visitedZones.find((row: AppConfig['visitedZones'][number]) => row.zoneId === id)?.visitCount, 2);
    }
  });
}

test('bootstrap and unrelated towns do not invent hub visits', () => {
  const app = createTestAppInstance();
  app.processRunTimerActivityFromLogLine('[SCENE] Set Source [Clearfell Encampment]', 'bootstrap');
  assert.equal(app.getSnapshot().config.visitedZones.length, 0);
  app.processRunTimerActivityFromLogLine('[SCENE] Set Source [Clearfell Encampment]', 'append');
  assert.equal(app.getSnapshot().config.visitedZones.find((row: AppConfig['visitedZones'][number]) => row.zoneId === hubIds[0])?.visitCount, 1);
  const before = app.getSnapshot().config.visitedZones;
  app.setTownScene('Unmapped Hideout', 'log');
  assert.deepEqual(app.getSnapshot().config.visitedZones, before);
  app.setTownScene('Clearfell Encampment', 'log', 6, getZoneById(hubIds[0]));
  assert.deepEqual(app.getSnapshot().config.visitedZones, before);
});

const vendors = getGuideData().global_reminders!.vendor_checkpoints;
const powers = readJson<PowerSpike[]>('src/data/power-spikes.json');
function overlayAt(level: number): OverlaySnapshot {
  const app = createTestAppInstance();
  const snapshot = app.getOverlaySnapshot();
  const guide = getZoneById('a3_jungle_ruins')!;
  return { ...snapshot, currentGuideEntry: { ...guide, important: [], boss_tips: [] },
    config: { ...snapshot.config, currentLevel: level,
      mainOverlaySettings: { ...DEFAULT_CONFIG.mainOverlaySettings, showOverlayCriticalImportant: false, showOverlayBossTip: false, showOverlayXpStatus: false, showOverlayPowerSpike: true },
      overlayDensity: 'normal', overlayVisibleSections: { ...DEFAULT_CONFIG.overlayVisibleSections, nearby: true } },
    vendorCheckpoints: vendors, powerSpikes: powers };
}

test('level 28 overlapping vendor and power reminder produce one card in RU/EN and keep level 30', () => {
  for (const language of ['ru', 'en'] as const) for (const level of [26, 27, 28]) {
    const snapshot = overlayAt(level);
    const reminders = getOverlayUpcomingReminders(snapshot, language);
    const gear = reminders.filter(row => row.level === 28);
    assert.equal(gear.length, 1);
    assert.equal(gear[0].id, 'vendor-vendor_28');
    assert.equal(gear[0].powerSpikeId, 'gear_28');
    assert.equal(new Set(gear[0].items).size, gear[0].items.length);
    assert.equal(reminders.some(row => row.level === 30), level === 28);
    assert.deepEqual(getImportantOverlayLines(snapshot, language), []);
    snapshot.config.overlayVisibleSections.nearby = false;
    assert.equal(getImportantOverlayLines(snapshot, language).length, 1);
  }
});

test('independent power reminders remain available; exact overlap does not remove other levels', () => {
  const snapshot = overlayAt(16);
  assert.equal(getOverlayUpcomingReminders(snapshot, 'en').filter(row => row.level === 16).length, 2);
  snapshot.config.currentLevel = 52;
  assert.ok(getOverlayUpcomingReminders(snapshot, 'en').some(row => row.id === 'power-core_setup_52'));
  snapshot.config.currentLevel = 28;
  snapshot.vendorCheckpoints = [];
  assert.ok(getOverlayUpcomingReminders(snapshot, 'en').some(row => row.id === 'power-gear_28'));
});

test('compact reminder copy is bilingual, shorter for long advice, and leaves flask data intact', () => {
  const all = [...vendors, ...powers].flatMap(row => row.items);
  for (const item of all) for (const language of ['ru', 'en'] as const) {
    const original = translateDataText(item, language, 'auto');
    const compact = getCompactReminderItem(item, language, 'auto');
    assert.ok(compact.length > 0);
    if (language === 'en') assert.doesNotMatch(compact, /[А-Яа-яЁё]/, item);
    if (item.startsWith('Без свойств:')) assert.equal(compact, original);
    if (original.length > 90) assert.ok(compact.length < original.length, item);
  }
});
