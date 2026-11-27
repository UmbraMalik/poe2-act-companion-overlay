import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView } from '../src/i18n/data';
import type { GuideEntry, CampaignBonusDefinition, LevelReminder } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const guide = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const act2 = guide.zones.filter(zone => zone.act === 2);
const byId = (id: string) => act2.find(zone => zone.id === id)!;
const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => b.act === 2);
const noCyrillic = (text: string, context: string) => assert.doesNotMatch(text, /[А-Яа-яЁё]/, context);

test('Diamond Act 2 uses translated runtime copy in both overlay and details', () => {
  assert.equal(act2.length, 19);
  for (const zone of act2) {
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
  for (const reminder of guide.global_reminders.vendor_checkpoints.filter(r => [16, 22, 23, 28].includes(r.level))) {
    const view = getLevelReminderView(reminder, 'en')!;
    for (const text of [view.displayTitle, ...view.displayItems]) noCyrillic(text, reminder.id);
  }
});

test('Diamond Act 2 prioritizes story, distinguishes optional branches and keeps both reward surfaces aligned', () => {
  for (const zone of act2) {
    const details = zone.details;
    assert.ok(details && !Array.isArray(details), zone.id);
    assert.deepEqual(details.route, zone.checklist?.map(item => item.text), zone.id);
    for (const key of ['important', 'skip', 'rewards', 'boss_tips', 'after'] as const) {
      assert.deepEqual(details[key], zone[key], `${zone.id}.${key}`);
    }
    assert.ok(zone.important.length <= 2 && zone.skip.length <= 3, zone.id);
    assert.ok(details.overlay_speedrun?.length && details.overlay_speedrun.length <= 3, zone.id);
  }
  assert.match(byId('a2_mastodon_badlands').important[0], /не обязательна/);
  assert.equal(byId('a2_mastodon_badlands').next_zone_ru, byId('a2_bone_pits').zone_ru);
  assert.equal(byId('a2_dreadnought').next_zone_ru, guide.zones.find(z => z.id === 'a3_sandswept_marsh')?.zone_ru);
  assert.match(byId('a2_trial_of_the_sekhemas').important[1], /не требует/);
  assert.match(byId('a2_spires_deshar').checklist![1].text, /Тор Гула/);
  assert.match(byId('a2_lost_city').rewards.join(' '), /Золотой гробницы/);
});

test('Act 2 permanent reward values are unchanged and Ancient Vows is explained', () => {
  assert.equal(bonuses.length, 6);
  const value = (id: string) => bonuses.find(b => b.id === id)?.reward.value;
  assert.equal(value('act2_keth_snake_boss_weapon_points'), 2);
  assert.equal(value('act2_deshar_final_letter_weapon_points'), 2);
  assert.equal(value('act2_spires_deshar_garukhan_lightning_res'), 10);
  assert.equal(value('act2_valley_titans_ancient_vows_choice'), 1);
  const description = byId('a2_valley_titans').rewards.join(' ');
  assert.match(description, /\+1 ячейка оберега/);
  assert.match(description, /\+30%.*ИЛИ \+30%/);
});

test('New Act 2 tasks have independent manual completion and unique IDs', () => {
  const ids = new Set<string>();
  for (const zone of act2) for (const item of zone.checklist ?? []) {
    assert.ok(!ids.has(item.id), item.id);
    ids.add(item.id);
  }
  for (const id of ['a2_vastiri_outskirts_zarka', 'a2_mawdun_quarry_exit', 'a2_mawdun_mine_risu', 'a2_traitors_passage_exit', 'a2_lost_city_golden_tomb']) {
    const item = act2.flatMap(z => z.checklist ?? []).find(i => i.id === id);
    assert.ok(item, id);
    assert.equal(item.autoCompleteMode, 'manual');
    assert.equal(item.required, false);
    assert.deepEqual(item.autoCompleteKeywords, []);
  }
});
