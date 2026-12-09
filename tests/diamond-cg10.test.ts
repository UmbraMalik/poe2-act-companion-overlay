import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuideView, getCampaignBonusView, getLevelReminderView, getPowerSpikeView, getGuideZoneName, translateDataText } from '../src/i18n/data';
import type { CampaignBonusDefinition, GuideEntry, LevelReminder, PowerSpike } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

type Note = { id: string; title: string; items: string[] };
const guide = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[]; campaign_notes: Note[] } }>('src/data/guide.json');
const zones = guide.zones.filter(z => typeof z.act === 'number' && z.act >= 1 && z.act <= 4);
const bonuses = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json').bonuses.filter(b => typeof b.act === 'number' && b.act >= 1 && b.act <= 4);
const spikes = readJson<PowerSpike[]>('src/data/power-spikes.json');
const byName = new Map(guide.zones.map(z => [z.zone_ru, z]));
const byId = new Map(guide.zones.map(z => [z.id, z]));
const sharedFields = ['rewards', 'skip', 'important', 'after', 'boss_tips', 'xp_notes', 'crafting_tips'] as const;

// Check both rendered views, not just the presence of a key in the dictionary.
// This verifies digits and percentage units, not the factual correctness of a reward.
const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?\s*%?/g) ?? []).map(n => n.trim().replace(',', '.'));
function pair(ru: string, en: string, label: string) {
  assert.ok(ru.trim() && en.trim(), `${label}: empty visible text`);
  assert.doesNotMatch(en, /[А-Яа-яЁё]/, `${label}: ${en}`);
  assert.deepEqual((ru.match(/[A-Za-z]{2,}/g) ?? []).filter(w => !['Ctrl', 'Alt'].includes(w)), [], `${label}: ${ru}`);
  assert.deepEqual(numbers(en), numbers(ru), `${label}: numerical disagreement: ${ru} / ${en}`);
}
function pairs(ru: string[], en: string[], label: string) {
  assert.equal(en.length, ru.length, label);
  ru.forEach((line, i) => pair(line, en[i], `${label}[${i}]`));
}

test('CG-10 all Act 1–4 rendered guide strings are bilingual and preserve numerical values', () => {
  assert.deepEqual([1, 2, 3, 4].map(a => zones.filter(z => z.act === a).length), [16, 19, 17, 18]);
  for (const zone of zones) {
    const ru = getGuideView(zone, 'ru')!, en = getGuideView(zone, 'en')!;
    for (const k of ['zoneName', 'nextZoneName', 'recommendedLevelLabel'] as const) pair(ru[k], en[k], `${zone.id}.${k}`);
    for (const k of ['rewards', 'skip', 'important', 'after', 'bossTips', 'xpNotes', 'craftingTips'] as const) pairs(ru[k], en[k], `${zone.id}.${k}`);
    assert.deepEqual(en.checklist.map(({text, ...task}) => task), ru.checklist.map(({text, ...task}) => task), zone.id);
    pairs(ru.checklist.map(t => t.text), en.checklist.map(t => t.text), `${zone.id}.checklist`);
    assert.ok(ru.details && !Array.isArray(ru.details) && en.details && !Array.isArray(en.details), zone.id);
    for (const [key, value] of Object.entries(ru.details)) {
      const translated = en.details[key];
      assert.ok(Array.isArray(value) && Array.isArray(translated), `${zone.id}.${key}`);
      pairs(value, translated, `${zone.id}.${key}`);
    }
  }
});

test('CG-10 compact guide and details remain aligned across all four acts', () => {
  for (const zone of zones) {
    assert.ok(zone.details && !Array.isArray(zone.details), zone.id);
    assert.deepEqual(zone.details.route, zone.checklist?.map(t => t.text), zone.id);
    for (const k of sharedFields) assert.deepEqual(zone.details[k], zone[k], `${zone.id}.${k}`);
    assert.ok(zone.important.length <= 2 && zone.skip.length <= 3, zone.id);
    assert.ok(zone.details.overlay_speedrun?.length && zone.details.overlay_speedrun.length <= 3, zone.id);
  }
  assert.equal(new Set(guide.zones.map(z => z.id)).size, guide.zones.length);
  assert.equal(new Set(guide.zones.flatMap(z => (z.checklist ?? []).map(t => t.id))).size, guide.zones.reduce((n,z) => n + (z.checklist?.length ?? 0), 0));
});

test('CG-10 English next-zone and bonus labels agree with canonical guide names', () => {
  for (const zone of zones) {
    if (zone.id === 'a4_heart_of_the_tribe') {
      assert.equal(zone.next_zone_ru, 'Акт 5 — маршрут уточняется');
      assert.equal(getGuideView(zone, 'en')!.nextZoneName, 'Act 5 — route pending verification');
      continue;
    }
    const target = byName.get(zone.next_zone_ru);
    assert.ok(target && target.id !== zone.id, zone.id);
    assert.equal(getGuideView(zone, 'en')!.nextZoneName, getGuideZoneName(target, 'en'), zone.id);
    assert.equal(translateDataText(zone.zone_ru, 'en'), getGuideZoneName(zone, 'en'), zone.id);
  }
  for (const bonus of bonuses) {
    const zone = byId.get(bonus.zoneId ?? '');
    assert.ok(zone, bonus.id);
    assert.equal(bonus.act, zone.act, bonus.id);
    assert.equal(bonus.zone_ru, zone.zone_ru, bonus.id);
    assert.equal(getCampaignBonusView(bonus, 'en')!.displayZoneName, getGuideZoneName(zone, 'en'), bonus.id);
  }
});

