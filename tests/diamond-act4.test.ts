import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView } from '../src/i18n/data';
import type { GuideEntry, CampaignBonusDefinition, LevelReminder } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const guide = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const act4 = guide.zones.filter(zone => zone.act === 4);
const byId = (id: string) => act4.find(zone => zone.id === id)!;
const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => b.act === 4);
const noCyrillic = (text: string, context: string) => assert.doesNotMatch(text, /[А-Яа-яЁё]/, context);

test('Diamond Act 4 uses translated runtime copy in both overlay and details', () => {
  assert.equal(act4.length, 18);
  for (const zone of act4) {
    const view = getGuideView(zone, 'en')!;
    for (const text of [view.zoneName, view.nextZoneName, view.recommendedLevelLabel,
      ...view.checklist.map(item => item.text), ...view.rewards, ...view.important, ...view.skip,
      ...view.after, ...view.bossTips, ...view.xpNotes, ...view.craftingTips]) {
      noCyrillic(text, zone.id);
    }
    const details = view.details;
    if (details && !Array.isArray(details)) {
      for (const [field, value] of Object.entries(details)) {
        if (Array.isArray(value)) for (const text of value) noCyrillic(String(text), `${zone.id}.${field}`);
      }
    }
  }
  for (const bonus of bonuses) {
    const view = getCampaignBonusView(bonus, 'en')!;
    for (const text of [view.displayTitle, view.displaySource, view.displayZoneName, ...view.displayDetails]) noCyrillic(text, bonus.id);
  }
  for (const reminder of guide.global_reminders.vendor_checkpoints.filter(r => [45, 50, 51].includes(r.level))) {
    const view = getLevelReminderView(reminder, 'en')!;
    for (const text of [view.displayTitle, ...view.displayItems]) noCyrillic(text, reminder.id);
  }
});

test('Diamond Act 4 keeps overlay and detailed guide aligned', () => {
  for (const zone of act4) {
    const details = zone.details;
    assert.ok(details && !Array.isArray(details), zone.id);
    assert.deepEqual(details.route, zone.checklist?.map(item => item.text), zone.id);
    for (const key of ['important', 'skip', 'rewards', 'boss_tips', 'after', 'xp_notes', 'crafting_tips'] as const) {
      assert.deepEqual(details[key], zone[key], `${zone.id}.${key}`);
    }
    assert.ok(zone.important.length <= 2 && zone.skip.length <= 3, zone.id);
    assert.ok(details.overlay_speedrun?.length && details.overlay_speedrun.length <= 3, zone.id);
  }
});

test('Act 4 distinguishes permanent bonuses and their redemption', () => {
  assert.equal(bonuses.length, 8);
  const value = (id: string) => bonuses.find(b => b.id === id)?.reward.value;
  assert.equal(value('act4_journeys_end_freya_tujen_weapon_points'), 2);
  assert.equal(value('act4_halls_dead_navali_weapon_points'), 2);
  assert.equal(value('act4_eye_hinekora_mana'), 5);
  assert.match(byId('a4_whakapanu_island').rewards.join(' '), /30%.*15%.*12%.*12%/);
  assert.match(byId('a4_abandoned_prison').important.join(' '), /можно поменять/);
  assert.match(byId('a4_halls_of_the_dead').rewards.join(' '), /силы.*огню.*интеллекта.*холоду.*ловкости.*молнии/);
  assert.match(byId('a4_trial_of_ancestors').checklist!.map(t => t.text).join(' '), /использовать её/);
});

test('Act 4 separates island story objectives, Matiki and optional Expedition', () => {
  assert.match(byId('a4_kingsmarch').important.join(' '), /три фрагмента оружия/);
  assert.match(byId('a4_plunders_point').important.join(' '), /не обязательный этап/);
  assert.match(byId('a4_eye_hinekora').important.join(' '), /спасения Матики/);
  for (const zoneId of ['a4_volcanic_warrens', 'a4_singing_caverns', 'a4_solitary_chambers', 'a4_isle_of_screams']) {
    const item = byId(zoneId).checklist!.find(t => t.id === `${zoneId}_matiki`);
    assert.ok(item, zoneId);
    assert.equal(item.autoCompleteMode, 'manual');
    assert.equal(item.required, false);
    assert.deepEqual(item.autoCompleteKeywords, []);
  }
  assert.match(byId('a4_journeys_end').important.join(' '), /Омнифобия/);
});
