import test from 'node:test';
import assert from 'node:assert/strict';
import { getCampaignBonusView, getLevelReminderView, getPowerSpikeView, getGuideView, translateDataText } from '../src/i18n/data';
import { translate } from '../src/i18n/translations';
import { getCampaignBonusChoiceOptions, getCampaignBonusTotals } from '../src/shared/campaign-bonus-choice';
import { isCampaignBonusAutoTrackable } from '../src/shared/campaign-profile';
import { getLeagueReward, type LeagueReward } from '../src/shared/league-rewards';
import type { CampaignBonusDefinition, CampaignBonusProgress, GuideEntry, LevelReminder, PowerSpike } from '../src/shared/types';
import { readJson } from './helpers/loadJson';

type AuditRow = [string, string, string, string, string];
const matrix = readJson<Record<string, AuditRow>>('tests/fixtures/global-game-data-audit.json');
const { bonuses } = readJson<{ bonuses: CampaignBonusDefinition[] }>('src/data/campaign-bonuses.json');
const { zones, global_reminders: { vendor_checkpoints: reminders, campaign_notes: notes } } = readJson<{ zones: GuideEntry[]; global_reminders: { vendor_checkpoints: LevelReminder[]; campaign_notes: Pick<LevelReminder, 'id' | 'title' | 'items'>[] } }>('src/data/guide.json');
const spikes = readJson<PowerSpike[]>('src/data/power-spikes.json');
const { campaigns: [archive] } = readJson<{ campaigns: { profile: string; rewards: LeagueReward[] }[] }>('src/data/league-mechanic-rewards.json');

// Snapshot of reviewed display output, not proof of game mechanics in 1.0.
for (const ui of ['ru', 'en'] as const) for (const names of ['auto', 'ru', 'en'] as const) {
  test(`Global game data matrix: UI ${ui}, names ${names}`, () => {
    const target = names === 'auto' ? ui : names;
    const column = ui === 'ru' ? (target === 'ru' ? 1 : 2) : (target === 'en' ? 3 : 4);
    const seen = new Set<string>();
    const check = (key: string, source: string, actual: string | undefined) => {
      assert.ok(matrix[key], `Unaudited field: ${key}`);
      assert.equal(matrix[key][0], source, key);
      assert.equal(actual, matrix[key][column], key);
      assert.ok(!seen.has(key), `Duplicate field: ${key}`);
      seen.add(key);
    };
    for (const bonus of bonuses) {
      const v = getCampaignBonusView(bonus, ui, names)!;
      for (const [k,s,a] of [['zone_ru',bonus.zone_ru,v.displayZoneName],['title',bonus.title,v.displayTitle],['source',bonus.source,v.displaySource]]) check(`${bonus.id}.${k}`,s,a);
      bonus.details.forEach((s,i) => check(`${bonus.id}.details.${i}`,s,v.displayDetails[i]));
      for (const choice of getCampaignBonusChoiceOptions(bonus)) check(`${bonus.id}.choice.${choice.value}`, choice.ru, choice[ui]);
    }
    for (const reminder of reminders) {
      const v = getLevelReminderView(reminder, ui, names)!;
      check(`${reminder.id}.title`, reminder.title, v.displayTitle);
      reminder.items.forEach((s,i) => check(`${reminder.id}.items.${i}`,s,v.displayItems[i]));
    }
    for (const spike of spikes) {
      const v = getPowerSpikeView(spike, ui, names)!;
      check(`${spike.id}.title`, spike.title, v.displayTitle);
      spike.items.forEach((s,i) => check(`${spike.id}.items.${i}`,s,v.displayItems[i]));
    }
    // Campaign notes exist in guide data but are not exposed in the current UI.
    for (const note of notes) {
      check(`${note.id}.title`,note.title,translateDataText(note.title,ui,names));
      note.items.forEach((s,i) => check(`${note.id}.items.${i}`,s,translateDataText(s,ui,names)));
    }
    for (const reward of archive.rewards) {
      const actual = getLeagueReward('release-1.0', true, {id: reward.zoneId}, {sceneKind:'gameplay',rawZoneName:reward.rawZoneNames?.[0] ?? 'zone'}, ui);
      check(`league.${reward.zoneId}`,reward.ru,actual?.text);
      assert.equal(actual?.isFallback,true);
    }
    assert.equal(seen.size,341);
    assert.deepEqual([...seen].sort(),Object.keys(matrix).sort());
  });
}

