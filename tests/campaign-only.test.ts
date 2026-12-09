import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { getCampaignBonuses } from './helpers/bonusTestUtils';
import { getGuideZones } from './helpers/zoneTestUtils';
import { getGuideView, getCampaignBonusView } from '../src/i18n/data';
import { getCampaignBonusChoiceOptions, isCampaignBonusChoice, getCampaignBonusTotals } from '../src/shared/campaign-bonus-choice';

const zones = new Map(getGuideZones().map((zone) => [zone.id, zone]));

test('campaign routing keeps seasonal loot separate from permanent rewards', () => {
  assert.equal(existsSync('src/data/campaign-bonus-rewards.json'), false);
  assert.equal(existsSync('src/data/league-mechanic-rewards.json'), true);
});

test('Boat Charter and trial retry hints have full RU/EN translations', () => {
  for (const [zoneId, ruTerm, enTerm] of [
    ['a4_kingsmarch', 'Чартер корабля', 'Boat Charter'],
    ['a3_temple_of_chaos', 'Распорядителя испытаний', 'Trialmaster']
  ] as const) {
    const zone = zones.get(zoneId)!;
    const ru = getGuideView(zone, 'ru')!;
    const en = getGuideView(zone, 'en')!;
    const ruNewLines = [...ru.checklist.map((item) => item.text), ...ru.important];
    const enNewLines = [...en.checklist.map((item) => item.text), ...en.important];
    assert.ok(ruNewLines.some((line) => line.includes(ruTerm)), `${zoneId} missing RU translation`);
    assert.ok(enNewLines.some((line) => line.includes(enTerm)), `${zoneId} missing EN translation`);
    const enMatched = enNewLines.filter((line) => line.includes(enTerm));
    assert.ok(enMatched.every((line) => !/[а-яё]/i.test(line)), `${zoneId} new EN line contains Russian text`);
  }
});

test('zone spellings preserve legacy log aliases and correct canonical names', () => {
  const kopec = zones.get('a3_temple_kopec')!;
  const bay = zones.get('a4_kids_bay')!;
  assert.equal(kopec.zone_en, 'Temple of Kopec');
  assert.ok(kopec.aliases?.includes('Temple of Kopek'));
  assert.equal(bay.zone_en, 'Kedge Bay');
  assert.ok(bay.aliases?.includes("Kid's Bay"));
});

test('retired Qimah has no choice options and cannot be selected', () => {
  const id = 'int2_kima_pillar_choice';
  assert.deepEqual(getCampaignBonusChoiceOptions(id), []);
  for (const option of ['attributes', 'cooldown', 'presence', 'defences', 'movement', 'resistances', 'experience']) {
    assert.equal(isCampaignBonusChoice(id, option), false);
  }
  assert.ok(!getCampaignBonuses().some(b => b.id === id));
});

test('stale Qimah completion cannot contribute to progress or resistance totals', () => {
  const totals = getCampaignBonusTotals(getCampaignBonuses(), { int2_kima_pillar_choice: {
    state: 'done', timestamp: '2026-12-08T00:00:00Z', detectedBy: 'manual', selectedChoice: 'resistances'
  }});
  assert.equal(totals.total, 31);
  assert.equal(totals.done, 0);
  assert.deepEqual([totals.fireResistance, totals.coldResistance, totals.lightningResistance], [0, 0, 0]);
});

// Release content must agree in the existing compact and detailed cards.
test('1.0 guide reflects confirmed quest changes without removing the initial spike return', () => {
  for (const lang of ['ru', 'en'] as const) {
    const red = getGuideView(zones.get('a1_red_vale')!, lang)!;
    const grim = getGuideView(zones.get('a1_grim_tangle')!, lang)!;
    const town = getGuideView(zones.get('a1_clearfell_encampment')!, lang)!;
    assert.match(red.important.join(' '), lang === 'ru' ? /шипы у Ренли в лагере/ : /spikes.*Renly.*camp/i);
    assert.match(grim.checklist[0].text, lang === 'ru' ? /призвать Уну в Мрачных зарослях/ : /summon Una in the Grim Tangle/i);
    assert.match(town.important.join(' '), lang === 'ru' ? /после исцеления Скрытого/ : /after healing the Hooded One/i);
    assert.match(town.craftingTips.join(' '), lang === 'ru' ? /камни умений и поддержки/ : /skill and support gems/i);
  }
});

test('1.0 ordinary trial reward and Ward change do not add a permanent bonus', () => {
  for (const lang of ['ru', 'en'] as const) {
    const trial = getGuideView(zones.get('a2_trial_of_the_sekhemas')!, lang)!;
    assert.match(trial.rewards.join(' '), lang === 'ru' ? /Громокостом, Сотрясателем земли.*неогранённый камень духа/ : /Rattlecage.*Uncut Spirit Gem/i);
    assert.match(trial.important.join(' '), lang === 'ru' ? /урон по рунической защите.*потере Чести/ : /Ward.*Honour loss/i);
  }
  assert.ok(!getCampaignBonuses().some(b => b.zoneId === 'a2_trial_of_the_sekhemas'));
});

test('all six provisional rewards have bilingual neutral labels and no retired source binding', () => {
  const provisional = getCampaignBonuses().filter(b => b.releaseActs56Preview);
  assert.equal(provisional.length, 6);
  const weaponSources = new Set<string>();
  for (const bonus of provisional) {
    assert.equal(bonus.zoneId, undefined);
    assert.deepEqual(bonus.eventRules, []);
    for (const lang of ['ru', 'en'] as const) {
      const view = getCampaignBonusView(bonus, lang)!;
      assert.equal(view.displayZoneName, lang === 'ru' ? 'Акты 5–6' : 'Acts 5–6');
      const copy = [view.displayTitle, view.displaySource, ...view.displayDetails].join(' ');
      assert.doesNotMatch(copy, /Кимах|Освин|Рису|Литар|Йети|Интерлюд|Qimah|Oswin|Risu|Lythara|Yeti|Interlude/i);
      assert.match(copy, lang === 'ru' ? /вручную/ : /manually/);
      if (lang === 'en') assert.doesNotMatch(copy, /[А-Яа-яЁё]/);
    }
    if (bonus.reward.type === 'weapon_set_passive_points') weaponSources.add(bonus.source);
  }
  assert.equal(weaponSources.size, 4);
});
