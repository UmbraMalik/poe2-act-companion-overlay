import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView } from '../src/i18n/data';
import { inferActHintFromInternalAreaId, isTownSceneWithGuide, inferActHintFromTownScene } from '../src/main/scene-classifier';
import { getGuideZones, loadGuideService, createTestAppInstance, applyAppLogLine } from './helpers/zoneTestUtils';
import { readJson } from './helpers/loadJson';

type ObservedArea = { id: string; areaId: string; ru: string; en: string; level: number; act: number };
const observed = readJson<ObservedArea[]>('tests/fixtures/act56-release-areas.json');

test('all 26 observed Act 5–6 areas resolve in RU and EN with manual-only tasks', () => {
  const service = loadGuideService();
  const zones = getGuideZones().filter(z => Number(z.act) >= 5);
  assert.equal(zones.length, 26);
  for (const entry of observed) {
    const zone = zones.find(z => z.id === entry.id)!;
    assert.ok(zone, entry.areaId);
    assert.equal(zone.recommended_level, entry.level);
    assert.equal(inferActHintFromInternalAreaId(entry.areaId), entry.act);
    for (const name of [entry.ru, entry.en]) {
      assert.equal(service.resolveZoneMatch({extractedInternalAreaId: entry.areaId, extractedZoneName: name})?.guide?.id, entry.id);
      assert.equal(service.findByZoneName(name)?.id, entry.id);
      assert.equal(isTownSceneWithGuide(name, zone), entry.areaId.endsWith('_town'));
      if (entry.areaId.endsWith('_town')) assert.equal(inferActHintFromTownScene(name), entry.act);
    }
    const ru = getGuideView(zone, 'ru')!, en = getGuideView(zone, 'en')!;
    assert.equal(ru.zoneName, entry.ru);
    assert.equal(en.zoneName, entry.en);
    assert.doesNotMatch(JSON.stringify(en), /[А-Яа-яЁё]/);
    assert.ok(zone.checklist?.every(t => !t.required && t.autoCompleteMode === 'manual' && !t.autoCompleteKeywords?.length));
  }
});

test('side areas and dreams return to their hubs rather than inventing direct links', () => {
  const zones = new Map(getGuideZones().map(z => [z.id, z]));
  for (const [from, to] of [
    ['a5_grand_arena', 'a5_plaza_of_patrons'],
    ['a5_blighted_crypt', 'a5_hallowed_tombs'],
    ['a5_den_of_pleasure', 'a5_fallen_estates'],
    ['a6_asalas_dream', 'a6_corrupted_expanse'],
    ['a6_tavakais_dream', 'a6_corrupted_expanse'],
    ['a6_doryanis_dream', 'a6_corrupted_expanse']
  ]) assert.equal(zones.get(from)?.next_zone_ru, zones.get(to)?.zone_ru);
  assert.equal(zones.get('a5_square_of_the_saviour')?.next_zone_ru, 'Уцелевшее');
  assert.equal(zones.get('a6_nexus_of_nightmare')?.next_zone_ru, 'Убежище в зиккурате');
  assert.equal(inferActHintFromTownScene('The Ziggurat Refuge'), 7);
});

for (const language of ['ru', 'en'] as const) {
  test(`live log events resolve all new cards and distinguish towns (${language})`, () => {
    const app = createTestAppInstance();
    for (const entry of observed) {
      applyAppLogLine(app, `Generating level ${entry.level} area "${entry.areaId}" with seed 1`);
      applyAppLogLine(app, `[SCENE] Set Source [${entry[language]}]`);
      const snapshot = app.getSnapshot();
      assert.equal(snapshot.currentGuideEntry?.id, entry.id, entry.areaId);
      assert.equal(snapshot.currentZone.actHint, entry.act, entry.areaId);
      assert.equal(snapshot.currentZone.sceneKind, entry.areaId.endsWith('_town') ? 'town' : 'gameplay', entry.areaId);
    }
  });
}
