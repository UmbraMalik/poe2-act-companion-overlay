import test from 'node:test';
import assert from 'node:assert/strict';
import type { GuideEntry } from '../src/shared/types';
import {
  findPotentiallySimilarZones,
  getGuideZones,
  getZoneAliases,
  getZoneAreaIds,
  loadGuideService,
  loadMainModule,
  normalizeAreaId
} from './helpers/zoneTestUtils';

function assertZoneResolvedByAreaId(
  service: ReturnType<typeof loadGuideService>,
  areaId: string,
  expectedZone: GuideEntry
): void {
  const match = service.resolveZoneMatch({
    rawLine: areaId,
    extractedInternalAreaId: areaId,
    extractedZoneName: expectedZone.zone_en
  });
  assert.equal(match?.guide?.id, expectedZone.id, `${areaId} expected ${expectedZone.id} but got ${match?.guide?.id ?? 'null'}`);
}

test('every guide zone resolves back to itself by area id, RU name, EN name and aliases', () => {
  const service = loadGuideService();

  for (const zone of getGuideZones()) {
    for (const areaId of getZoneAreaIds(zone)) {
      assertZoneResolvedByAreaId(service, areaId, zone);
    }

    assert.equal(service.findByZoneName(zone.zone_ru)?.id, zone.id, `${zone.id}: RU name must resolve to itself`);
    assert.equal(service.findByZoneName(zone.zone_en)?.id, zone.id, `${zone.id}: EN name must resolve to itself`);

    for (const alias of getZoneAliases(zone)) {
      assert.equal(service.findByZoneName(alias)?.id, zone.id, `${zone.id}: alias "${alias}" must resolve to itself`);
    }
  }
});

test('all area ids are unique and map to exactly one guide zone', () => {
  const seen = new Map<string, string>();

  for (const zone of getGuideZones()) {
    for (const areaId of getZoneAreaIds(zone)) {
      const normalized = normalizeAreaId(areaId);
      const previous = seen.get(normalized);
      assert.ok(!previous || previous === zone.id, `${areaId} expected ${previous} but got ${zone.id}`);
      seen.set(normalized, zone.id);
    }
  }

  assert.ok(seen.size >= 70, 'expected verified normalized campaign area-id coverage');
});

test('every guide areaId infers the expected act across guide-covered prefixes', () => {
  const { inferActHintFromInternalAreaId } = loadMainModule();
  const seenPrefixes = new Set<string>();

  for (const zone of getGuideZones()) {
    for (const areaId of getZoneAreaIds(zone)) {
      const normalized = normalizeAreaId(areaId);
      const prefixMatch = normalized.match(/^(g[1-5]|p[1-3])(?:_|$)/);
      if (!prefixMatch) {
        continue;
      }

      seenPrefixes.add(prefixMatch[1]);
      assert.equal(
        inferActHintFromInternalAreaId(areaId),
        Number(zone.act),
        `${areaId} should infer Act ${zone.act}`
      );
    }
  }

  assert.deepEqual(
    [...seenPrefixes].sort(),
    ['g1', 'g2', 'g3', 'g4'],
    'expected guide data to cover all shipped gameplay prefixes; G5 is covered by explicit act-hint cases and no-guide fixtures'
  );
});

test('inferActHintFromInternalAreaId covers active G1-G5 prefixes and rejects retired P1-P3', () => {
  const { inferActHintFromInternalAreaId } = loadMainModule();

  const cases = [
    ['G1_11', 1],
    ['G2_12_2', 2],
    ['G3_17', 3],
    ['G4_11_2', 4],
    ['G5_demo', 5],
    ['G6_demo', 6],
    ['G_Endgame_Town', 7],
    ['P1_4', null],
    ['P2_6', null],
    ['P3_5', null]
  ] as const;

  for (const [areaId, act] of cases) {
    assert.equal(inferActHintFromInternalAreaId(areaId), act, `${areaId} should infer Act ${act}`);
  }
});

