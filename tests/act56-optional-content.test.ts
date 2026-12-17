import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView } from '../src/i18n/data';
import type { CampaignBonusDefinition, GuideEntry } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const zones = readJson<{ zones: GuideEntry[] }>('src/data/guide.json').zones;
const byId = new Map(zones.map(zone => [zone.id, zone]));

// Marker names: https://poe2db.tw/ru/Act_5 and https://poe2db.tw/ru/Act_6.
// Optional loot: Lolcohol's Act 5 guide (Mobalytics, 2026-12-12).
// Navigation and reported spawn/drop issues: Output Lag Act 5/6 guides (2026-12-15).
test('Act 5 optional loot and secret navigation render explicitly in RU and EN', () => {
  for (const [id, field, ru, en] of [
    ['a5_slums_of_theopolis', 'rewards', /Воровские щели.*3 тайника.*редкое кольцо и оружие/, /Thieves' Hollows.*3 smugglers' caches.*rare ring and weapons/],
    ['a5_cisterns', 'rewards', /Припасы контрабандистов.*может быть редкая экипировка/, /Smugglers' Stashes.*may contain rare equipment/],
    ['a5_eternal_pantheon', 'navigation', /Тёмного спуска.*переключатель на алтаре.*лестница/, /Dark Descent.*altar switch.*ladder/],
    ['a5_estate_of_high_templar', 'navigation', /золотой бюст.*шкафом.*лестницы.*не один из сюжетных бюстов/, /golden bust.*wardrobe.*staircase.*not one of the story busts/],
  ] as const) {
    const zone = byId.get(id)!;
    for (const [language, pattern] of [['ru', ru], ['en', en]] as const) {
      const view = getGuideView(zone, language)!;
      assert.ok(view.details && !Array.isArray(view.details), id);
      const lines = view.details[field];
      assert.ok(Array.isArray(lines), id);
      assert.match(lines.join(' '), pattern, id + ':' + language);
    }
  }
});

test('Act 6 optional rare encounters and reported spawn problems do not block progression', () => {
  for (const [id, ru, en] of [
    ['a6_asalas_dream', /Верность слоновой кости.*необязательный.*постоянной награды нет/, /Ivory Allegiance.*optional.*no permanent reward/],
    ['a6_doryanis_dream', /Забракованный прототип.*не появился, продолжай сюжет.*постоянной награды нет/, /Discarded Prototype.*does not spawn, continue the story.*no permanent reward/],
    ['a6_tavakais_dream', /Нефритовое наследие.*необязательный.*без потери постоянного бонуса/, /Jade Legacy.*optional.*without losing a permanent reward/],
  ] as const) {
    const zone = byId.get(id)!;
    assert.match(getGuideView(zone, 'ru')!.skip.join(' '), ru, id);
    assert.match(getGuideView(zone, 'en')!.skip.join(' '), en, id);
    assert.equal(zone.checklist!.length, 2, id);
    assert.ok(zone.checklist!.every(task => task.autoCompleteMode === 'manual' && !task.required), id);
  }
  const doryani = byId.get('a6_doryanis_dream')!;
  assert.ok(doryani.details && !Array.isArray(doryani.details));
  assert.match((doryani.details.navigation as string[]).join(' '), /круглой области в центре сна.*иногда не появляется/);
  const oriana = byId.get('a6_orianas_dream')!;
  assert.match(getGuideView(oriana, 'ru')!.important.join(' '), /около 30 секунд.*игроки сообщают/);
  assert.match(getGuideView(oriana, 'en')!.important.join(' '), /about 30 seconds.*players have reported/);
  assert.match(oriana.checklist!.map(task => task.text).join(' '), /Забери и используй книгу специализации/);
});

test('optional polish keeps all 96 cards, 31 permanent rewards and six Act 5–6 bonus identities', () => {
  const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses;
  assert.equal(zones.length, 96);
  assert.equal(bonuses.length, 31);
  assert.deepEqual(
    bonuses.filter(bonus => bonus.act === 5 || bonus.act === 6).map(bonus => bonus.zoneId).sort(),
    ['a5_blighted_crypt', 'a5_cisterns', 'a5_den_of_pleasure', 'a5_grand_arena', 'a6_nexus_of_nightmare', 'a6_orianas_dream'].sort()
  );
});
