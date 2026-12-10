import test from 'node:test';
import assert from 'node:assert/strict';
import type { GuideService } from '../src/main/services/guide-service';
import { getGuideZoneName } from '../src/i18n/data';
import { localizeKnownGameName } from '../src/i18n/game-names';
import { createTestAppInstance, getGuideZones, loadGuideService } from './helpers/zoneTestUtils';

const { ZoneMatchExtractor } = require('../src/main/services/zone-match-extractor') as typeof import('../src/main/services/zone-match-extractor');

const cases = [
  { id: 'a2_deshar_early', act: 2, areaId: 'G2_8', names: ['Дешар', 'Deshar', 'Дешаре', 'Дешара', 'Дешару', 'Дешаром'] },
  { id: 'a3_matlan_waterways', act: 3, areaId: 'G3_2_2', names: ['Водотоки Матлан', 'The Matlan Waterways', 'Водные пути Матлана', 'Matlan Waterways', 'Водотоках Матлан', 'Водотоков Матлан', 'Водотокам Матлан', 'Водотоками Матлан'] }
] as const;

for (const item of cases) {
  test(`${item.id}: exact RU/EN names resolve without generation metadata`, () => {
    const service = loadGuideService();
    const extractor = new ZoneMatchExtractor(service as GuideService);
    for (const name of item.names) {
      assert.equal(service.findByZoneName(name)?.id, item.id, name);
      assert.equal(extractor.extractFromLogLine(`[SCENE] Set Source [${name}]`)?.guide?.id, item.id, name);
    }
  });
  test(`${item.id}: exact name recovers with an unmapped same-act generation id, without guessing XP`, () => {
    const extractor = new ZoneMatchExtractor(loadGuideService() as GuideService);
    for (const name of item.names.slice(0, 2)) {
      // Synthetic ID: deliberately not asserted to exist in the game client.
      const unknownId = `G${item.act}_fixture_unknown_123`;
      assert.equal(extractor.extractFromLogLine(`Generating level 39 area "${unknownId}" with seed 1`), null);
      const match = extractor.extractFromLogLine(`[SCENE] Set Source [${name}]`);
      assert.equal(match?.guide?.id, item.id, name);
      assert.equal(match?.extractedInternalAreaId, unknownId);
      assert.equal(match?.areaLevel, null);
      extractor.extractFromLogLine(`Generating level 39 area "${item.areaId}" with seed 1`);
      const verified = extractor.extractFromLogLine(`[SCENE] Set Source [${name}]`);
      assert.equal(verified?.guide?.id, item.id);
      assert.equal(verified?.areaLevel, 39);
    }
  });
  test(`${item.id}: log-to-overlay recovery retains the existing guide and does not award permanent bonuses`, () => {
    const app = createTestAppInstance();
    const before = app.getSnapshot().config.campaignBonusProgress;
    app.processRunTimerActivityFromLogLine(`Generating level 39 area "G${item.act}_fixture_unknown_123" with seed 1`, 'append');
    app.processRunTimerActivityFromLogLine(`[SCENE] Set Source [${item.names[0]}]`, 'append');
    const snapshot = app.getOverlaySnapshot();
    assert.equal(snapshot.currentGuideEntry?.id, item.id);
    assert.ok(snapshot.currentGuideEntry?.checklist?.length);
    assert.ok(snapshot.currentGuideEntry?.next_zone_ru);
    assert.deepEqual(app.getSnapshot().config.campaignBonusProgress, before);
  });
}

test('all 70 existing cards resolve by source, displayed and canonical RU/EN names', () => {
  const service = loadGuideService();
  const zones = getGuideZones();
  assert.equal(zones.length, 70);
  for (const zone of zones) {
    for (const language of ['ru', 'en'] as const) {
      const source = language === 'ru' ? zone.zone_ru : zone.zone_en;
      const canonical = localizeKnownGameName(zone.zone_ru, language);
      for (const name of new Set([source, getGuideZoneName(zone, language), canonical].filter((value): value is string => !!value))) {
        assert.equal(service.findByZoneName(name)?.id, zone.id, `${zone.id}: ${name}`);
      }
    }
  }
});

test('unknown zones and cross-act or non-campaign IDs do not get a substitute guide', () => {
  const service = loadGuideService();
  for (const [areaId, name] of [
    ['G3_fixture_unknown', 'Unknown fixture area'],
    ['G3_fixture_unknown', 'Deshar'],
    ['G5_fixture_unknown', 'Дешар'],
    ['G6_fixture_unknown', 'Водотоки Матлан'],
    ['UNKNOWN_AREA_XYZ', 'Deshar'],
    ['G2_fixture_unknown', 'Дешарский неизвестный проход'],
    ['G2_fixture_unknown', 'Caravan']
  ]) {
    assert.equal(service.resolveZoneMatch({ extractedInternalAreaId: areaId, extractedZoneName: name })?.guide, null, `${areaId}: ${name}`);
  }
  // Verified mappings retain precedence.
  assert.equal(service.resolveZoneMatch({ extractedInternalAreaId: 'G2_town', extractedZoneName: 'Deshar' })?.guide?.id, 'a2_ardura_caravan');
  assert.equal(service.resolveZoneMatch({ extractedInternalAreaId: 'G2_9_1', extractedZoneName: 'Deshar' })?.guide?.id, 'a2_path_of_mourning');
});
