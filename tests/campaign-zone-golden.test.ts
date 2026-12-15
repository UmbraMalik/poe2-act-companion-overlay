import test from 'node:test';
import assert from 'node:assert/strict';
import { readJson } from './helpers/loadJson';
import { getGuideZones, loadGuideService, normalizeAreaId } from './helpers/zoneTestUtils';

interface LockedCampaignZone {
  id: string;
  act: number;
  zoneRu: string;
  zoneEn: string;
  areaIds: string[];
}

const LOCKED_CAMPAIGN_ZONES: LockedCampaignZone[] = [
  {
    "id": "a0_riverbank_miller",
    "act": 1,
    "zoneRu": "Берег реки",
    "zoneEn": "Riverbank",
    "areaIds": [
      "C_G1_1",
      "G1_1"
    ]
  },
  {
    "id": "a1_clearfell_encampment",
    "act": 1,
    "zoneRu": "Лагерь Клирфелл",
    "zoneEn": "Clearfell Encampment",
    "areaIds": [
      "C_G1_town",
      "G1_town"
    ]
  },
  {
    "id": "a1_clearfell",
    "act": 1,
    "zoneRu": "Клирфелл",
    "zoneEn": "Clearfell",
    "areaIds": [
      "C_G1_2",
      "G1_2"
    ]
  },
  {
    "id": "a1_mud_burrow",
    "act": 1,
    "zoneRu": "Грязевая нора",
    "zoneEn": "Mud Burrow",
    "areaIds": [
      "C_G1_3",
      "G1_3"
    ]
  },
  {
    "id": "a1_grelwood",
    "act": 1,
    "zoneRu": "Грельвуд",
    "zoneEn": "Grelwood",
    "areaIds": [
      "C_G1_4",
      "G1_4"
    ]
  },
  {
    "id": "a1_red_vale",
    "act": 1,
    "zoneRu": "Красная Долина",
    "zoneEn": "The Red Vale",
    "areaIds": [
      "C_G1_5",
      "G1_5"
    ]
  },
  {
    "id": "a1_grim_tangle",
    "act": 1,
    "zoneRu": "Мрачные заросли",
    "zoneEn": "Grim Tangle",
    "areaIds": [
      "C_G1_6",
      "G1_6"
    ]
  },
  {
    "id": "a1_cemetery",
    "act": 1,
    "zoneRu": "Кладбище Вечных",
    "zoneEn": "Cemetery of the Eternals",
    "areaIds": [
      "C_G1_7",
      "G1_7"
    ]
  },
  {
    "id": "a1_tomb_of_the_consort",
    "act": 1,
    "zoneRu": "Супружеская гробница",
    "zoneEn": "Tomb of the Consort",
    "areaIds": [
      "C_G1_9",
      "G1_9"
    ]
  },
  {
    "id": "a1_mausoleum",
    "act": 1,
    "zoneRu": "Мавзолей претора",
    "zoneEn": "Mausoleum of the Praetor",
    "areaIds": [
      "C_G1_8",
      "G1_8"
    ]
  },
  {
    "id": "a1_hunting_grounds",
    "act": 1,
    "zoneRu": "Охотничьи угодья",
    "zoneEn": "Hunting Grounds",
    "areaIds": [
      "C_G1_11",
      "G1_11"
    ]
  },
  {
    "id": "a1_freythorn",
    "act": 1,
    "zoneRu": "Фрейторн",
    "zoneEn": "Freythorn",
    "areaIds": [
      "C_G1_12",
      "G1_12"
    ]
  },
  {
    "id": "a1_ogham_farmlands",
    "act": 1,
    "zoneRu": "Фермерские земли Огама",
    "zoneEn": "Ogham Farmlands",
    "areaIds": [
      "C_G1_13_1",
      "G1_13_1"
    ]
  },
  {
    "id": "a1_ogham_village",
    "act": 1,
    "zoneRu": "Деревня Огам",
    "zoneEn": "Ogham Village",
    "areaIds": [
      "C_G1_13_2",
      "G1_13_2"
    ]
  },
  {
    "id": "a1_manor_ramparts",
    "act": 1,
    "zoneRu": "Стены замка",
    "zoneEn": "Manor Ramparts",
    "areaIds": [
      "C_G1_14",
      "G1_14"
    ]
  },
  {
    "id": "a1_ogham_manor",
    "act": 1,
    "zoneRu": "Замок Огам",
    "zoneEn": "Ogham Manor",
    "areaIds": [
      "C_G1_15",
      "G1_15"
    ]
  },
  {
    "id": "a2_vastiri_outskirts",
    "act": 2,
    "zoneRu": "Окраины Вастири",
    "zoneEn": "Vastiri Outskirts",
    "areaIds": [
      "C_G2_1",
      "G2_1"
    ]
  },
  {
    "id": "a2_ardura_caravan",
    "act": 2,
    "zoneRu": "Караван Ардура",
    "zoneEn": "Ardura Caravan",
    "areaIds": [
      "C_G2_town",
      "G2_town"
    ]
  },
  {
    "id": "a2_mawdun_quarry",
    "act": 2,
    "zoneRu": "Каменоломня Маудун",
    "zoneEn": "Mawdun Quarry",
    "areaIds": [
      "C_G2_10_1",
      "G2_10_1"
    ]
  },
  {
    "id": "a2_mawdun_mine",
    "act": 2,
    "zoneRu": "Шахта Маудун",
    "zoneEn": "Mawdun Mine",
    "areaIds": [
      "C_G2_10_2",
      "G2_10_2"
    ]
  },
  {
    "id": "a2_traitors_passage",
    "act": 2,
    "zoneRu": "Тропа Изменницы",
    "zoneEn": "Traitor's Passage",
    "areaIds": [
      "C_G2_2",
      "G2_2"
    ]
  },
  {
    "id": "a2_halani_gates",
    "act": 2,
    "zoneRu": "Ворота Халани",
    "zoneEn": "Halani Gates",
    "areaIds": [
      "C_G2_3",
      "G2_3"
    ]
  },
  {
    "id": "a2_mastodon_badlands",
    "act": 2,
    "zoneRu": "Бесплодные земли мастодонтов",
    "zoneEn": "Mastodon Badlands",
    "areaIds": [
      "C_G2_5_1",
      "G2_5_1"
    ]
  },
  {
    "id": "a2_lightless_passage",
    "act": 2,
    "zoneRu": "Бессветный проход",
    "zoneEn": "Lightless Passage",
    "areaIds": [
      "Abyss_Intro"
    ]
  },
  {
    "id": "a2_trial_of_the_sekhemas",
    "act": 2,
    "zoneRu": "Испытание Сехем",
    "zoneEn": "Trial of the Sekhemas",
    "areaIds": [
      "C_G2_13",
      "G2_13"
    ]
  },
  {
    "id": "a2_bone_pits",
    "act": 2,
    "zoneRu": "Костяные ямы",
    "zoneEn": "Bone Pits",
    "areaIds": [
      "C_G2_5_2",
      "G2_5_2"
    ]
  },
  {
    "id": "a2_keth",
    "act": 2,
    "zoneRu": "Кет",
    "zoneEn": "Keth",
    "areaIds": [
      "C_G2_4_1",
      "G2_4_1"
    ]
  },
  {
    "id": "a2_lost_city",
    "act": 2,
    "zoneRu": "Затерянный город",
    "zoneEn": "Lost City",
    "areaIds": [
      "C_G2_4_2",
      "G2_4_2"
    ]
  },
  {
    "id": "a2_buried_shrines",
    "act": 2,
    "zoneRu": "Захоронённые святилища",
    "zoneEn": "Buried Shrines",
    "areaIds": [
      "C_G2_4_3",
      "G2_4_3"
    ]
  },
  {
    "id": "a2_valley_titans",
    "act": 2,
    "zoneRu": "Долина Титанов",
    "zoneEn": "Valley of the Titans",
    "areaIds": [
      "C_G2_6",
      "G2_6"
    ]
  },
  {
    "id": "a2_titan_grotto",
    "act": 2,
    "zoneRu": "Грот Титанов",
    "zoneEn": "Titan Grotto",
    "areaIds": [
      "C_G2_7",
      "G2_7"
    ]
  },
  {
    "id": "a2_deshar_early",
    "act": 2,
    "zoneRu": "Дешар",
    "zoneEn": "Deshar",
    "areaIds": [
      "C_G2_8",
      "G2_8"
    ]
  },
  {
    "id": "a2_path_of_mourning",
    "act": 2,
    "zoneRu": "Путь скорби",
    "zoneEn": "Path of Mourning",
    "areaIds": [
      "C_G2_9_1",
      "G2_9_1"
    ]
  },
  {
    "id": "a2_spires_deshar",
    "act": 2,
    "zoneRu": "Шпили Дешара",
    "zoneEn": "Spires of Deshar",
    "areaIds": [
      "C_G2_9_2",
      "C_G2_9_2_",
      "G2_9_2"
    ]
  },
  {
    "id": "a2_dreadnought",
    "act": 2,
    "zoneRu": "Дредноут",
    "zoneEn": "Dreadnought",
    "areaIds": [
      "C_G2_12_1",
      "G2_12_1"
    ]
  },
  {
    "id": "a3_sandswept_marsh",
    "act": 3,
    "zoneRu": "Занесённое песком болото",
    "zoneEn": "Sandswept Marsh",
    "areaIds": [
      "C_G3_1",
      "G3_1"
    ]
  },
  {
    "id": "a3_ziggurat_encampment",
    "act": 3,
    "zoneRu": "Лагерь на зиккурате",
    "zoneEn": "The Ziggurat Encampment",
    "areaIds": [
      "C_G3_town",
      "G3_town"
    ]
  },
  {
    "id": "a3_jungle_ruins",
    "act": 3,
    "zoneRu": "Развалины в джунглях",
    "zoneEn": "Jungle Ruins",
    "areaIds": [
      "C_G3_3",
      "G3_3"
    ]
  },
  {
    "id": "a3_venom_crypts",
    "act": 3,
    "zoneRu": "Ядовитые крипты",
    "zoneEn": "Venom Crypts",
    "areaIds": [
      "C_G3_4",
      "G3_4"
    ]
  },
  {
    "id": "a3_infested_barrens",
    "act": 3,
    "zoneRu": "Заражённые земли",
    "zoneEn": "Infested Barrens",
    "areaIds": [
      "C_G3_2_1",
      "G3_2_1"
    ]
  },
  {
    "id": "a3_azak_bog",
    "act": 3,
    "zoneRu": "Болото Азак",
    "zoneEn": "Azak Bog",
    "areaIds": [
      "C_G3_7",
      "G3_7"
    ]
  },
  {
    "id": "a3_chimera_wetlands",
    "act": 3,
    "zoneRu": "Топи химеридов",
    "zoneEn": "Chimera Wetlands",
    "areaIds": [
      "C_G3_5",
      "G3_5"
    ]
  },
  {
    "id": "a3_temple_of_chaos",
    "act": 3,
    "zoneRu": "Храм Хаоса",
    "zoneEn": "The Temple of Chaos",
    "areaIds": [
      "C_G3_10_Airlock",
      "G3_10_Airlock"
    ]
  },
  {
    "id": "a3_jiquani_machinarium",
    "act": 3,
    "zoneRu": "Машинариум Джиквани",
    "zoneEn": "Jiquani's Machinarium",
    "areaIds": [
      "C_G3_6_1",
      "G3_6_1"
    ]
  },
  {
    "id": "a3_jiquani_sanctum",
    "act": 3,
    "zoneRu": "Святилище Джиквани",
    "zoneEn": "Jiquani's Sanctum",
    "areaIds": [
      "C_G3_6_2",
      "G3_6_2"
    ]
  },
  {
    "id": "a3_matlan_waterways",
    "act": 3,
    "zoneRu": "Водные пути Матлана",
    "zoneEn": "Matlan Waterways",
    "areaIds": [
      "C_G3_2_2",
      "G3_2_2"
    ]
  },
  {
    "id": "a3_drowned_city",
    "act": 3,
    "zoneRu": "Затопленный город",
    "zoneEn": "Drowned City",
    "areaIds": [
      "C_G3_8",
      "G3_8"
    ]
  },
  {
    "id": "a3_molten_vault",
    "act": 3,
    "zoneRu": "Расплавленные залы",
    "zoneEn": "Molten Vault",
    "areaIds": [
      "C_G3_9",
      "G3_9"
    ]
  },
  {
    "id": "a3_apex_of_filth",
    "act": 3,
    "zoneRu": "Осквернённая вершина",
    "zoneEn": "Apex of Filth",
    "areaIds": [
      "C_G3_11",
      "G3_11"
    ]
  },
  {
    "id": "a3_temple_kopec",
    "act": 3,
    "zoneRu": "Храм Копека",
    "zoneEn": "Temple of Kopec",
    "areaIds": [
      "C_G3_12",
      "G3_12"
    ]
  },
  {
    "id": "a3_vaal_heart",
    "act": 3,
    "zoneRu": "Жертвенное сердце",
    "zoneEn": "Sacrificial Heart",
    "areaIds": [
      "C_G3_14",
      "C_G3_16_",
      "G3_14",
      "G3_16"
    ]
  },
  {
    "id": "a3_black_chambers",
    "act": 3,
    "zoneRu": "Чёрные палаты",
    "zoneEn": "Black Chambers",
    "areaIds": [
      "C_G3_17",
      "G3_17"
    ]
  },
  {
    "id": "a4_kingsmarch",
    "act": 4,
    "zoneRu": "Кингсмарш",
    "zoneEn": "Kingsmarch",
    "areaIds": [
      "C_G4_town",
      "G4_town"
    ]
  },
  {
    "id": "a4_kids_bay",
    "act": 4,
    "zoneRu": "Кеджский залив",
    "zoneEn": "Kedge Bay",
    "areaIds": [
      "C_G4_2_1",
      "G4_2_1"
    ]
  },
  {
    "id": "a4_journeys_end",
    "act": 4,
    "zoneRu": "Конец странствия",
    "zoneEn": "Journey's End",
    "areaIds": [
      "C_G4_2_2",
      "G4_2_2"
    ]
  },
  {
    "id": "a4_isle_of_kin",
    "act": 4,
    "zoneRu": "Остров Рода",
    "zoneEn": "Isle of Kin",
    "areaIds": [
      "C_G4_1_1",
      "G4_1_1"
    ]
  },
  {
    "id": "a4_volcanic_warrens",
    "act": 4,
    "zoneRu": "Вулканические лабиринты",
    "zoneEn": "Volcanic Warrens",
    "areaIds": [
      "C_G4_1_2",
      "G4_1_2"
    ]
  },
  {
    "id": "a4_whakapanu_island",
    "act": 4,
    "zoneRu": "Остров Вакапану",
    "zoneEn": "Whakapanu Island",
    "areaIds": [
      "C_G4_3_1",
      "G4_3_1"
    ]
  },
  {
    "id": "a4_singing_caverns",
    "act": 4,
    "zoneRu": "Поющие пещеры",
    "zoneEn": "Singing Caverns",
    "areaIds": [
      "C_G4_3_2",
      "G4_3_2"
    ]
  },
  {
    "id": "a4_abandoned_prison",
    "act": 4,
    "zoneRu": "Заброшенная тюрьма",
    "zoneEn": "Abandoned Prison",
    "areaIds": [
      "C_G4_5_1",
      "G4_5_1"
    ]
  },
  {
    "id": "a4_solitary_chambers",
    "act": 4,
    "zoneRu": "Одиночные камеры",
    "zoneEn": "Solitary Chambers",
    "areaIds": [
      "C_G4_5_2",
      "G4_5_2"
    ]
  },
  {
    "id": "a4_isle_of_screams",
    "act": 4,
    "zoneRu": "Остров криков",
    "zoneEn": "Isle of Screams",
    "areaIds": [
      "C_G4_7",
      "G4_7"
    ]
  },
  {
    "id": "a4_eye_hinekora",
    "act": 4,
    "zoneRu": "Глаз Хинекоры",
    "zoneEn": "Eye of Hinekora",
    "areaIds": [
      "C_G4_4_1",
      "G4_4_1"
    ]
  },
  {
    "id": "a4_halls_of_the_dead",
    "act": 4,
    "zoneRu": "Залы мёртвых",
    "zoneEn": "Halls of the Dead",
    "areaIds": [
      "C_G4_4_2",
      "G4_4_2"
    ]
  },
  {
    "id": "a4_trial_of_ancestors",
    "act": 4,
    "zoneRu": "Испытание предков",
    "zoneEn": "Trial of the Ancestors",
    "areaIds": [
      "C_G4_4_3",
      "G4_4_3"
    ]
  },
  {
    "id": "a4_arastas",
    "act": 4,
    "zoneRu": "Арастас",
    "zoneEn": "Arastas",
    "areaIds": [
      "C_G4_8A",
      "C_G4_8B",
      "G4_8A",
      "G4_8B"
    ]
  },
  {
    "id": "a4_excavation",
    "act": 4,
    "zoneRu": "Раскопки",
    "zoneEn": "Excavation",
    "areaIds": [
      "C_G4_10",
      "G4_10"
    ]
  },
  {
    "id": "a4_plunders_point",
    "act": 4,
    "zoneRu": "Мыс грабителя",
    "zoneEn": "Plunder's Point",
    "areaIds": [
      "C_G4_13",
      "G4_13"
    ]
  },
  {
    "id": "a4_ngakanu",
    "act": 4,
    "zoneRu": "Нгакану",
    "zoneEn": "Ngakanu",
    "areaIds": [
      "C_G4_11_1A",
      "C_G4_11_1B",
      "G4_11_1A",
      "G4_11_1B"
    ]
  },
  {
    "id": "a4_heart_of_the_tribe",
    "act": 4,
    "zoneRu": "Сердце племени",
    "zoneEn": "Heart of the Tribe",
    "areaIds": [
      "C_G4_11_2",
      "G4_11_2"
    ]
  },
  {
    "id": "a5_oriath_harbour",
    "act": 5,
    "zoneRu": "Гавань Ориата",
    "zoneEn": "Oriath Harbour",
    "areaIds": [
      "G5_1"
    ]
  },
  {
    "id": "a5_hideaway",
    "act": 5,
    "zoneRu": "Укрытие",
    "zoneEn": "The Hideaway",
    "areaIds": [
      "G5_town"
    ]
  },
  {
    "id": "a5_slums_of_theopolis",
    "act": 5,
    "zoneRu": "Трущобы Теополиса",
    "zoneEn": "Slums of Theopolis",
    "areaIds": [
      "G5_2"
    ]
  },
  {
    "id": "a5_cisterns",
    "act": 5,
    "zoneRu": "Водохранилища",
    "zoneEn": "The Cisterns",
    "areaIds": [
      "G5_3_1"
    ]
  },
  {
    "id": "a5_plaza_of_patrons",
    "act": 5,
    "zoneRu": "Площадь покровителей",
    "zoneEn": "Plaza of Patrons",
    "areaIds": [
      "G5_5"
    ]
  },
  {
    "id": "a5_grand_arena",
    "act": 5,
    "zoneRu": "Великая арена",
    "zoneEn": "The Grand Arena",
    "areaIds": [
      "G5_6"
    ]
  },
  {
    "id": "a5_eternal_pantheon",
    "act": 5,
    "zoneRu": "Вечный Пантеон",
    "zoneEn": "Eternal Pantheon",
    "areaIds": [
      "G5_7"
    ]
  },
  {
    "id": "a5_hallowed_tombs",
    "act": 5,
    "zoneRu": "Освящённый погост",
    "zoneEn": "The Hallowed Tombs",
    "areaIds": [
      "G5_8_1"
    ]
  },
  {
    "id": "a5_blighted_crypt",
    "act": 5,
    "zoneRu": "Заражённая крипта",
    "zoneEn": "Blighted Crypt",
    "areaIds": [
      "G5_8_2"
    ]
  },
  {
    "id": "a5_gardens_of_cecilia",
    "act": 5,
    "zoneRu": "Сады Сесилии",
    "zoneEn": "Gardens of Cecilia",
    "areaIds": [
      "G5_9"
    ]
  },
  {
    "id": "a5_fallen_estates",
    "act": 5,
    "zoneRu": "Павшие усадьбы",
    "zoneEn": "Fallen Estates",
    "areaIds": [
      "G5_10"
    ]
  },
  {
    "id": "a5_den_of_pleasure",
    "act": 5,
    "zoneRu": "Притон удовольствий",
    "zoneEn": "Den of Pleasure",
    "areaIds": [
      "G5_4"
    ]
  },
  {
    "id": "a5_estate_of_high_templar",
    "act": 5,
    "zoneRu": "Особняк Верховного жреца",
    "zoneEn": "Estate of the High Templar",
    "areaIds": [
      "G5_11"
    ]
  },
  {
    "id": "a5_undercroft",
    "act": 5,
    "zoneRu": "Подполье",
    "zoneEn": "The Undercroft",
    "areaIds": [
      "G5_12"
    ]
  },
  {
    "id": "a5_cradle_of_the_nine",
    "act": 5,
    "zoneRu": "Колыбель Девяти",
    "zoneEn": "Cradle of the Nine",
    "areaIds": [
      "G5_13"
    ]
  },
  {
    "id": "a5_procession_hall",
    "act": 5,
    "zoneRu": "Шественная зала",
    "zoneEn": "The Procession Hall",
    "areaIds": [
      "G5_14"
    ]
  },
  {
    "id": "a5_noble_terraces",
    "act": 5,
    "zoneRu": "Террасы знати",
    "zoneEn": "Noble Terraces",
    "areaIds": [
      "G5_15"
    ]
  },
  {
    "id": "a5_square_of_the_saviour",
    "act": 5,
    "zoneRu": "Сквер Спасителя",
    "zoneEn": "Square of the Saviour",
    "areaIds": [
      "G5_16"
    ]
  },
  {
    "id": "a6_all_that_remains",
    "act": 6,
    "zoneRu": "Уцелевшее",
    "zoneEn": "All That Remains",
    "areaIds": [
      "G6_town"
    ]
  },
  {
    "id": "a6_corrupted_expanse",
    "act": 6,
    "zoneRu": "Осквернённые просторы",
    "zoneEn": "Corrupted Expanse",
    "areaIds": [
      "G6_1"
    ]
  },
  {
    "id": "a6_asalas_dream",
    "act": 6,
    "zoneRu": "Сон Асалы",
    "zoneEn": "Asala's Dream",
    "areaIds": [
      "G6_2"
    ]
  },
  {
    "id": "a6_tavakais_dream",
    "act": 6,
    "zoneRu": "Сон Тавакаи",
    "zoneEn": "Tavakai's Dream",
    "areaIds": [
      "G6_4"
    ]
  },
  {
    "id": "a6_doryanis_dream",
    "act": 6,
    "zoneRu": "Сон Дориани",
    "zoneEn": "Doryani's Dream",
    "areaIds": [
      "G6_3"
    ]
  },
  {
    "id": "a6_orianas_dream",
    "act": 6,
    "zoneRu": "Сон Орианы",
    "zoneEn": "Oriana's Dream",
    "areaIds": [
      "G6_5"
    ]
  },
  {
    "id": "a6_domain_of_the_beast",
    "act": 6,
    "zoneRu": "Территория Зверя",
    "zoneEn": "Domain of the Beast",
    "areaIds": [
      "G6_6_1"
    ]
  },
  {
    "id": "a6_nexus_of_nightmare",
    "act": 6,
    "zoneRu": "Средоточие кошмара",
    "zoneEn": "Nexus of Nightmare",
    "areaIds": [
      "G6_6_2"
    ]
  }
];

