import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView } from '../src/i18n/data';
import type { GuideEntry, CampaignBonusDefinition, LevelReminder } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const guide = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const act3 = guide.zones.filter(zone => zone.act === 3);
const byId = (id: string) => act3.find(zone => zone.id === id)!;
const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => b.act === 3);
const noCyrillic = (text: string, context: string) => assert.doesNotMatch(text, /[А-Яа-яЁё]/, context);

test('Diamond Act 3 uses translated runtime copy in both overlay and details', () => {
  assert.equal(act3.length, 17);
  for (const zone of act3) {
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
  for (const reminder of guide.global_reminders.vendor_checkpoints.filter(r => [30, 33, 38, 40].includes(r.level))) {
    const view = getLevelReminderView(reminder, 'en')!;
    for (const text of [view.displayTitle, ...view.displayItems]) noCyrillic(text, reminder.id);
  }
});

test('Diamond Act 3 keeps overlay and detailed guide aligned', () => {
  for (const zone of act3) {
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

test('Act 3 permanent rewards retain values and explain the irreversible choice', () => {
  assert.equal(bonuses.length, 5);
  const value = (id: string) => bonuses.find(b => b.id === id)?.reward.value;
  assert.equal(value('act3_jungle_ruins_mighty_silverfist_weapon_points'), 2);
  assert.equal(value('act3_azak_bog_ignagduk_spirit'), 30);
  assert.equal(value('act3_machinarium_blackjaw_fire_res'), 10);
  assert.equal(value('act3_vaal_heart_weapon_points'), 2);
  assert.equal(value('act3_venom_crypts_choice'), 1);
  const crypt = byId('a3_venom_crypts');
  assert.match(crypt.important.join(' '), /необратим/);
  assert.match(crypt.rewards.join(' '), /25%.*оглушения.*30%.*стихийных.*25%.*маны/);
  assert.match(byId('a3_vaal_heart').checklist!.map(t=>t.text).join(' '), /Утцаале или Аггорате/);
});

test('Act 3 six beacons are explicit and new objectives use manual completion', () => {
  const beacons = act3.flatMap(z => z.checklist ?? []).map(t=>t.text).join(' ');
  for (let n=1; n<=6; n++) assert.ok(beacons.includes(`${n}/6`));
  assert.match(byId('a3_ziggurat_encampment').important.join(' '), /не условие финала/);
  assert.match(byId('a3_jiquani_sanctum').checklist!.map(t=>t.text).join(' '), /два средних ядра/);
  for (const id of ['a3_sandswept_marsh_town','a3_temple_of_chaos_altar','a3_jiquani_machinarium_sanctum','a3_jiquani_sanctum_beacon']) {
    const item = act3.flatMap(z => z.checklist ?? []).find(i=>i.id===id);
    assert.ok(item, id);
    assert.equal(item.autoCompleteMode, 'manual');
    assert.equal(item.required, false);
    assert.deepEqual(item.autoCompleteKeywords, []);
  }
});
