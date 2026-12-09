import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView, getPowerSpikeView, getDisplayZoneName, getGuideZoneName, translateDataText } from '../src/i18n/data';
import { localizeGameNames, localizeKnownGameName } from '../src/i18n/game-names';
import { getOverlaySpeedrunLines } from '../src/renderer/pages/overlay-content';
import { formatRecommendedLevelLabel } from '../src/renderer/utils';
import type { AppLanguage, GameNamesLanguage, GuideEntry, CampaignBonusDefinition, LevelReminder, PowerSpike } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

// Audited baseline of display text, not a second source of runtime translations.
// Each record: original source, RU/RU, RU/EN, EN/EN, EN/RU.
type AuditRow = [string, string, string, string, string];
const matrix = readJson<Record<string, AuditRow>>('tests/fixtures/act3-localization-audit.json');
const { zones, global_reminders } = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const { bonuses } = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json');
const act3 = zones.filter(zone => zone.act === 3);
const rewards = bonuses.filter(bonus => bonus.act === 3);
const reminders = global_reminders.vendor_checkpoints.filter(reminder => reminder.level >= 33 && reminder.level <= 45);

const spikes = readJson<PowerSpike[]>('src/data/power-spikes.json').filter(spike => spike.level >= 33 && spike.level <= 45);

for (const language of ['ru', 'en'] as const) {
  for (const names of ['auto', 'ru', 'en'] as const) {
    test(`Act 3 audited display matrix: UI ${language}, names ${names}`, () => {
      const target = names === 'auto' ? language : names;
      const column = language === 'ru' ? (target === 'ru' ? 1 : 2) : (target === 'en' ? 3 : 4);
      const seen = new Set<string>();
      function check(source: unknown, actual: unknown, path: string): void {
        if (typeof source === 'string') {
          assert.ok(matrix[path], `Unaudited field: ${path}`);
          assert.equal(matrix[path][0], source, `Changed source: ${path}`);
          assert.equal(actual, matrix[path][column], path);
          assert.ok(!seen.has(path), `Duplicate field: ${path}`);
          seen.add(path);
        } else if (Array.isArray(source)) {
          assert.ok(Array.isArray(actual), path);
          assert.equal(actual.length, source.length, path);
          source.forEach((value, i) => check(value, actual[i], `${path}.${i}`));
        } else if (source && typeof source === 'object') {
          assert.ok(actual && typeof actual === 'object', path);
          for (const [key, value] of Object.entries(source)) check(value, (actual as Record<string, unknown>)[key], `${path}.${key}`);
        }
      }
      assert.equal(act3.length, 17);
      assert.equal(rewards.length, 5);
      assert.equal(reminders.length, 4);
      assert.equal(spikes.length, 0);
      for (const zone of act3) {
        const v = getGuideView(zone, language, names)!;
        const p = zone.id;
        check(zone.zone_ru, v.zoneName, `${p}.zone_ru`);
        check(zone.next_zone_ru, v.nextZoneName, `${p}.next_zone_ru`);
        check(zone.recommended_level_label, v.recommendedLevelLabel, `${p}.recommended_level_label`);
        assert.equal(formatRecommendedLevelLabel(zone, language, names), v.recommendedLevelLabel, p);
        for (const [source, actual, key] of [
          [zone.rewards, v.rewards, 'rewards'], [zone.skip, v.skip, 'skip'],
          [zone.important, v.important, 'important'], [zone.after, v.after, 'after'],
          [zone.boss_tips, v.bossTips, 'boss_tips'], [zone.xp_notes, v.xpNotes, 'xp_notes'],
          [zone.crafting_tips, v.craftingTips, 'crafting_tips'], [zone.details, v.details, 'details']
        ] as const) check(source, actual, `${p}.${key}`);
        assert.equal(v.checklist.length, (zone.checklist ?? []).length, p);
        (zone.checklist ?? []).forEach((item, i) => {
          check(item.text, v.checklist[i].text, `${p}.checklist.${i}`);
          const { text: _original, ...metadata } = item;
          const { text: _localized, ...actualMetadata } = v.checklist[i];
          assert.deepEqual(actualMetadata, metadata, p);
        });
        if (zone.details && !Array.isArray(zone.details) && Array.isArray(zone.details.overlay_speedrun)) {
          const expected = zone.details.overlay_speedrun.slice(0, 3).map((_, i) => matrix[`${p}.details.overlay_speedrun.${i}`][column]);
          assert.deepEqual(getOverlaySpeedrunLines(zone, language, names), expected, p);
        }
      }
      for (const reward of rewards) {
        const v = getCampaignBonusView(reward, language, names)!;
        check(reward.zone_ru, v.displayZoneName, `${reward.id}.zone_ru`);
        check(reward.title, v.displayTitle, `${reward.id}.title`);
        check(reward.source, v.displaySource, `${reward.id}.source`);
        check(reward.details, v.displayDetails, `${reward.id}.details`);
      }
      for (const reminder of reminders) {
        const v = getLevelReminderView(reminder, language, names)!;
        check(reminder.title, v.displayTitle, `${reminder.id}.title`);
        check(reminder.items, v.displayItems, `${reminder.id}.items`);
      }
      for (const spike of spikes) {
        const v = getPowerSpikeView(spike, language, names)!;
        check(spike.title, v.displayTitle, `${spike.id}.title`);
        check(spike.items, v.displayItems, `${spike.id}.items`);
      }
      assert.equal(seen.size, 439);
      assert.deepEqual([...seen].sort(), Object.keys(matrix).sort());
    });
  }
}