test('Global data inventory and late-act bonus rules', () => {
  assert.equal(bonuses.length,31);
  assert.equal(bonuses.filter(b => typeof b.act === 'number' && b.act >= 1 && b.act <= 4).length,25);
  assert.equal(bonuses.filter(b => b.releaseActs56Preview).length,0);
  const late = bonuses.filter(b => b.act === 5 || b.act === 6);
  assert.equal(late.length,6);
  assert.equal(late.filter(b => b.act === 5).length,4);
  assert.equal(late.filter(b => b.act === 6).length,2);
  for (const b of late) {
    const automatic = b.reward.type === 'weapon_set_passive_points';
    assert.equal(b.eventRules.length,automatic ? 2 : 0,b.id);
    assert.equal(isCampaignBonusAutoTrackable(b,'release-1.0'),automatic,b.id);
  }
  assert.equal(reminders.length,23);
  assert.equal(spikes.length,4);
  assert.equal(notes.length,1);
  const choices = bonuses.map(b => getCampaignBonusChoiceOptions(b)).filter(c => c.length);
  assert.equal(choices.length,7);
  assert.equal(choices.flat().length,15);
  for (const c of choices) assert.equal(new Set(c.map(q => q.value)).size,c.length);
});

test('Global choice text and mixed NPC names preserve quest item language', () => {
  assert.equal(translateDataText('Последнее письмо → Шамбрин','ru','en'),'Прощальное письмо → Shambrin');
  assert.equal(translateDataText('Склянка с ядом → Серви','en','ru'),'Corpse-snake Venom → Серви');
  const ancient = getCampaignBonusChoiceOptions('act2_valley_titans_ancient_vows_choice');
  assert.equal(ancient.find(c => c.value === 'charm_charges')?.en,'30% increased Charm Charges gained');
  const venom = getCampaignBonusChoiceOptions('act3_venom_crypts_choice');
  assert.equal(venom.find(c => c.value === 'ailment')?.ru,'30% повышение порога наложения стихийных состояний');
  assert.match(translateDataText(reminders.find(r => r.id === 'vendor_22')!.items[2],'en','en'),/^Implicit belt modifiers/);
});

test('Global archive is labelled unverified and is never a confirmed release reward', () => {
  assert.equal(archive.profile,'legacy-0.5');
  assert.equal(archive.rewards.length,76);
  const guide = {id:'a4_singing_caverns'};
  const zone = {sceneKind:'gameplay',rawZoneName:'Singing Caverns'} as const;
  assert.equal(getLeagueReward('release-1.0',true,guide,zone,'ru')?.text,'Случайный оберег');
  assert.equal(getLeagueReward('release-1.0',true,guide,zone,'en')?.isFallback,true);
  assert.equal(getLeagueReward('release-1.0',false,guide,zone,'ru'),null);
  assert.match(translate('ru','overlay.leagueRewardsArchive'),/1\.0 не подтверждена/);
  assert.match(translate('en','overlay.leagueRewardsArchive'),/not verified for 1\.0/);
});

test('Blind Beast is optional and unsupported potion is absent from route and bonus registry', () => {
  const zone = zones.find(z => z.id === 'a4_isle_of_kin')!;
  const runeTask = (zone.checklist ?? []).find(item => item.id === 'a4_isle_of_kin_task_4');
  assert.ok(runeTask);
  assert.equal(runeTask.required, false);
  assert.notEqual(runeTask.displayInOverlay, false);
  assert.ok(!(zone.checklist ?? []).some(item => item.id === 'a4_isle_of_kin_blind_beast_quest_reward'));
  for (const ui of ['ru','en'] as const) for (const names of ['auto','ru','en'] as const) {
    const view = getGuideView(zone,ui,names)!;
    assert.doesNotMatch(JSON.stringify(view), /сульфит|sulphite/i);
    assert.match(view.skip.join(' '), ui === 'ru' ? /можно пропустить/ : /Skip/);
    assert.match(view.rewards.join(' '), ui === 'ru' ? /пустая руна/i : /Blank Greater Rune/);
  }
  assert.doesNotMatch(JSON.stringify(bonuses), /сульфит|sulphite/i);
  assert.ok(!bonuses.some(b => /sulphite|blind_beast/i.test(b.id)));
  const progress: Record<string,CampaignBonusProgress> = Object.fromEntries(bonuses.map(b => [b.id,{state:'done',timestamp:'2026-12-09',detectedBy:'manual'}]));
  const totals = getCampaignBonusTotals(bonuses,progress);
  assert.equal(totals.choiceUnknown,7);
  assert.equal(totals.weaponSetPassivePoints,24);
  assert.equal(totals.spirit,100);
});

test('Global flask base recovery and duration snapshots', () => {
  const expected = [
    ['flasks_4','90 здоровья / 5 с, 70 маны / 3 с'],
    ['flasks_10','150 здоровья / 4 с, 90 маны / 2,5 с'],
    ['vendor_16','260 здоровья / 5 с, 110 маны / 2,5 с'],
    ['flasks_23','340 здоровья / 4 с, 165 маны / 3,5 с'],
    ['flasks_30','450 здоровья / 4 с, 165 маны / 2,5 с'],
    ['flasks_40','710 здоровья / 5 с, 185 маны / 2 с'],
    ['flasks_50','840 здоровья / 4 с, 285 маны / 3,5 с'],
    ['flasks_60','920 здоровья / 3 с, 310 маны / 3 с'],
  ];
  for (const [id, text] of expected) assert.ok(reminders.find(r => r.id === id)?.items.includes(`Без свойств: ${text}`),id);
});
