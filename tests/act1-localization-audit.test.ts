import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView, getDisplayZoneName } from '../src/i18n/data';
import { localizeGameNames, localizeKnownGameName } from '../src/i18n/game-names';
import { getOverlaySpeedrunLines } from '../src/renderer/pages/overlay-content';
import { formatRecommendedLevelLabel } from '../src/renderer/utils';
import type { AppLanguage, GameNamesLanguage, GuideEntry, CampaignBonusDefinition, LevelReminder } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

// Audited baseline of display text, not a second source of runtime translations.
// Each record: original source, RU/RU, RU/EN, EN/EN, EN/RU.
type AuditRow = [string, string, string, string, string];
const matrix = readJson<Record<string, AuditRow>>('tests/fixtures/act1-localization-audit.json');
const { zones, global_reminders } = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const { bonuses } = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json');
const act1 = zones.filter(zone => zone.act === 1);
const rewards = bonuses.filter(bonus => bonus.act === 1);
const reminders = global_reminders.vendor_checkpoints.filter(reminder => reminder.level <= 15);

for (const language of ['ru', 'en'] as const) {
  for (const names of ['auto', 'ru', 'en'] as const) {
    test(`Act 1 audited display matrix: UI ${language}, names ${names}`, () => {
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
      assert.equal(act1.length, 16);
      assert.equal(rewards.length, 6);
      assert.equal(reminders.length, 3);
      for (const zone of act1) {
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
      assert.equal(seen.size, 449);
      assert.deepEqual([...seen].sort(), Object.keys(matrix).sort());
    });
  }
}

// Cross-checked independently of the snapshot with the bilingual game database.
// https://poe2db.tw/ru/Act_1 and https://poe2db.tw/us/Act_1
const areaPairs = [
  ['Берег реки', 'The Riverbank'], ['Лагерь Клирфелл', 'Clearfell Encampment'],
  ['Клирфелл', 'Clearfell'], ['Грязевая нора', 'Mud Burrow'], ['Грельвуд', 'The Grelwood'],
  ['Красная Долина', 'The Red Vale'], ['Мрачные заросли', 'The Grim Tangle'],
  ['Кладбище Вечных', 'Cemetery of the Eternals'], ['Супружеская гробница', 'Tomb of the Consort'],
  ['Мавзолей претора', 'Mausoleum of the Praetor'], ['Охотничьи угодья', 'Hunting Grounds'],
  ['Фрейторн', 'Freythorn'], ['Фермерские земли Огама', 'Ogham Farmlands'],
  ['Деревня Огам', 'Ogham Village'], ['Стены замка', 'The Manor Ramparts'], ['Замок Огам', 'Ogham Manor'],
  ['Затерянные катакомбы', 'Lost Catacombs'], ['Яма в корнях', 'Root Hollow'],
  ['Окраины Вастири', 'Vastiri Outskirts']
] as const;
const bossPairs = [
  ['Раздувшийся мельник', 'The Bloated Miller'], ['Бейра из Гнилой стаи', 'Beira of the Rotten Pack'],
  ['Пожиратель', 'The Devourer'], ['Жуткий колючник', 'The Brambleghast'],
  ['Ареагна, забытая ведьма', 'Areagne, Forgotten Witch'], ['Ржавый король', 'The Rust King'],
  ['Эрвиг, сгнивший друид', 'Ervig, the Rotten Druid'],
  ['Азиния, супруга претора', "Asinia, the Praetor's Consort"], ['Дрейвен, претор Вечных', 'Draven, the Eternal Praetor'],
  ['Лакланн вечностенающий', 'Lachlann of Endless Lament'], ['Колокольщик', 'The Crowbell'],
  ['Хозяин в Туманах', 'The King in the Mists'], ['Ожившее пугало', 'Scarecrow Beast'],
  ['Палач', 'The Executioner'], ['Сретение, оживший ритуал', 'Candlemass, the Living Rite'],
  ['Граф Жеонор', 'Count Geonor'], ['Жеонор, порочный волк', 'Geonor, the Putrid Wolf']
] as const;

test('Act 1 canonical names and raw area names are independent of UI and game client', () => {
  for (const [ru, en] of areaPairs) for (const raw of [ru, en]) {
    for (const ui of ['ru', 'en'] as const) for (const preference of ['auto', 'ru', 'en'] as const) {
      const target = preference === 'auto' ? ui : preference;
      assert.equal(getDisplayZoneName(raw, ui, preference, true), target === 'ru' ? ru : en, raw);
    }
  }
  for (const [ru, en] of bossPairs) {
    assert.equal(localizeKnownGameName(ru, 'en'), en, ru);
    assert.equal(localizeKnownGameName(en, 'ru'), ru, en);
    assert.equal(localizeGameNames(`Убить ${ru}.`, 'ru', 'en'), `Убить ${en}.`, ru);
    assert.equal(localizeGameNames(`Defeat ${en}.`, 'en', 'ru'), `Defeat ${ru}.`, en);
  }
});

test('Act 1 quest item names and generic nouns are not translated as bosses', () => {
  assert.equal(localizeGameNames('Возьми Кольцо графа Лакланна и вернись в Кладбище Вечных.', 'ru', 'en'), 'Возьми Кольцо графа Лакланна и вернись в Cemetery of the Eternals.');
  assert.equal(localizeGameNames("Collect Asinia's Memorial Key Piece and defeat Count Geonor.", 'en', 'ru'), "Collect Asinia's Memorial Key Piece and defeat Граф Жеонор.");
  assert.equal(localizeGameNames('Сущность Сретения и обычный ржавый король.', 'ru', 'en'), 'Сущность Сретения и обычный ржавый король.');
  assert.equal(localizeKnownGameName('Брамблгаст', 'ru'), 'Жуткий колючник');
  assert.equal(localizeKnownGameName('Ариадна', 'ru'), 'Ареагна');
});