test('Act 1 critical internal area ids stay mapped to the correct zones', () => {
  const service = loadGuideService();
  const cases = [
    ['G1_5', 'a1_red_vale', 'Красная Долина'],
    ['G1_6', 'a1_grim_tangle', 'Мрачные заросли'],
    ['G1_8', 'a1_mausoleum', 'Мавзолей претора'],
    ['G1_9', 'a1_tomb_of_the_consort', 'Супружеская гробница'],
    ['G1_11', 'a1_hunting_grounds', 'Охотничьи угодья'],
    ['G1_12', 'a1_freythorn', 'Фрейторн'],
    ['G1_13_1', 'a1_ogham_farmlands', 'Фермерские земли Огама'],
    ['G1_13_2', 'a1_ogham_village', 'Деревня Огам'],
    ['G1_14', 'a1_manor_ramparts', 'Стены замка'],
    ['G1_15', 'a1_ogham_manor', 'Замок Огам']
  ] as const;

  for (const [areaId, expectedId, expectedRu] of cases) {
    const match = service.resolveZoneMatch({
      rawLine: areaId,
      extractedInternalAreaId: areaId,
      extractedZoneName: expectedRu
    });
    assert.equal(match?.guide?.id, expectedId, `${areaId} expected ${expectedId}`);
    assert.equal(match?.guide?.zone_ru, expectedRu, `${areaId} expected ${expectedRu}`);
  }
});

test('Act 2 Keth and Titan route internal area ids stay mapped to the correct RU zones', () => {
  const service = loadGuideService();
  const cases = [
    ['G2_4_1', 'a2_keth', 'Кет'],
    ['G2_6', 'a2_valley_titans', 'Долина Титанов'],
    ['G2_4_2', 'a2_lost_city', 'Затерянный город'],
    ['G2_4_3', 'a2_buried_shrines', 'Захоронённые святилища'],
    ['G2_7', 'a2_titan_grotto', 'Грот Титанов'],
    ['G2_13', 'a2_trial_of_the_sekhemas', 'Испытание Сехем']
  ] as const;

  for (const [areaId, expectedId, expectedRu] of cases) {
    const match = service.resolveZoneMatch({
      rawLine: areaId,
      extractedInternalAreaId: areaId,
      extractedZoneName: expectedRu
    });
    assert.equal(match?.guide?.id, expectedId, `${areaId} expected ${expectedId}`);
    assert.equal(match?.guide?.zone_ru, expectedRu, `${areaId} expected ${expectedRu}`);
  }
});

test('release mapping smoke cases resolve to canonical Russian guide names', () => {
  const service = loadGuideService();
  const cases = [
    ['G1_5', 'Красная Долина'],
    ['G1_6', 'Мрачные заросли'],
    ['G1_8', 'Мавзолей претора'],
    ['G1_9', 'Супружеская гробница'],
    ['G1_11', 'Охотничьи угодья'],
    ['G1_12', 'Фрейторн'],
    ['G4_2_1', 'Кеджский залив'],
    ['G4_3_2', 'Поющие пещеры'],
    ['G4_4_1', 'Глаз Хинекоры'],
    ['G4_11_1b', 'Нгакану'],
  ] as const;

  for (const [areaId, expectedZoneRu] of cases) {
    const match = service.resolveZoneMatch({
      rawLine: areaId,
      extractedInternalAreaId: areaId,
      extractedZoneName: expectedZoneRu
    });
    assert.equal(match?.guide?.zone_ru, expectedZoneRu, `${areaId} expected ${expectedZoneRu}`);
  }
});

test('areaId takes priority over fuzzy/name matching for ambiguous zones', () => {
  const service = loadGuideService();

  const huntingVsFarmlands = service.resolveZoneMatch({
    rawLine: 'G1_11',
    extractedInternalAreaId: 'G1_11',
    extractedZoneName: 'Фермерские земли Огама'
  });
  assert.equal(huntingVsFarmlands?.guide?.id, 'a1_hunting_grounds');

});