function getAreaToGuideId(): Record<string, string> {
  return readJson<{ areaToGuideId?: Record<string, string> }>('src/data/internal-area-aliases.en.json').areaToGuideId ?? {};
}

function assertResolvesToLockedZone(
  service: ReturnType<typeof loadGuideService>,
  areaId: string,
  expected: LockedCampaignZone,
  extractedZoneName: string
): void {
  const match = service.resolveZoneMatch({
    rawLine: `Generating level 1 area "${areaId}"`,
    extractedInternalAreaId: areaId,
    extractedZoneName
  });
  assert.equal(
    match?.guide?.id,
    expected.id,
    `${areaId} + ${extractedZoneName} must resolve to ${expected.id}, got ${match?.guide?.id ?? 'null'}`
  );
}

test('locked RU/EN campaign guide card list stays unchanged without an intentional fixture update', () => {
  const actualById = new Map(getGuideZones().map((zone) => [zone.id, zone]));
  assert.deepEqual(
    [...actualById.keys()].sort(),
    LOCKED_CAMPAIGN_ZONES.map((zone) => zone.id).sort(),
    'guide.json card ids changed; update this locked full-campaign fixture only after RU+EN smoke verification'
  );

  for (const expected of LOCKED_CAMPAIGN_ZONES) {
    const actual = actualById.get(expected.id);
    assert.ok(actual, `${expected.id} must exist in guide.json`);
    assert.equal(Number(actual.act), expected.act, `${expected.id}: act changed`);
    assert.equal(actual.zone_ru, expected.zoneRu, `${expected.id}: RU name changed`);
    assert.equal(actual.zone_en, expected.zoneEn, `${expected.id}: EN name changed`);
    assert.deepEqual(
      [...(actual.area_ids ?? []), ...(actual.areaIds ?? [])],
      expected.areaIds,
      `${expected.id}: internal area ids changed`
    );
  }
});

