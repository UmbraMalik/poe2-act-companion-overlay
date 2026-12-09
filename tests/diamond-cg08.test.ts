import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getLevelReminderView, getPowerSpikeView } from '../src/i18n/data';
import { buildReminderRoadmap, filterReminderRoadmap } from '../src/renderer/companion-reminders-model';
import type { GuideEntry, LevelReminder, PowerSpike } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const guide = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const reminders = guide.global_reminders.vendor_checkpoints;
const spikes = readJson<PowerSpike[]>('src/data/power-spikes.json');
const zone = (id: string) => guide.zones.find(z => z.id === id)!;

test('CG-08 keeps unique reminder IDs and one vendor reminder per level, including every flask upgrade', () => {
  assert.equal(new Set(reminders.map(r => r.id)).size, reminders.length);
  assert.equal(new Set(reminders.map(r => r.level)).size, reminders.length);
  assert.deepEqual(reminders.map(r => r.level), [4,10,11,16,22,23,28,30,33,38,40,45,50,51,55,59,60,62,67,72,77,78,79]);
  const values = [[4,90,70],[10,150,90],[16,260,110],[23,340,165],[30,450,165],[40,710,185],[50,840,285],[60,920,310]];
  for (const [level, life, mana] of values) {
    const r = reminders.find(r => r.level === level)!;
    assert.match(r.items.join(' '), new RegExp(`${life} здоровья.*${mana} маны`), r.id);
  }
  assert.match(reminders.find(r => r.level === 30)!.items.join(' '), /те же 165 маны, но быстрее/);
  assert.equal(reminders.find(r => r.level === 16)!.id, 'vendor_16');
});

test('CG-08 all reminder and power spike runtime views are bilingual', () => {
  for (const r of reminders) {
    const view = getLevelReminderView(r, 'en')!;
    for (const line of [view.displayTitle, ...view.displayItems]) assert.doesNotMatch(line, /[А-Яа-яЁё]/, r.id);
    assert.ok(r.items.length >= 1 && r.items.length <= 3);
  }
  for (const r of spikes) {
    const view = getPowerSpikeView(r, 'en')!;
    for (const line of [view.displayTitle, ...view.displayItems]) assert.doesNotMatch(line, /[А-Яа-яЁё]/, r.id);
  }
  assert.deepEqual(spikes.map(r => [r.id,r.level]), [['weapon_16',16],['gear_28',28],['core_setup_52',52],['maps_60',60]]);
});

test('CG-08 distinguishes equipment sockets from skill support sockets and specifies quest gem levels', () => {
  const village = zone('a1_ogham_village');
  assert.match(village.rewards.join(' '), /сфера астромантии/);
  assert.doesNotMatch(JSON.stringify(village), /златокузнеца/);
  assert.match(zone('a3_sandswept_marsh').crafting_tips!.join(' '), /до трёх/);
  assert.match(zone('a3_molten_vault').rewards.join(' '), /11-го уровня/);
  for (const id of ['a4_whakapanu_island','a4_abandoned_prison','a4_isle_of_screams']) {
    assert.match(zone(id).rewards.join(' '), /12-го уровня/, id);
  }
  assert.match(zone('a4_isle_of_kin').rewards.join(' '), /камень поддержки 4-го уровня/);
  assert.match(zone('a4_journeys_end').rewards.join(' '), /13-го уровня/);
  assert.match(spikes.find(r => r.id === 'core_setup_52')!.items.join(' '), /четыре гнезда поддержки/);
});

test('CG-08 XP and crafting tips agree between overlay and detailed guide in both languages', () => {
  for (const z of guide.zones.filter(z => typeof z.act === 'number' && [1,2,3,4].includes(z.act))) {
    const details = z.details;
    assert.ok(details && !Array.isArray(details), z.id);
    for (const key of ['xp_notes','crafting_tips','rewards'] as const) assert.deepEqual(details[key], z[key], `${z.id}.${key}`);
    const en = getGuideView(z, 'en')!;
    for (const line of [...en.xpNotes, ...en.craftingTips, ...en.rewards]) assert.doesNotMatch(line, /[А-Яа-яЁё]/, z.id);
  }
});

test('CG-08 shows the combined level 16 checkpoint in both Companion vendor groups', () => {
  const roadmap = buildReminderRoadmap(reminders, spikes);
  for (const category of ['flasks', 'gear'] as const) {
    const rows = filterReminderRoadmap(roadmap, category, false, 16);
    assert.equal(rows.filter(row => row.key === 'vendor:vendor_16').length, 1);
  }
});