test('known regression pairs stay separated and do not cross-map', () => {
  const service = loadGuideService();
  const cases = [
    ['G1_11', 'Hunting Grounds'],
    ['G1_13_1', 'Ogham Farmlands'],
  ] as const;

  for (const [areaId, expectedZoneEn] of cases) {
    const zone = service.resolveZoneMatch({
      rawLine: areaId,
      extractedInternalAreaId: areaId,
      extractedZoneName: expectedZoneEn
    })?.guide;
    assert.equal(zone?.zone_en, expectedZoneEn, `${areaId} must resolve to ${expectedZoneEn}`);
  }

  assert.notEqual(
    service.findByZoneName('Охотничьи угодья')?.id,
    service.findByZoneName('Фермерские земли Огама')?.id
  );
});

test('automatically detected similar zones still resolve correctly by exact area id', () => {
  const service = loadGuideService();
  const pairs = findPotentiallySimilarZones();
  assert.ok(pairs.length >= 1, 'expected similar-zone pairs across the active campaign');

  for (const pair of pairs) {
    for (const zone of [pair.left, pair.right]) {
      for (const areaId of getZoneAreaIds(zone)) {
        assertZoneResolvedByAreaId(service, areaId, zone);
      }
    }
  }
});


test('all 23 retired cards, their names and area IDs are absent from active mapping', () => {
  const service = loadGuideService();
  const retired: ReadonlyArray<{ id: string; zone_ru: string; zone_en: string; area_ids?: readonly string[] }> = [
  {
    "id": "interlude_khari_bazaar",
    "zone_ru": "Кхарийский базар",
    "zone_en": "Khari Bazaar",
    "area_ids": [
      "C_P2_Town",
      "P2_Town"
    ]
  },
  {
    "id": "interlude_khari_crossing",
    "zone_ru": "Кхарийский перевал",
    "zone_en": "The Khari Crossing",
    "area_ids": [
      "C_P2_1",
      "P2_1"
    ]
  },
  {
    "id": "interlude_pools_of_khatal",
    "zone_ru": "Воды Хаталя",
    "zone_en": "Pools of Khatal",
    "area_ids": [
      "C_P2_2",
      "P2_2"
    ]
  },
  {
    "id": "interlude_selvari_sanctuary",
    "zone_ru": "Храм Селари",
    "zone_en": "Sel Khari Sanctuary",
    "area_ids": [
      "C_P2_3",
      "P2_3"
    ]
  },
  {
    "id": "interlude_galai_gates",
    "zone_ru": "Ворота Галаи",
    "zone_en": "The Galai Gates",
    "area_ids": [
      "C_P2_5",
      "P2_5"
    ]
  },
  {
    "id": "i2_kima",
    "zone_ru": "Кима",
    "zone_en": "Qimah",
    "area_ids": [
      "C_P2_6",
      "P2_6"
    ]
  },
  {
    "id": "i2_kima_reservoir",
    "zone_ru": "Водохранилище Кима",
    "zone_en": "Qimah Reservoir",
    "area_ids": [
      "C_P2_7",
      "P2_7"
    ]
  },
  {
    "id": "interlude_the_glade",
    "zone_ru": "Опушка",
    "zone_en": "The Glade",
    "area_ids": [
      "C_P3_Town",
      "P3_Town"
    ]
  },
  {
    "id": "interlude_ashen_forest",
    "zone_ru": "Пепельный лес",
    "zone_en": "Ashen Forest",
    "area_ids": [
      "C_P3_1",
      "P3_1"
    ]
  },
  {
    "id": "i2_mount_cryer",
    "zone_ru": "Деревня Криар",
    "zone_en": "Kriar Village",
    "area_ids": [
      "C_P3_2",
      "P3_2"
    ]
  },
  {
    "id": "interlude_glacial_tarn",
    "zone_ru": "Ледниковое озеро",
    "zone_en": "Glacial Tarn",
    "area_ids": [
      "C_P3_3",
      "P3_3"
    ]
  },
  {
    "id": "i2_glacial_tarn",
    "zone_ru": "Воющие пещеры",
    "zone_en": "Howling Caves",
    "area_ids": [
      "C_P3_4",
      "P3_4"
    ]
  },
  {
    "id": "i2_kriar_peaks",
    "zone_ru": "Пики Криар",
    "zone_en": "Kriar Peaks",
    "area_ids": [
      "C_P3_5",
      "P3_5"
    ]
  },
  {
    "id": "interlude_etched_ravine",
    "zone_ru": "Высеченное ущелье",
    "zone_en": "Etched Ravine",
    "area_ids": [
      "C_P3_6",
      "P3_6"
    ]
  },
  {
    "id": "interlude_cuachic_vault",
    "zone_ru": "Убежище Куачик",
    "zone_en": "The Cuachic Vault",
    "area_ids": [
      "C_P3_7",
      "P3_7"
    ]
  },
  {
    "id": "interlude_refuge",
    "zone_ru": "Пристанище",
    "zone_en": "The Refuge",
    "area_ids": [
      "C_P1_Town",
      "P1_Town"
    ]
  },
  {
    "id": "interlude_scorched_farmlands",
    "zone_ru": "Выжженные фермерские земли",
    "zone_en": "Scorched Farmlands",
    "area_ids": [
      "C_P1_1",
      "P1_1"
    ]
  },
  {
    "id": "interlude_stones_of_serle",
    "zone_ru": "Камни Серли",
    "zone_en": "Stones of Serle",
    "area_ids": [
      "C_P1_2",
      "P1_2"
    ]
  },
  {
    "id": "i_final_blackwood",
    "zone_ru": "Чернолесье",
    "zone_en": "The Blackwood",
    "area_ids": [
      "C_P1_3",
      "P1_3"
    ]
  },
  {
    "id": "i_final_holten",
    "zone_ru": "Холтен",
    "zone_en": "Holten",
    "area_ids": [
      "C_P1_4",
      "P1_4"
    ]
  },
  {
    "id": "i_final_wolvenholt",
    "zone_ru": "Вольфенхолд",
    "zone_en": "Wolvenhold",
    "area_ids": [
      "C_P1_5",
      "P1_5"
    ]
  },
  {
    "id": "i_final_holten_estate",
    "zone_ru": "Поместье Холтен",
    "zone_en": "Holten Estate",
    "area_ids": [
      "C_P1_6",
      "P1_6"
    ]
  },
  {
    "id": "post_interludes_kingsmarch",
    "zone_ru": "Кингсмарш — финал интерлюдий",
    "zone_en": "Kingsmarch — Interlude Finale"
  }
] as const;
  for (const zone of retired) {
    assert.equal(service.findById(zone.id), null, zone.id);
    assert.equal(service.findByZoneName(zone.zone_ru), null, zone.zone_ru);
    assert.equal(service.findByZoneName(zone.zone_en), null, zone.zone_en);
    for (const areaId of zone.area_ids ?? []) {
      assert.equal(service.resolveZoneMatch({extractedInternalAreaId: areaId, extractedZoneName: zone.zone_en})?.guide ?? null, null, areaId);
    }
  }
});


test('explicit no-guide English names stay unmapped to guide cards', () => {
  const service = loadGuideService();
  for (const rawZoneName of ['Uncharted Vault', 'Forgotten Causeway', 'Silent Fen']) {
    const match = service.resolveZoneMatch({
      rawLine: rawZoneName,
      extractedInternalAreaId: null,
      extractedZoneName: rawZoneName
    });
    assert.equal(match?.guide ?? null, null, `${rawZoneName} must stay no-guide`);
  }
});