test('CG-10 verified English display names preserve locked matcher labels and legacy translations', () => {
  const expected: Record<string, string> = {
    "a0_riverbank_miller": "The Riverbank",
    "a1_grelwood": "The Grelwood",
    "a1_grim_tangle": "The Grim Tangle",
    "a1_manor_ramparts": "The Manor Ramparts",
    "a2_ardura_caravan": "The Ardura Caravan",
    "a2_halani_gates": "The Halani Gates",
    "a2_bone_pits": "The Bone Pits",
    "a2_lost_city": "The Lost City",
    "a2_titan_grotto": "The Titan Grotto",
    "a2_spires_deshar": "The Spires of Deshar",
    "a2_dreadnought": "Dreadnought",
    "a3_venom_crypts": "The Venom Crypts",
    "a3_chimera_wetlands": "Chimeral Wetlands",
    "a3_matlan_waterways": "The Matlan Waterways",
    "a3_azak_bog": "The Azak Bog",
    "a3_drowned_city": "The Drowned City",
    "a3_molten_vault": "The Molten Vault",
    "a3_apex_of_filth": "Apex of Filth",
    "a3_black_chambers": "The Black Chambers",
    "a4_journeys_end": "Journey's End",
    "a4_solitary_chambers": "Solitary Confinement",
    "a4_isle_of_screams": "Shrike Island",
    "a4_excavation": "The Excavation",
  };
  for (const [id, name] of Object.entries(expected)) {
    const zone = byId.get(id)!;
    assert.equal(getGuideZoneName(zone, 'en'), name, id);
    const correctedRussian: Record<string, string> = {
      a3_matlan_waterways: 'Водотоки Матлан',
      a3_apex_of_filth: 'Вершина мерзости',
      a3_black_chambers: 'Чёрные залы',
      a4_isle_of_screams: 'Остров сорокопутов'
    };
    const russianName = correctedRussian[id] ?? zone.zone_ru;
    assert.equal(getGuideZoneName(zone, 'ru'), russianName, id);
    assert.equal(translateDataText(zone.zone_en, 'ru'), russianName, id);
  }
  assert.equal(translateDataText('Journey’s End', 'ru'), 'Конец странствия');
  const future = { act: 6, zone_en: 'Future zone', zone_ru: 'Будущая зона' } as GuideEntry;
  assert.equal(getGuideZoneName(future, 'en'), future.zone_en);
  for (const zone of guide.zones.filter(z => z.act === 5)) {
    assert.equal(getGuideZoneName(zone, 'en'), zone.zone_en, zone.id);
  }
});

test('CG-10 permanent bonuses and global reminders preserve bilingual copy and numbers', () => {
  assert.equal(bonuses.length, 25);
  for (const b of bonuses) {
    const ru = getCampaignBonusView(b, 'ru')!, en = getCampaignBonusView(b, 'en')!;
    for (const k of ['displayTitle', 'displaySource', 'displayZoneName'] as const) pair(ru[k], en[k], `${b.id}.${k}`);
    pairs(ru.displayDetails, en.displayDetails, b.id);
    assert.deepEqual(ru.reward, en.reward, b.id);
  }
  for (const r of guide.global_reminders.vendor_checkpoints) {
    const ru = getLevelReminderView(r, 'ru')!, en = getLevelReminderView(r, 'en')!;
    pair(ru.displayTitle, en.displayTitle, r.id);
    pairs(ru.displayItems, en.displayItems, r.id);
  }
  for (const note of guide.global_reminders.campaign_notes.filter(n => n.id === 'poe2_052_runeseeker_markers')) {
    pair(note.title, translateDataText(note.title, 'en'), note.id);
    pairs(note.items, note.items.map(line => translateDataText(line, 'en')), note.id);
  }
  for (const s of spikes) {
    const ru = getPowerSpikeView(s, 'ru')!, en = getPowerSpikeView(s, 'en')!;
    pair(ru.displayTitle, en.displayTitle, s.id);
    pairs(ru.displayItems, en.displayItems, s.id);
  }
});

test('CG-10 route recommendations match handoffs and optional quest prerequisites', () => {
  assert.equal(byId.get('a1_ogham_manor')!.next_zone_ru, byId.get('a2_vastiri_outskirts')!.zone_ru);
  assert.equal(byId.get('a2_trial_of_the_sekhemas')!.next_zone_ru, byId.get('a2_ardura_caravan')!.zone_ru);
  const city = byId.get('a3_drowned_city')!, vault = byId.get('a3_molten_vault')!;
  assert.match(city.important.join(' '), /Осквернённой вершины/);
  assert.match(vault.after.join(' '), /Осквернённой вершине/);
  const end = byId.get('a4_journeys_end')!;
  assert.match(end.important.join(' '), /только после сбора четырёх частей/);
  assert.match(getGuideView(end, 'en')!.important.join(' '), /only after collecting all four map fragments/);
  // The current campaign's actual return to the hub and pending Act 5 handoff stay intact.
  assert.equal(byId.get('a4_singing_caverns')!.next_zone_ru, 'Кингсмарш');
  assert.equal(byId.get('a4_heart_of_the_tribe')!.next_zone_ru, 'Акт 5 — маршрут уточняется');
});