// Independent source-backed expectations, not generated from the translation catalog.
// https://poe2db.tw/ru/Act_3 and https://poe2db.tw/us/Act_3
const areas = [
  ['a3_sandswept_marsh', 'Занесённое песком болото', 'Sandswept Marsh'],
  ['a3_ziggurat_encampment', 'Лагерь на зиккурате', 'Ziggurat Encampment'],
  ['a3_jungle_ruins', 'Развалины в джунглях', 'Jungle Ruins'],
  ['a3_venom_crypts', 'Ядовитые крипты', 'The Venom Crypts'],
  ['a3_infested_barrens', 'Заражённые земли', 'Infested Barrens'],
  ['a3_chimera_wetlands', 'Топи химеридов', 'Chimeral Wetlands'],
  ['a3_temple_of_chaos', 'Храм Хаоса', 'The Temple of Chaos'],
  ['a3_jiquani_machinarium', 'Машинариум Джиквани', "Jiquani's Machinarium"],
  ['a3_jiquani_sanctum', 'Святилище Джиквани', "Jiquani's Sanctum"],
  ['a3_matlan_waterways', 'Водотоки Матлан', 'The Matlan Waterways'],
  ['a3_azak_bog', 'Болото Азак', 'The Azak Bog'],
  ['a3_drowned_city', 'Затопленный город', 'The Drowned City'],
  ['a3_molten_vault', 'Расплавленные залы', 'The Molten Vault'],
  ['a3_apex_of_filth', 'Вершина мерзости', 'Apex of Filth'],
  ['a3_temple_kopec', 'Храм Копека', 'Temple of Kopec'],
  // Virtual route card for Utzaal/Aggorat; deliberately not an actual area.
  ['a3_vaal_heart', 'Жертвенное сердце', 'Sacrificial Heart'],
  ['a3_black_chambers', 'Чёрные залы', 'The Black Chambers']
] as const;
const extraAreas = [
  ['Утцааль', 'Utzaal'], ['Аггорат', 'Aggorat'], ['Убежище мистика', 'Mystic Refuge'],
  ['Испытание Хаоса', 'The Trial of Chaos'], ['Кингсмарш', 'Kingsmarch']
] as const;
const encounters = [
  ['Древокорень', 'Rootdredge'], ['Могучий Седой кулак', 'Mighty Silverfist'],
  ['Шйклусиан, химера', 'Xyclucian, the Chimera'], ['Чёрнозев, реликт', 'Blackjaw, the Remnant'],
  ['Зикоатль, Страж ядра', 'Zicoatl, Warden of the Core'], ['Игнагдук, Ведьма из трясин', 'Ignagduk, the Bog Witch'],
  ['Мектул, главный кузнец', 'Mektul, the Forgemaster'], ['Царица мерзости', 'The Queen of Filth'],
  ['Кетцули, старший жрец Солнца', 'Ketzuli, High Priest of the Sun'], ['Гадюка Напуаци', 'Viper Napuatzi'],
  ['Дориани, царский волшебник', 'Doryani, Royal Thaumaturge'], ['Триумф Дориани', "Doryani's Triumph"],
  ['Мастер испытаний', 'The Trialmaster'], ['Ушмаль, Повелитель Зверей', 'Uxmal, the Beastlord'],
  ['Четца, Пернатая Чума', 'Chetza, the Feathered Plague'], ['Бахлак, Небесный Провидец', 'Bahlak, the Sky Seer'],
  ['Орокский костёр', 'Orok Campfire'], ['Маяк ваал', 'Vaal Beacon'], ['Передышка', 'A Reprieve'],
  ['Разорённый лагерь', 'Ravaged Camp'], ['Механизм Паквате', "Paquate's Mechanism"],
  ['Жуткая находка', 'Grave Findings'], ['Кровавое жертвоприношение', 'Blood Sacrifice'], ['Хранительница котла', 'Cauldron Keeper']
] as const;

