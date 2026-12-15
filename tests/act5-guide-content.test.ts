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