test('locked RU and EN zone names resolve to the same guide cards across all acts', () => {
  const service = loadGuideService();
  for (const expected of LOCKED_CAMPAIGN_ZONES) {
    assert.equal(service.findByZoneName(expected.zoneRu)?.id, expected.id, `${expected.zoneRu} must resolve to ${expected.id}`);
    assert.equal(service.findByZoneName(expected.zoneEn)?.id, expected.id, `${expected.zoneEn} must resolve to ${expected.id}`);
  }
});

test('locked internal area ids resolve to audited RU and EN guide cards across all acts', () => {
  const service = loadGuideService();
  for (const expected of LOCKED_CAMPAIGN_ZONES) {
    for (const areaId of expected.areaIds) {
      assertResolvesToLockedZone(service, areaId, expected, expected.zoneRu);
      assertResolvesToLockedZone(service, areaId, expected, expected.zoneEn);
    }
  }
});

test('internal EN area alias table stays aligned with locked campaign guide cards', () => {
  const areaToGuideId = getAreaToGuideId();
  for (const expected of LOCKED_CAMPAIGN_ZONES) {
    for (const areaId of expected.areaIds) {
      const normalized = normalizeAreaId(areaId);
      assert.equal(
        areaToGuideId[areaId] ?? areaToGuideId[areaId.toLowerCase()] ?? areaToGuideId[normalized],
        expected.id,
        `${areaId} must point to ${expected.id} in internal-area-aliases.en.json`
      );
    }
  }
});
