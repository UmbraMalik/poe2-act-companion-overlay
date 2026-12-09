import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView, getPowerSpikeView, getDisplayZoneName } from '../src/i18n/data';
import { localizeGameNames, localizeKnownGameName } from '../src/i18n/game-names';
import { getOverlaySpeedrunLines } from '../src/renderer/pages/overlay-content';
import { formatRecommendedLevelLabel } from '../src/renderer/utils';
import type { AppLanguage, GameNamesLanguage, GuideEntry, CampaignBonusDefinition, LevelReminder, PowerSpike } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

// Audited baseline of display text, not a second source of runtime translations.
// Each record: original source, RU/RU, RU/EN, EN/EN, EN/RU.
type AuditRow = [string, string, string, string, string];
const matrix = readJson<Record<string, AuditRow>>('tests/fixtures/act2-localization-audit.json');
const { zones, global_reminders } = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const { bonuses } = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json');
const act2 = zones.filter(zone => zone.act === 2);
const rewards = bonuses.filter(bonus => bonus.act === 2);
const reminders = global_reminders.vendor_checkpoints.filter(reminder => reminder.level >= 16 && reminder.level <= 32);

const spikes = readJson<PowerSpike[]>('src/data/power-spikes.json').filter(spike => spike.level >= 16 && spike.level <= 32);

for (const language of ['ru', 'en'] as const) {
  for (const names of ['auto', 'ru', 'en'] as const) {
    test(`Act 2 audited display matrix: UI ${language}, names ${names}`, () => {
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
      assert.equal(act2.length, 19);
      assert.equal(rewards.length, 6);
      assert.equal(reminders.length, 5);
      assert.equal(spikes.length, 2);
      for (const zone of act2) {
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
      assert.equal(seen.size, 486);
      assert.deepEqual([...seen].sort(), Object.keys(matrix).sort());
    });
  }
}

// Independent canonical expectations: bilingual PoE2DB Act 2, and Act 3 entry areas.
const areaPairs = [
  ['Окраины Вастири', 'Vastiri Outskirts'], ['Караван Ардура', 'The Ardura Caravan'],
  ['Каменоломня Маудун', 'Mawdun Quarry'], ['Шахта Маудун', 'Mawdun Mine'],
  ['Тропа Изменницы', "Traitor's Passage"], ['Ворота Халани', 'The Halani Gates'],
  ['Бесплодные земли мастодонтов', 'Mastodon Badlands'], ['Бессветный проход', 'Lightless Passage'],
  ['Испытание Сехем', 'Trial of the Sekhemas'], ['Костяные ямы', 'The Bone Pits'], ['Кет', 'Keth'],
  ['Затерянный город', 'The Lost City'], ['Захоронённые святилища', 'Buried Shrines'],
  ['Долина Титанов', 'Valley of the Titans'], ['Грот Титанов', 'The Titan Grotto'],
  ['Дешар', 'Deshar'], ['Путь скорби', 'Path of Mourning'], ['Шпили Дешара', 'The Spires of Deshar'],
  ['Дредноут', 'Dreadnought'], ['Колодец душ', 'The Well of Souls'], ['Череп Титана', 'Skull of the Titan'],
  ['Занесённое песком болото', 'Sandswept Marsh'], ['Лагерь на зиккурате', 'Ziggurat Encampment']
] as const;
const encounterPairs = [
  ['Бурголом', 'Rathbreaker'], ['Руджа, инженер ужаса', 'Rudja, the Dread Engineer'],
  ['Балбала Изменница', 'Balbala, the Traitor'], ['Яманра, Восставший Царь', 'Jamanra, the Risen King'],
  ['Иктаб, Повелитель смерти', 'Iktab, the Deathlord'], ['Экбаб, древний скакун', 'Ekbab, Ancient Steed'],
  ['Царица угнетателей Кабала', 'Kabala, Constrictor Queen'], ['Азариан, Брошенный сын', 'Azarian, the Forsaken Son'],
  ['Залмарат, Колосс', 'Zalmarath, the Colossus'], ['Громокост, Сотрясатель земли', 'Rattlecage, the Earthbreaker'],
  ['Девятое сокровище Кета', 'The Ninth Treasure of Keth'], ['Бдительные близнецы', 'Watchful Twins'],
  ['Тор Гул, Осквернитель', 'Tor Gul, the Defiler'], ['Яманра, Чудовище', 'Jamanra, the Abomination'],
  ['Золотая гробница', 'Golden Tomb'], ['Заброшенная святыня', 'Abandoned Shrine'],
  ['Сёстры Гарухан', 'Sisters of Garukhan'], ['Подношение стихий', 'Elemental Offering'],
  ['Охраняемый саркофаг', 'Guarded Sarcophagus'], ['Святилище костей', 'Shrine of Bones'], ['Звенящий сундук', 'Bell Chest']
] as const;

test('Act 2 canonical area and encounter names in both directions', () => {
  for (const [ru, en] of areaPairs) for (const raw of [ru, en]) {
    for (const ui of ['ru', 'en'] as const) for (const preference of ['auto', 'ru', 'en'] as const) {
      const target = preference === 'auto' ? ui : preference;
      assert.equal(getDisplayZoneName(raw, ui, preference, true), target === 'ru' ? ru : en, raw);
    }
  }
  for (const [ru, en] of encounterPairs) {
    assert.equal(localizeKnownGameName(ru, 'en'), en, ru);
    assert.equal(localizeKnownGameName(en, 'ru'), ru, en);
    assert.equal(localizeGameNames(`Цель: ${ru}.`, 'ru', 'en'), `Цель: ${en}.`, ru);
    assert.equal(localizeGameNames(`Target: ${en}.`, 'en', 'ru'), `Target: ${ru}.`, en);
  }
  assert.equal(localizeKnownGameName('Разрушитель гнева', 'ru'), 'Бурголом');
  assert.equal(localizeKnownGameName('Vigilant Twins', 'en'), 'Watchful Twins');
  assert.equal(getDisplayZoneName('The Dreadnought', 'en', 'en', true), 'Dreadnought');
});

test('Act 2 quest items are protected from boss-name substitutions', () => {
  assert.equal(localizeGameNames('Возьми Барию Балбалы и победи Балбалу Изменницу.', 'ru', 'en'), 'Возьми Барию Балбалы и победи Balbala, the Traitor.');
  assert.equal(localizeGameNames('Use Balbala’s Barya and defeat Balbala, the Traitor.', 'en', 'ru'), 'Use Balbala’s Barya and defeat Балбала Изменница.');
  assert.equal(localizeGameNames('Реликвия клана Кабалы.', 'ru', 'en'), 'Реликвия клана Кабалы.');
  assert.equal(localizeGameNames('Открой путевую точку Колодца душ и вернись в Бесплодные земли мастодонтов.', 'ru', 'en'), 'Открой путевую точку The Well of Souls и вернись в Mastodon Badlands.');
});

test('Act 2 route shorthand and shrine context retain their intended meaning', () => {
  const caravan = getGuideView(act2.find(zone => zone.id === 'a2_ardura_caravan')!, 'ru', 'en')!;
  assert.equal(caravan.important[1], 'Три части рога можно собирать в разном порядке; гайд рекомендует начать с Mastodon Badlands.');
  const shrines = getGuideView(act2.find(zone => zone.id === 'a2_buried_shrines')!, 'en', 'en')!;
  assert.equal(shrines.checklist[0].text, 'Find the shrine at the heart of Keth, defeat Azarian, the Forsaken Son, and obtain the Essence of Water.');
});
