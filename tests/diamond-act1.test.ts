import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView } from '../src/i18n/data';
import { buildChecklistDefinition } from '../src/shared/checklist';
import type { GuideEntry, CampaignBonusDefinition, LevelReminder } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

const guide = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[] } }>('src/data/guide.json');
const act1 = guide.zones.filter(zone => zone.act === 1);
const byId = (id: string) => act1.find(zone => zone.id === id)!;
const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => b.act === 1);
const noCyrillic = (text: string, context: string) => assert.doesNotMatch(text, /[А-Яа-яЁё]/, context);

test('Diamond Act 1 uses translated runtime copy in both overlay and details', () => {
  assert.equal(act1.length, 16);
  for (const zone of act1) {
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
  for (const reminder of guide.global_reminders.vendor_checkpoints.filter(r => r.level === 10 || r.level === 11)) {
    const view = getLevelReminderView(reminder, 'en')!;
    for (const text of [view.displayTitle, ...view.displayItems]) noCyrillic(text, reminder.id);
  }
});

test('Asinia is a separate checklist objective before the optional treasure', () => {
  const zone = byId('a1_tomb_of_the_consort');
  const tasks = buildChecklistDefinition(zone);
  assert.equal(tasks[0]?.id, 'tomb_asinia_key');
  assert.equal(tasks[0]?.autoCompleteMode, 'manual');
  assert.match(tasks[0]?.text ?? '', /Асинию.*ключ/);
  assert.ok(tasks.some(item => item.id === 'tomb_rare'));
  assert.ok(tasks.some(item => item.id === 'tomb_support' && item.required));
  assert.match(zone.important[0] ?? '', /Асиния/);
  assert.ok(zone.boss_tips?.some(t => /костяной клеткой/.test(t)));
});

test('Act 1 respects the compact route and tip limits without hiding the Red Vale boss', () => {
  for (const zone of act1) {
    assert.ok(zone.important.length <= 2, zone.id);
    assert.ok(zone.skip.length <= 3, zone.id);
    const details = zone.details;
    assert.ok(details && !Array.isArray(details), zone.id);
    assert.ok(Array.isArray(details.overlay_speedrun) && details.overlay_speedrun.length <= 3, zone.id);
    assert.deepEqual(details.route, zone.checklist?.map(item => item.text), zone.id);
  }
  assert.deepEqual(byId('a1_red_vale').checklist?.slice(0, 2).map(item => item.id), ['red_obelisks', 'red_rust_king']);
});

test('Act 1 permanent bonus values and utility unlock are retained', () => {
  assert.equal(bonuses.length, 6);
  const value = (id: string) => bonuses.find(b => b.id === id)?.reward.value;
  assert.equal(value('act1_clearfell_beira_cold_res'), 10);
  assert.equal(value('act1_hunting_grounds_crowbell_weapon_points'), 2);
  assert.equal(value('act1_freythorn_king_mists_spirit'), 30);
  assert.equal(value('act1_ogham_farmlands_unas_lute_weapon_points'), 2);
  assert.equal(value('act1_ogham_village_salvage_bench'), 1);
  assert.equal(value('act1_ogham_manor_candlemass_life'), 20);
});
