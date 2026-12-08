import test from 'node:test';
import assert from 'node:assert/strict';
import { getCampaignBonuses } from './helpers/bonusTestUtils';
import { createTestAppInstance, getZoneById } from './helpers/zoneTestUtils';
import { installElectronMock, resetElectronMockState, invokeIpcHandlerWithEvent, mockIpcEvent } from './helpers/electron-mock';
import { getCampaignBonusChoiceOptions, getCampaignBonusTotals, isCampaignBonusChoice, getLoggedCampaignBonusChoice } from '../src/shared/campaign-bonus-choice';
import type { CampaignBonusProgress, AppSnapshot } from '../src/shared/types';
import { parsePermanentReward } from '../src/main/services/log-parser';
installElectronMock();
const { normalizeAppConfig } = require('../src/main/services/config-store') as typeof import('../src/main/services/config-store');
const FIRE = 'act4_halls_dead_fire_choice';
const COLD = 'act4_halls_dead_cold_choice';
const LIGHTNING = 'act4_halls_dead_lightning_choice';
const RETIRED_QIMAH_ID = 'int2_kima_pillar_choice';
const VOWS = 'act2_valley_titans_ancient_vows_choice';
const bonuses = getCampaignBonuses();
const done = (selectedChoice?: string): CampaignBonusProgress => ({ state: 'done', timestamp: '2026-11-28T00:00:00Z', detectedBy: 'manual', ...(selectedChoice ? { selectedChoice } : {}) });

test('every existing choice group has unique localized options with scoped validation', () => {
  const groups = bonuses.filter(b => b.category === 'choice' || [FIRE, COLD, LIGHTNING].includes(b.id));
  assert.equal(groups.length, 7);
  for (const b of groups) {
    const options = getCampaignBonusChoiceOptions(b.id);
    assert.ok(options.length >= 2, b.id);
    assert.equal(new Set(options.map(o => o.value)).size, options.length);
    assert.ok(options.every(o => o.ru && o.en && isCampaignBonusChoice(b.id, o.value)));
  }
  assert.equal(isCampaignBonusChoice(FIRE, 'cold_resistance'), false);
  assert.equal(isCampaignBonusChoice(FIRE, 'resistances'), false);
  assert.equal(isCampaignBonusChoice('toString', 'strength'), false);
  assert.equal(isCampaignBonusChoice('act1_clearfell_beira_cold_res', 'strength'), false);
});

test('old completed tattoos remain completed but add no speculative stats', () => {
  const p = { [FIRE]: done(), [COLD]: done(), [LIGHTNING]: done() };
  const t = getCampaignBonusTotals(bonuses, p);
  assert.equal(t.done, 3);
  assert.equal(t.choiceUnknown, 3);
  assert.equal(t.choiceDone, 0);
  assert.deepEqual([t.fireResistance, t.coldResistance, t.lightningResistance, t.strength, t.intelligence, t.dexterity], [0,0,0,0,0,0]);
});

test('mixed choices are independent and replace rather than stack when corrected', () => {
  const p = { [FIRE]: done('strength'), [COLD]: done('cold_resistance'), [LIGHTNING]: done('dexterity') };
  const t = getCampaignBonusTotals(bonuses, p);
  assert.deepEqual([t.fireResistance, t.coldResistance, t.lightningResistance, t.strength, t.intelligence, t.dexterity], [0,5,0,5,0,5]);
  const corrected = getCampaignBonusTotals(bonuses, {...p, [FIRE]: done('fire_resistance')});
  assert.equal(corrected.fireResistance, 5);
  assert.equal(corrected.strength, 0);
  assert.equal(corrected.choiceDone, 3);
});

test('retired Qimah never contributes; remaining resistance choices and provisional targets stay accurate', () => {
  const p = Object.fromEntries(bonuses.map(b => [b.id, done()]));
  const base = getCampaignBonusTotals(bonuses, p);
  assert.deepEqual([base.fireResistance,base.coldResistance,base.lightningResistance], [10,10,10]);
  assert.equal(base.weaponSetPassivePoints, 24);
  assert.equal(base.spirit, 100);
  const max = getCampaignBonusTotals(bonuses, {...p, [FIRE]:done('fire_resistance'), [COLD]:done('cold_resistance'), [LIGHTNING]:done('lightning_resistance'), [RETIRED_QIMAH_ID]:done('resistances')});
  assert.deepEqual([max.fireResistance,max.coldResistance,max.lightningResistance], [15,15,15]);
  const attrs = getCampaignBonusTotals(bonuses, {...p,[RETIRED_QIMAH_ID]:done('attributes')});
  assert.deepEqual([attrs.strength,attrs.intelligence,attrs.dexterity], [0,0,0]);
  assert.equal(attrs.fireResistance,10);
});

