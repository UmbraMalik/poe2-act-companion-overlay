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
const matrix = readJson<Record<string, AuditRow>>('tests/fixtures/act4-localization-audit.json');
const { zones, global_reminders } = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const { bonuses } = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json');
const act4 = zones.filter(zone => zone.act === 4);
const rewards = bonuses.filter(bonus => bonus.act === 4);
const reminders = global_reminders.vendor_checkpoints.filter(reminder => reminder.level >= 46 && reminder.level <= 52);

const spikes = readJson<PowerSpike[]>('src/data/power-spikes.json').filter(spike => spike.level >= 46 && spike.level <= 52);

for (const language of ['ru', 'en'] as const) {
  for (const names of ['auto', 'ru', 'en'] as const) {
    test(`Act 4 audited display matrix: UI ${language}, names ${names}`, () => {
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
      assert.equal(act4.length, 18);
      assert.equal(rewards.length, 8);
      assert.equal(reminders.length, 2);
      assert.equal(spikes.length, 1);
      for (const zone of act4) {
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
      assert.equal(seen.size, 484);
      assert.deepEqual([...seen].sort(), Object.keys(matrix).sort());
    });
  }
}

// Independently selected canonical names: https://poe2db.tw/ru/Act_4 and https://poe2db.tw/us/Act_4
const areas = [
  ["a4_kingsmarch", "Кингсмарш", "Kingsmarch"],
  ["a4_kids_bay", "Кеджский залив", "Kedge Bay"],
  ["a4_journeys_end", "Конец странствия", "Journey's End"],
  ["a4_isle_of_kin", "Остров Рода", "Isle of Kin"],
  ["a4_volcanic_warrens", "Вулканические лабиринты", "Volcanic Warrens"],
  ["a4_whakapanu_island", "Остров Вакапану", "Whakapanu Island"],
  ["a4_singing_caverns", "Поющие пещеры", "Singing Caverns"],
  ["a4_abandoned_prison", "Заброшенная тюрьма", "Abandoned Prison"],
  ["a4_solitary_chambers", "Одиночные камеры", "Solitary Confinement"],
  ["a4_isle_of_screams", "Остров сорокопутов", "Shrike Island"],
  ["a4_eye_hinekora", "Глаз Хинекоры", "Eye of Hinekora"],
  ["a4_halls_of_the_dead", "Залы мёртвых", "Halls of the Dead"],
  ["a4_trial_of_ancestors", "Испытание предков", "Trial of the Ancestors"],
  ["a4_arastas", "Арастас", "Arastas"],
  ["a4_excavation", "Раскопки", "The Excavation"],
  ["a4_plunders_point", "Мыс грабителя", "Plunder's Point"],
  ["a4_ngakanu", "Нгакану", "Ngakanu"],
  ["a4_heart_of_the_tribe", "Сердце племени", "Heart of the Tribe"],
] as const;

test('Act 4 canonical guide names and legacy aliases in every language mode', () => {
  for (const [id, ru, en] of areas) {
    const zone = act4.find(z => z.id === id)!;
    for (const ui of ['ru', 'en'] as const) for (const preference of ['auto', 'ru', 'en'] as const) {
      const target = preference === 'auto' ? ui : preference;
      const expected = target === 'ru' ? ru : en;
      assert.equal(getGuideView(zone, ui, preference)!.zoneName, expected, id);
      assert.equal(getGuideZoneName(zone, target), expected, id);
      for (const raw of [ru, en, zone.zone_ru, zone.zone_en]) {
        assert.equal(getDisplayZoneName(raw, ui, preference, true), expected, raw);
      }
    }
  }
  assert.equal(getDisplayZoneName('Isle of Screams', 'en', 'ru', true), 'Остров сорокопутов');
  assert.equal(getDisplayZoneName('Solitary Chambers', 'ru', 'en', true), 'Solitary Confinement');
});

test('Act 4 canonical encounter and landmark names in both directions', () => {
  for (const [ru, en] of [
    ['Мимбок, порабощённый', 'Mimbok, the Enslaved'],
    ['Тавакаи, вождь', 'Tavakai, the Chieftain'],
    ['Торвиан, Длань Спасителя', 'Torvian, Hand of the Saviour'],
    ['Дальняя стоянка', 'Remote Station'],
    ['Могила Навали', "Navali's Rest"],
    ['Магмовые близнецы', 'Magma Twins']
  ]) {
    assert.equal(localizeKnownGameName(ru, 'en'), en, ru);
    assert.equal(localizeKnownGameName(en, 'ru'), ru, en);
  }
});

test('Act 4 NPC names follow game language while quest items follow UI language', () => {
  const hub = act4.find(z => z.id === 'a4_kingsmarch')!;
  assert.equal(getGuideView(hub, 'ru', 'en')!.checklist[0].text, 'Поговорить с Doryani, Alva, Rog, Tujen и Makoru по активным заданиям.');
  assert.equal(getGuideView(hub, 'en', 'ru')!.checklist[0].text, 'Speak to Дориани, Альва, Рог, Туджин and Макору as directed by your quests.');
  assert.equal(localizeGameNames('Use Yama’s Silver Coin and speak to Navali.', 'en', 'ru'), 'Use Yama’s Silver Coin and speak to Навали.');
  assert.equal(localizeGameNames('Серебряная монета Ямы; Белый Яма.', 'ru', 'en'), 'Серебряная монета Ямы; Yama the White.');
  assert.equal(translateDataText('В Заброшенном посту вызвать Фарроу.', 'ru', 'en'), 'На Remote Station вызвать Farrow.');
});
