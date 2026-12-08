import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/data/league-mechanic-rewards.json';
import guideData from '../src/data/guide.json';
import { getLeagueReward } from '../src/shared/league-rewards';

const gameplay = { sceneKind: 'gameplay', rawZoneName: 'Clearfell' } as const;
const clearfell = { id: 'a1_clearfell' };

test('all 76 historical rewards have unique archive zone IDs and both languages', () => {
  const zones = new Set(guideData.zones.map((zone) => zone.id));
  const rewards = data.campaigns[0].rewards;
  assert.equal(rewards.length, 76);
  assert.equal(new Set(rewards.map((reward) => reward.zoneId)).size, 76);
  assert.equal(rewards.filter(reward => zones.has(reward.zoneId)).length, 57);
  assert.equal(rewards.filter(reward => !zones.has(reward.zoneId)).length, 19);
  for (const reward of rewards) {
    assert.ok(reward.ru && reward.en && !/[а-яё]/i.test(reward.en));
    assert.ok(getLeagueReward('legacy-0.5', true, { id: reward.zoneId }, { ...gameplay, rawZoneName: reward.rawZoneNames?.[0] ?? 'zone' }, 'ru'));
    assert.equal(getLeagueReward('release-1.0', true, { id: reward.zoneId }, { ...gameplay, rawZoneName: reward.rawZoneNames?.[0] ?? 'zone' }, 'en')?.text, reward.en);
  }
});

test('league rewards respect profile, toggle, scene and zone identity', () => {
  assert.equal(getLeagueReward('legacy-0.5', true, clearfell, gameplay, 'en')?.text, 'Orb of Transmutation');
  assert.equal(getLeagueReward('legacy-0.5', true, clearfell, gameplay, 'ru')?.text, 'Сфера превращения');
  assert.equal(getLeagueReward('legacy-0.5', false, clearfell, gameplay, 'en'), null);
  assert.equal(getLeagueReward('release-1.0', true, clearfell, gameplay, 'en')?.text, 'Orb of Transmutation');
  assert.equal(getLeagueReward('release-1.0', false, clearfell, gameplay, 'en'), null);
  assert.equal(getLeagueReward('release-1.0', true, clearfell, { ...gameplay, sceneKind: 'town' }, 'en'), null);
  assert.equal(getLeagueReward('legacy-0.5', true, clearfell, { ...gameplay, sceneKind: 'town' }, 'en'), null);
  assert.equal(getLeagueReward('legacy-0.5', true, clearfell, { ...gameplay, sceneKind: 'inactive' }, 'en'), null);
  assert.equal(getLeagueReward('legacy-0.5', true, null, gameplay, 'en'), null);
  assert.equal(getLeagueReward('legacy-0.5', true, { id: 'a0_riverbank_miller' }, gameplay, 'en'), null);
});

test('shared Utzaal/Aggorat route card never implies an Aggorat reward', () => {
  const guide = { id: 'a3_vaal_heart' };
  assert.ok(getLeagueReward('legacy-0.5', true, guide, { ...gameplay, rawZoneName: 'Утцааль' }, 'ru'));
  assert.equal(getLeagueReward('legacy-0.5', true, guide, { ...gameplay, rawZoneName: 'Aggorat' }, 'en'), null);
  assert.equal(getLeagueReward('legacy-0.5', true, guide, { ...gameplay, rawZoneName: null }, 'en'), null);
  assert.ok(getLeagueReward('release-1.0', true, guide, { ...gameplay, rawZoneName: 'Utzaal' }, 'en'));
  assert.equal(getLeagueReward('release-1.0', true, guide, { ...gameplay, rawZoneName: 'Aggorat' }, 'en'), null);
});