test('Act 3 canonical guide and raw area names in every language mode', () => {
  for (const [id, ru, en] of areas) {
    const zone = act3.find(z => z.id === id)!;
    for (const ui of ['ru', 'en'] as const) for (const preference of ['auto', 'ru', 'en'] as const) {
      const target = preference === 'auto' ? ui : preference;
      const expected = target === 'ru' ? ru : en;
      assert.equal(getGuideView(zone, ui, preference)!.zoneName, expected, id);
      assert.equal(getGuideZoneName(zone, target), expected, id);
      for (const name of [ru, en, zone.zone_ru, zone.zone_en]) {
        assert.equal(getDisplayZoneName(name, ui, preference, true), expected, name);
      }
    }
  }
  for (const [ru, en] of extraAreas) for (const raw of [ru, en]) {
    for (const ui of ['ru', 'en'] as const) for (const preference of ['auto', 'ru', 'en'] as const) {
      const target = preference === 'auto' ? ui : preference;
      assert.equal(getDisplayZoneName(raw, ui, preference, true), target === 'ru' ? ru : en, raw);
    }
  }
  assert.equal(translateDataText('Black Chambers', 'ru'), 'Чёрные залы');
  assert.equal(translateDataText('Matlan Waterways', 'ru'), 'Водотоки Матлан');
});

test('Act 3 canonical bosses, trial bosses and named landmarks in both directions', () => {
  for (const [ru, en] of encounters) {
    assert.equal(localizeKnownGameName(ru, 'en'), en, ru);
    assert.equal(localizeKnownGameName(en, 'ru'), ru, en);
    assert.equal(localizeGameNames(`Цель: ${ru}.`, 'ru', 'en'), `Цель: ${en}.`, ru);
    assert.equal(localizeGameNames(`Target: ${en}.`, 'en', 'ru'), `Target: ${ru}.`, en);
  }
  assert.equal(localizeKnownGameName('Распорядитель испытаний', 'ru'), 'Мастер испытаний');
  assert.equal(localizeGameNames('К Водотокам Матлан, от Чёрных залов, у Вершины мерзости.', 'ru', 'en'), 'К The Matlan Waterways, от The Black Chambers, у Apex of Filth.');
  assert.equal(localizeGameNames('Святилище, крипты и джунгли; ordinary queen.', 'ru', 'en'), 'Святилище, крипты и джунгли; ordinary queen.');
});

test('Act 3 quest items retain UI language and named route shorthand follows game names', () => {
  const bog = act3.find(z => z.id === 'a3_azak_bog')!;
  assert.equal(getGuideView(bog, 'ru', 'en')!.checklist[2].text, 'Отнести Жуткое копьё Игнагдук Серви и выбрать оберег.');
  assert.equal(getGuideView(bog, 'en', 'ru')!.checklist[2].text, 'Return Ignagduk’s Ghastly Spear to Servi and choose a charm.');
  assert.equal(localizeGameNames('Возьми Жуткое копьё Игнагдук после боя с Игнагдук, Ведьмой из трясин.', 'ru', 'en'), 'Возьми Жуткое копьё Игнагдук после боя с Ignagduk, the Bog Witch.');
  assert.equal(localizeGameNames('Take Ignagduk’s Ghastly Spear and defeat Ignagduk, the Bog Witch.', 'en', 'ru'), 'Take Ignagduk’s Ghastly Spear and defeat Игнагдук, Ведьма из трясин.');
  assert.equal(localizeGameNames('Ядро пламени Чёрнозева; Чёрнозев, реликт.', 'ru', 'en'), 'Ядро пламени Чёрнозева; Blackjaw, the Remnant.');
  assert.equal(localizeGameNames('Use the Sacrificial Heart in Aggorat.', 'en', 'ru'), 'Use the Sacrificial Heart in Аггорат.');
  const hub = getGuideView(act3.find(z => z.id === 'a3_ziggurat_encampment')!, 'ru', 'en')!;
  assert.equal(hub.checklist[1].text, 'Пройти Jungle Ruins, The Venom Crypts и Infested Barrens к Chimeral Wetlands.');
  // The Azak Bog area page lists The Matlan Waterways as its connection.
  const barrens = act3.find(z => z.id === 'a3_infested_barrens')!;
  assert.ok(getGuideView(barrens, 'ru', 'en')!.important.includes('Вход в The Azak Bog ищи позже в The Matlan Waterways.'));
  assert.ok(getGuideView(barrens, 'en', 'ru')!.important.includes('Look for the entrance to Болото Азак later in Водотоки Матлан.'));
  const reward = rewards.find(r => r.id === 'act3_machinarium_blackjaw_fire_res')!;
  assert.equal(getCampaignBonusView(reward, 'ru', 'en')!.displaySource, 'Blackjaw, the Remnant');
});