test('config migration preserves marks and valid choices and strips choices belonging to other rewards', () => {
  const config = normalizeAppConfig({ campaignProfile: 'release-1.0', campaignBonusProgress: { [FIRE]: done('strength'), [COLD]: done('fire_resistance'), [LIGHTNING]: done(), [VOWS]:done('charm_duration'), [RETIRED_QIMAH_ID]:done('movement') }} as never);
  const p = config.campaignBonusProgress;
  assert.equal(p[FIRE].selectedChoice,'strength');
  assert.equal(p[COLD].selectedChoice,undefined);
  assert.equal(p[COLD].state,'done');
  assert.equal(p[LIGHTNING].selectedChoice,undefined);
  assert.equal(p[VOWS].selectedChoice,'charm_duration');
  assert.equal(p[RETIRED_QIMAH_ID], undefined);
});

test('only the exact matching resistance event determines a choice, in RU and EN', () => {
  for (const line of ['2026/11/28 00:00:00 [INFO Client 1] : Tester has received +5% to [Resistances|Fire Resistance].', '2026/11/28 00:00:00 [INFO Client 1] : Игрок Tester получил +5% к сопротивлению [Resistances|огню].']) {
    const reward = parsePermanentReward(line);
    assert.equal(getLoggedCampaignBonusChoice(FIRE, reward), 'fire_resistance', JSON.stringify(reward));
    assert.equal(getLoggedCampaignBonusChoice(COLD, reward), undefined);
  }
  assert.equal(getLoggedCampaignBonusChoice(FIRE, {rewardKey:'resistance5',amount:10,element:'огню'}),undefined);
  assert.equal(getLoggedCampaignBonusChoice(RETIRED_QIMAH_ID,{rewardKey:'resistance5',amount:5,element:'всем стихиям'}),undefined);
  assert.equal(getLoggedCampaignBonusChoice(RETIRED_QIMAH_ID,{rewardKey:'resistance5',amount:5,element:'огню'}),undefined);
});

test('new live resistance log records the tattoo choice and bootstrap cannot mark it', () => {
  const app = createTestAppInstance();
  const guide = getZoneById('a4_halls_of_the_dead');
  assert.ok(guide);
  app.setCurrentZone(guide.zone_en, 'log', guide, guide.act);
  const line = '2026/11/28 00:00:00 [INFO Client 1] : Tester has received +5% to [Resistances|Fire Resistance].';
  app.applyCampaignBonusMatchesFromLogLine(line,'bootstrap');
  assert.equal(app.getSnapshot().config.campaignBonusProgress[FIRE],undefined);
  app.applyCampaignBonusMatchesFromLogLine(line,'append');
  const p = app.getSnapshot().config.campaignBonusProgress;
  assert.equal(p[FIRE]?.selectedChoice,'fire_resistance');
  assert.equal(p[COLD],undefined);
  assert.equal(p[LIGHTNING],undefined);
});

test('IPC validates completion and option, permits corrections and clearing, and reset removes choices', async () => {
  resetElectronMockState();
  const app = createTestAppInstance();
  const { BrowserWindow } = require('electron');
  const host = app as any;
  host.settingsWindow = new BrowserWindow();
  app.registerIpc();
  const event = mockIpcEvent(host.settingsWindow, 'settings');
  const invokeIpcHandler = <T = unknown>(channel: string, ...args: unknown[]) => invokeIpcHandlerWithEvent<T>(channel, event, ...args);
  const select = (id: string, choice: string) => invokeIpcHandler<AppSnapshot>('app:set-campaign-bonus-choice',id,choice);
  await assert.rejects(select(FIRE,'strength'), /completed/);
  await invokeIpcHandler('app:set-campaign-bonus-done',FIRE,true);
  await assert.rejects(select(FIRE,'cold_resistance'), /Invalid/);
  assert.equal((await select(FIRE,'strength')).config.campaignBonusProgress[FIRE].selectedChoice,'strength');
  assert.equal((await select(FIRE,'fire_resistance')).config.campaignBonusProgress[FIRE].selectedChoice,'fire_resistance');
  assert.equal((await select(FIRE,'')).config.campaignBonusProgress[FIRE].selectedChoice,undefined);
  await select(FIRE,'strength');
  await invokeIpcHandler('app:set-campaign-bonus-done',FIRE,false);
  assert.equal(app.getSnapshot().config.campaignBonusProgress[FIRE],undefined);
  await invokeIpcHandler('app:set-campaign-bonus-done',VOWS,true);
  await select(VOWS,'charm_charges');
  await invokeIpcHandler('app:reset-campaign-bonuses');
  assert.deepEqual(app.getSnapshot().config.campaignBonusProgress,{});
});

test('an unrelated zone in the same act cannot automatically infer a tattoo', () => {
  const app = createTestAppInstance();
  const guide = getZoneById('a4_kingsmarch');
  assert.ok(guide);
  app.setCurrentZone(guide.zone_en, 'log', guide, guide.act);
  app.applyCampaignBonusMatchesFromLogLine('2026/11/28 00:01:00 [INFO Client 1] : Tester has received +5% to [Resistances|Fire Resistance].','append');
  assert.equal(app.getSnapshot().config.campaignBonusProgress[FIRE],undefined);
});
