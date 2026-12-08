import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigStore, normalizeAppConfig } from '../src/main/services/config-store';
import { getGuideView, getGuideZoneName, getCampaignBonusView, getDisplayZoneName, translateDataText } from '../src/i18n/data';
import { localizeGameNames } from '../src/i18n/game-names';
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
      assert.equal(mixed.recommendedLevelLabel, original.recommendedLevelLabel, entry.id);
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
  assert.ok(ru.checklist.some(item => item.text === 'Убить Beira у ритуала.'));
  assert.ok(ru.checklist.some(item => item.text.includes('+10% сопротивления холоду')));
  const en = getGuideView(entry, 'en', 'ru')!;
  assert.equal(en.zoneName, 'Клирфелл');
  assert.ok(en.checklist.some(item => item.text === 'Defeat Бейра at the ritual site.'));
  assert.equal(formatZoneOption(entry, 'ru', 'legacy-0.5', 'en'), 'Акт 1 · Clearfell');
  const bonus = getCampaignBonusView(bonuses.find(b => b.id === 'act1_clearfell_beira_cold_res'), 'ru', 'en')!;
  assert.equal(bonus.displaySource, 'Beira');
  assert.equal(bonus.displayTitle, '+10% сопротивления холоду');
  assert.equal(bonus.displayZoneName, 'Clearfell');
});

test('curated cases and longest aliases translate without replacing ordinary words or quest item names', () => {
  assert.equal(localizeGameNames('В Дредноуте победить Яманру, Чудовище.', 'ru', 'en'), 'В The Dreadnought победить Jamanra, the Abomination.');
  assert.equal(localizeGameNames('В Кете найти Сердце Кета.', 'ru', 'en'), 'В Keth найти Сердце Кета.');
  assert.equal(localizeGameNames('Найти Жертвенное сердце.', 'ru', 'en'), 'Найти Жертвенное сердце.');
  assert.equal(localizeGameNames('Keep moving on the riverbank.', 'en', 'ru'), 'Keep moving on the riverbank.');
  assert.equal(localizeGameNames('Кетчуп и неизвестный босс.', 'ru', 'en'), 'Кетчуп и неизвестный босс.');
  assert.equal(getDisplayZoneName('Жертвенное сердце', 'ru', 'en'), 'Sacrificial Heart');
  assert.equal(getDisplayZoneName('Shrike Island', 'en', 'ru', true), 'Остров криков');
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
    ['Колодец душ', 'Well of Souls'],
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
