import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigStore, normalizeAppConfig } from '../src/main/services/config-store';
import { getGuideView, getGuideZoneName, getCampaignBonusView, getDisplayZoneName, translateDataText, getLevelReminderView, getPowerSpikeView } from '../src/i18n/data';
import { localizeGameNames, localizeKnownGameName } from '../src/i18n/game-names';
import { getZoneRecognitionView } from '../src/renderer/log-health';
import { getSceneDisplayName } from '../src/renderer/companion-helpers';
import { getOverlaySpeedrunLines } from '../src/renderer/pages/overlay-content';
import { formatZoneOption } from '../src/renderer/utils';
import { resolveGameNamesLanguage } from '../src/shared/game-names-language';
import type { AppConfig, CampaignBonusDefinition, GuideEntry } from '../src/shared/types';
import { readJson, readText } from './helpers/loadJson';

const { zones } = readJson<{ zones: GuideEntry[] }>('src/data/guide.json');
const { bonuses } = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json');
const zone = (id: string) => zones.find(z => z.id === id)!;

test('game names preference defaults to interface and survives config reload independently', () => {
  assert.equal(normalizeAppConfig({}).gameNamesLanguage, 'auto');
  assert.equal(normalizeAppConfig({ gameNamesLanguage: 'broken' } as unknown as Partial<AppConfig>).gameNamesLanguage, 'auto');
  const dir = mkdtempSync(join(tmpdir(), 'poe-game-names-'));
  try {
    const path = join(dir, 'config.json');
    const store = new ConfigStore(path);
    store.load();
    store.updateSettings({ appLanguage: 'ru', gameNamesLanguage: 'en' });
    assert.equal(new ConfigStore(path).load().gameNamesLanguage, 'en');
    const changed = store.updateSettings({ appLanguage: 'en' });
    assert.equal(changed.gameNamesLanguage, 'en');
    assert.equal(store.updateSettings({ gameNamesLanguage: 'ru' }).appLanguage, 'en');
    assert.equal(store.updateSettings({ gameNamesLanguage: 'auto' }).gameNamesLanguage, 'auto');
    assert.equal(resolveGameNamesLanguage('en', 'auto'), 'en');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('all current zone titles follow the independent names language; auto and matching modes are unchanged', () => {
  for (const entry of zones) {
    for (const language of ['ru', 'en'] as const) {
      const other = language === 'ru' ? 'en' : 'ru';
      const original = getGuideView(entry, language)!;
      assert.deepEqual(getGuideView(entry, language, 'auto'), original, entry.id);
      assert.deepEqual(getGuideView(entry, language, language), original, entry.id);
      const mixed = getGuideView(entry, language, other)!;
      assert.equal(mixed.zoneName, getGuideZoneName(entry, other), entry.id);
      if (entry.id === 'a1_manor_ramparts') {
        assert.equal(mixed.recommendedLevelLabel, language === 'ru' ? '11+ / перед Ogham Manor 13' : '11+ / before Замок Огам 13');
      } else if (entry.id === 'a2_halani_gates') {
        assert.equal(mixed.recommendedLevelLabel, language === 'ru' ? '17.5+ / перед Jamanra 18' : '17.5+ / before Яманра 18');
      } else {
        assert.equal(mixed.recommendedLevelLabel, original.recommendedLevelLabel, entry.id);
      }
      assert.deepEqual(mixed.checklist.map(({ text, ...item }) => item), original.checklist.map(({ text, ...item }) => item), entry.id);
      const next = zones.find(z => z.zone_ru === entry.next_zone_ru);
      if (next) assert.equal(mixed.nextZoneName, getGuideZoneName(next, other), entry.id);
    }
  }
});

test('mixed names preserve instructions and rewards in both directions', () => {
  const entry = zone('a1_clearfell');
  const ru = getGuideView(entry, 'ru', 'en')!;
  assert.equal(ru.zoneName, 'Clearfell');
  assert.equal(ru.nextZoneName, 'The Grelwood');
  assert.ok(ru.checklist.some(item => item.text === 'Убить Beira of the Rotten Pack у ритуала.'));
  assert.ok(ru.checklist.some(item => item.text.includes('+10% сопротивления холоду')));
  const en = getGuideView(entry, 'en', 'ru')!;
  assert.equal(en.zoneName, 'Клирфелл');
  assert.ok(en.checklist.some(item => item.text === 'Defeat Бейра из Гнилой стаи at the ritual site.'));
  assert.equal(formatZoneOption(entry, 'ru', 'legacy-0.5', 'en'), 'Акт 1 · Clearfell');
  const bonus = getCampaignBonusView(bonuses.find(b => b.id === 'act1_clearfell_beira_cold_res'), 'ru', 'en')!;
  assert.equal(bonus.displaySource, 'Beira of the Rotten Pack');
  assert.equal(bonus.displayTitle, '+10% сопротивления холоду');
  assert.equal(bonus.displayZoneName, 'Clearfell');
});

test('curated cases and longest aliases translate without replacing ordinary words or quest item names', () => {
  assert.equal(localizeGameNames('В Дредноуте победить Яманру, Чудовище.', 'ru', 'en'), 'В Dreadnought победить Jamanra, the Abomination.');
  assert.equal(localizeGameNames('В Кете найти Сердце Кета.', 'ru', 'en'), 'В Keth найти Сердце Кета.');
  assert.equal(localizeGameNames('Найти Жертвенное сердце.', 'ru', 'en'), 'Найти Жертвенное сердце.');
  assert.equal(localizeGameNames('Keep moving on the riverbank.', 'en', 'ru'), 'Keep moving on the riverbank.');
  assert.equal(localizeGameNames('Кетчуп и неизвестный босс.', 'ru', 'en'), 'Кетчуп и неизвестный босс.');
  assert.equal(getDisplayZoneName('Жертвенное сердце', 'ru', 'en'), 'Sacrificial Heart');
  assert.equal(getDisplayZoneName('Shrike Island', 'en', 'ru', true), 'Остров сорокопутов');
  assert.equal(getDisplayZoneName('New unknown zone', 'en', 'ru', true), 'New unknown zone');
});

test('overlay speedrun uses the same localized details and both modes preserve their numbers', () => {
  for (const entry of zones) {
    for (const language of ['ru', 'en'] as const) {
      const other = language === 'ru' ? 'en' : 'ru';
      const original = getOverlaySpeedrunLines(entry, language);
      const mixed = getOverlaySpeedrunLines(entry, language, other);
      assert.equal(original.length, mixed.length, entry.id);
      assert.deepEqual(original.map(s => s.match(/\d+(?:[.,]\d+)?/g)), mixed.map(s => s.match(/\d+(?:[.,]\d+)?/g)), entry.id);
    }
  }
});

test('settings and reduced overlay snapshot forward the independent preference', () => {
  const settings = readText('src/renderer/pages/SettingsPage.tsx');
  assert.match(settings, /ariaLabel=\{t\('settings.gameNamesLanguageField'\)\}/);
  assert.match(settings, /updateSettings\(\{ gameNamesLanguage:/);
  assert.match(readText('src/main/app-state-controller.ts'), /gameNamesLanguage: config\.gameNamesLanguage/);
  assert.match(readText('src/renderer/pages/OverlayPage.tsx'), /getGuideView\(guide, language, config\.gameNamesLanguage\)/);
  assert.match(readText('src/renderer/pages/CompanionPage.tsx'), /\[guide, language, names\]/);
  assert.match(readText('src/renderer/RunHistoryDetailPanel.tsx'), /previous\.names === next\.names/);
});

test('raw scene titles follow the name preference independently of the client and interface languages', () => {
  const pairs = [
    ['Искажённое убежище', 'Twisted Hideout'],
    ['Убежище в Чёрном соборе', 'Black Cathedral Hideout'],
    ['Убежище на Дредноуте', 'The Dreadnought Hideout'],
    ['Колодец душ', 'The Well of Souls'],
    ['Клирфелл', 'Clearfell']
  ] as const;
  for (const [ru, en] of pairs) {
    for (const raw of [ru, en]) {
      for (const ui of ['ru', 'en'] as const) {
        assert.equal(getDisplayZoneName(raw, ui, 'auto', true), ui === 'en' ? en : ru);
        assert.equal(getDisplayZoneName(raw, ui, 'ru', true), ru);
        assert.equal(getDisplayZoneName(raw, ui, 'en', true), en);
      }
    }
  }
  assert.equal(getDisplayZoneName('Искаженное убежище', 'en', 'auto', true), 'Twisted Hideout');
  assert.equal(getDisplayZoneName('Unknown Custom Hideout', 'ru', 'auto', true), 'Unknown Custom Hideout');
  assert.equal(getDisplayZoneName('Неизвестная новая зона', 'en', 'auto', true), 'Неизвестная новая зона');
  assert.equal(localizeGameNames('Искажённое убежище', 'ru', 'en'), 'Искажённое убежище');
});


test('overlay and companion scene resolver translates raw titles without a guide in all scene kinds', () => {
  for (const sceneKind of ['town', 'gameplay', 'unknown'] as const) {
    const snapshot = {
      currentGuideEntry: null,
      currentZone: { rawZoneName: 'Искажённое убежище', guide: null, sceneKind, actHint: null }
    };
    assert.equal(getSceneDisplayName(snapshot, 'en', 'auto'), 'Twisted Hideout');
    assert.equal(getSceneDisplayName(snapshot, 'ru', 'en'), 'Twisted Hideout');
    assert.equal(getSceneDisplayName(snapshot, 'en', 'ru'), 'Искажённое убежище');
    assert.equal(getSceneDisplayName(snapshot, 'ru', 'auto'), 'Искажённое убежище');
    assert.equal(snapshot.currentZone.rawZoneName, 'Искажённое убежище');
  }
  const guide = zone('a1_clearfell');
  const snapshot = { currentGuideEntry: guide, currentZone: { rawZoneName: 'Клирфелл', guide, sceneKind: 'gameplay' as const, actHint: 1 } };
  assert.equal(getSceneDisplayName(snapshot, 'en', 'auto'), 'Clearfell');
});

test('Grelwood screenshot: both language directions cover declined names, landmarks and optional bosses', () => {
  const entry = zone('a1_grelwood');
  const ru = getGuideView(entry, 'ru', 'en')!;
  assert.ok(getOverlaySpeedrunLines(entry, 'ru', 'en').includes('Река — к The Red Vale; корни — к The Tree of Souls; грибы — к The Grim Tangle.'));
  assert.ok(ru.skip.includes('The Brambleghast можно пропустить, если не нужен камень умения 2-го уровня.'));
  assert.ok(ru.checklist.some(item => item.text === 'Найти хижину Areagne и взаимодействовать с котлом.'));
  assert.ok(ru.important.some(line => line.includes('Tree of Souls')));
  assert.ok(getOverlaySpeedrunLines(entry, 'en', 'ru').includes('River: Красная Долина; roots: Дерево Душ; mushrooms: Мрачные заросли.'));
  assert.ok(getGuideView(entry, 'en', 'ru')!.skip.includes('Skip Жуткий колючник if you do not need a level 2 skill gem.'));
  assert.equal(getGuideView(entry, 'ru', 'auto')!.zoneName, 'Грельвуд');
});

test('declined and shortened names are covered across acts 1–4', () => {
  const pairs = [
    ['к Замку Огам', 'к Ogham Manor'], ['к Колокольщику', 'к The Crowbell'],
    ['к Фрейторну', 'к Freythorn'], ['к Стенам замка', 'к The Manor Ramparts'],
    ['к Разрушителю гнева', 'к Rathbreaker'], ['к Балбале', 'к Balbala'],
    ['к Костяным ямам', 'к The Bone Pits'], ['над Рэттлкейджем', 'над Rattlecage'],
    ['к Шпилям Дешара', 'к The Spires of Deshar'], ['к Топям химеридов', 'к Chimeral Wetlands'],
    ['в Машинариуме', "в Jiquani's Machinarium"], ['в Матлане', 'в The Matlan Waterways'],
    ['к Затопленному городу', 'к The Drowned City'], ['к Азаку', 'к The Azak Bog'],
    ['в Руинах ваал', 'в Vaal Ruins'], ['в Глазе Хинекоры', 'в Eye of Hinekora'],
    ['к Торвиану', 'к Torvian'], ['к Раскопкам', 'к The Excavation'],
    ['к Сердцу племени', 'к Heart of the Tribe'], ['в Заброшенном посту', 'в Remote Station'],
    ['Клешнехруст', 'Clawcrunch'], ['Безумного Мясника', 'Mad Butcher'],
    ['в Обреченной шахте', 'в Doomed Mine'], ['в Черных палатах', 'в The Black Chambers'],
  ];
  for (const [source, expected] of pairs) assert.equal(localizeGameNames(source, 'ru', 'en'), expected, source);
});

test('English articles, aliases and apostrophes resolve without partially translated names', () => {
  for (const [source, expected] of [
    ['The Bloated Miller', 'Раздувшийся мельник'], ['the Miller', 'Раздувшийся мельник'], ['Red Vale', 'Красная Долина'],
    ['the Red Vale', 'Красная Долина'], ['the Grim Tangle', 'Мрачные заросли'],
    ['the Temple of Chaos', 'Храм Хаоса'], ['Rattlecage, the Earthbreaker', 'Громокост, Сотрясатель земли'],
    ['Areagne, Forgotten Witch', 'Ареагна, забытая ведьма'], ['the Brambleghast', 'Жуткий колючник'],
    ['Jiquani’s Sanctum', 'Святилище Джиквани'], ['Well of Souls', 'Колодец душ'],
    ['Whakapanu', 'Остров Вакапану'], ['the Mad Butcher', 'Безумный мясник'],
  ]) assert.equal(localizeGameNames(source, 'en', 'ru'), expected, source);
});

test('exact zone display values are independent of client spelling; non-name labels follow UI language', () => {
  assert.equal(getDisplayZoneName('  the red vale  ', 'ru', 'ru'), 'Красная Долина');
  assert.equal(getDisplayZoneName('Мрачным зарослям', 'en', 'en'), 'The Grim Tangle');
  assert.equal(getDisplayZoneName('Акт 5 — маршрут уточняется', 'ru', 'en'), 'Акт 5 — маршрут уточняется');
  assert.equal(getDisplayZoneName('Акт 5 — маршрут уточняется', 'en', 'ru'), 'Act 5 — route pending verification');
  const catalog = readJson<Array<[string, string, string[], string[]]>>('src/i18n/game-name-catalog.json');
  for (const [ru, en, ruAliases, enAliases] of catalog) {
    for (const alias of [ru, en, ...ruAliases, ...enAliases]) {
      assert.equal(localizeKnownGameName(alias, 'ru'), ru, alias);
      assert.equal(localizeKnownGameName(alias, 'en'), en, alias);
    }
  }
});

test('contextual names do not duplicate full names or translate ordinary nouns and quest items', () => {
  assert.equal(localizeGameNames('Открыть дверь в Святилище Джиквани малым ядром души.', 'ru', 'en'), "Открыть дверь в Jiquani's Sanctum малым ядром души.");
  assert.equal(localizeGameNames('Найти переход в Чёрные палаты (Чёрные залы).', 'ru', 'en'), 'Найти переход в The Black Chambers.');
  assert.equal(localizeGameNames('Ищи спуск в Сердце Кета; эта часть маршрута включена в карточку святилищ.', 'ru', 'en'), 'Ищи спуск в Heart of Keth; эта часть маршрута включена в карточку святилищ.');
  assert.equal(localizeGameNames('Сохрани её вместе с Реликвией клана Кабалы.', 'ru', 'en'), 'Сохрани её вместе с Реликвией клана Кабалы.');
  assert.equal(localizeGameNames('Use the Kabala Clan Relic and the Sacrificial Heart.', 'en', 'ru'), 'Use the Kabala Clan Relic and the Sacrificial Heart.');
  assert.equal(localizeGameNames('Святилище — отдельная цель. Топи и река.', 'ru', 'en'), 'Святилище — отдельная цель. Топи и река.');
  assert.equal(localizeGameNames('Follow the riverbank and find a shrine.', 'en', 'ru'), 'Follow the riverbank and find a shrine.');
  assert.equal(localizeGameNames('Колодец и реликвия.', 'ru', 'en'), 'Колодец и реликвия.');
});

test('reminders and settings previews honor independent names without changing the instructions', () => {
  const reminder = { id: 'named-reminder', level: 4, type: 'gear', title: 'Грельвуд', items: ['Убить Бейру у ритуала.'] };
  const power = { id: 'named-power', level: 4, title: 'Грельвуд', items: ['Убить Бейру у ритуала.'] };
  for (const view of [getLevelReminderView(reminder, 'ru', 'en'), getPowerSpikeView(power, 'ru', 'en')]) {
    assert.equal(view?.displayTitle, 'The Grelwood');
    assert.deepEqual(view?.displayItems, ['Убить Beira of the Rotten Pack у ритуала.']);
  }
  assert.match(readText('src/renderer/CompanionReminders.tsx'), /translateDataText\(value, language, config\.gameNamesLanguage\)/);
  assert.match(readText('src/renderer/pages/overlay-content.ts'), /getLevelReminderView\(entry, language, snapshot\.config\.gameNamesLanguage\)/);
  assert.match(readText('src/renderer/pages/SettingsPage.tsx'), /getLevelReminderView\(activeLevelReminder, appLanguage, config\.gameNamesLanguage\)/);
});

test('known area names in no-guide notices and setup wizard follow the independent preference', () => {
  const now = Date.parse('2026-12-08T10:00:00Z');
  const snapshot = {
    runtime: { logWatcherStatus: 'ready' as const, watchedLogPath: 'Client.txt', lastActivityAt: new Date(now).toISOString(), lastMatchedAt: null },
    currentZone: { rawZoneName: 'Колодец душ', sceneKind: 'gameplay' as const, guide: null },
    config: { gameNamesLanguage: 'en' as const }
  };
  assert.match(getZoneRecognitionView(snapshot, 'ru', now).noGuideText, /Well of Souls/);
  assert.match(getZoneRecognitionView({ ...snapshot, config: { gameNamesLanguage: 'ru' } }, 'en', now).noGuideText, /Колодец душ/);
  assert.match(readText('src/renderer/FirstRunWizard.tsx'), /getSceneDisplayName\(\{ currentGuideEntry, currentZone \}, language, config\.gameNamesLanguage\)/);
});
