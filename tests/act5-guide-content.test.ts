import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView } from '../src/i18n/data';
import type { CampaignBonusDefinition, GuideEntry } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const zones = readJson<{ zones: GuideEntry[] }>('src/data/guide.json').zones.filter(z => z.act === 5);
const byId = new Map(zones.map(z => [z.id, z]));
const fields = ['rewards', 'skip', 'important', 'after', 'boss_tips', 'xp_notes', 'crafting_tips'] as const;

test('Act 5 content covers all 18 existing cards without auto-completing route tasks', () => {
  assert.equal(zones.length, 18);
  for (const zone of zones) {
    assert.ok(zone.checklist?.length, zone.id);
    assert.ok(zone.details && !Array.isArray(zone.details), zone.id);
    assert.deepEqual(zone.details.route, zone.checklist.map(task => task.text));
    assert.ok(zone.details.overlay_speedrun?.length, zone.id);
    assert.ok(zone.checklist.every(task => !task.required && task.autoCompleteMode === 'manual' && !task.autoCompleteKeywords?.length));
    assert.doesNotMatch(JSON.stringify(zone), /Предварительная карточка|Продолжить сюжет в области/);
    for (const field of fields) assert.deepEqual(zone.details[field], zone[field], `${zone.id}.${field}`);
  }
  const taskIds = zones.flatMap(zone => zone.checklist!.map(task => task.id));
  assert.equal(new Set(taskIds).size, taskIds.length);
});

test('Act 5 Russian and English cards render every instruction with matching numeric values', () => {
  const numbers = (s: string) => s.match(/\d+(?:[.,]\d+)?%?/g) ?? [];
  for (const zone of zones) {
    const ru = getGuideView(zone, 'ru')!, en = getGuideView(zone, 'en')!;
    assert.doesNotMatch(JSON.stringify(en), /[А-Яа-яЁё]/, zone.id);
    assert.deepEqual(numbers(JSON.stringify(ru)), numbers(JSON.stringify(en)), zone.id);
  }
});

test('all four Act 5 permanent reward cards have explicit reward text and remain bound to the registry', () => {
  const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => b.act === 5);
  assert.equal(bonuses.length, 4);
  for (const [id, reward] of [
    ['a5_cisterns', /5%/],
    ['a5_grand_arena', /\+2 пассивных/],
    ['a5_blighted_crypt', /\+40 духа/],
    ['a5_den_of_pleasure', /\+2 пассивных/]
  ] as const) {
    assert.ok(bonuses.some(b => b.zoneId === id), id);
    assert.match(byId.get(id)!.rewards.join(' '), reward, id);
  }
  assert.match(byId.get('a5_estate_of_high_templar')!.checklist!.map(t => t.text).join(' '), /4 бюста/);
  assert.match(byId.get('a5_square_of_the_saviour')!.boss_tips!.join(' '), /второй фазе/);
});

test('Act 5 polish keeps optional loot out of permanent bonuses and records the useful extra rewards', () => {
  const card = (id: string) => byId.get(`a5_${id}`)!;
  assert.match(card('oriath_harbour').skip.join(' '), /Адмирал.*ключ/);
  assert.match(card('blighted_crypt').rewards.join(' '), /камень умения 14 уровня/);
  assert.match(card('den_of_pleasure').rewards.join(' '), /5 разбойничьих жетонов/);
  assert.match(card('cradle_of_the_nine').rewards.join(' '), /Сумеречную доктрину/);
  assert.match(card('undercroft').skip.join(' '), /Разговор с Рэйфом можно пропустить/);
  assert.match(card('noble_terraces').skip.join(' '), /Колокола/);
  assert.match(card('procession_hall').boss_tips!.join(' '), /сопротивление молнии/);
});

test('Act 5 progression hints include NPC summons and the post-ceremony interaction', () => {
  const route = (id: string) => byId.get(`a5_${id}`)!.checklist!.map(t => t.text).join(' ');
  assert.match(route('hideaway'), /колодце/);
  assert.match(route('plaza_of_patrons'), /Призови Седруса.*Веронике/);
  assert.match(route('eternal_pantheon'), /призови Седруса и Скрытого/);
  assert.match(route('blighted_crypt'), /Призови Эльвиниен/);
  assert.match(route('cradle_of_the_nine'), /Эсси.*саркофаг.*Невинностью/);
});

test('optional statue hint solves any 8-statue configuration under the documented neighbour-toggle rule', () => {
  const card = byId.get('a5_eternal_pantheon')!;
  assert.match(card.skip.join(' '), /Сундук в круге статуй не нужен/);
  assert.ok(card.details && !Array.isArray(card.details));
  const navigation = card.details.navigation;
  assert.ok(Array.isArray(navigation));
  const hint = navigation.find((line: unknown): line is string => typeof line === 'string' && line.includes('нажми статуи'));
  assert.ok(hint);
  const sequence = hint.match(/\d+/g)!.map(Number);
  assert.deepEqual(sequence, [1, 3, 4, 6, 7]);
  const toggle = (mask: number, i: number) => mask ^ (1 << i) ^ (1 << ((i + 1) % 8)) ^ (1 << ((i + 7) % 8));
  for (let startingMask = 0; startingMask < 256; startingMask++) {
    let mask = startingMask; // A set bit represents a lowered staff.
    for (let i = 0; i < 8; i++) {
      if (mask & (1 << i)) for (const step of sequence) mask = toggle(mask, (i + step - 1) % 8);
    }
    assert.equal(mask, 0, `initial mask ${startingMask}`);
  }
});
