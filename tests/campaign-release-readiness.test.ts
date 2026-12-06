import test from 'node:test';
import assert from 'node:assert/strict';
import { countRecordedCampaignActs, isCampaignAct, isCampaignStage, isGuideInCampaign, isCampaignBonusInProfile } from '../src/shared/campaign-profile';
import { buildReleaseActPositions } from '../src/renderer/act-route-direction';
import { formatCampaignActLabel } from '../src/i18n/campaign-labels';
import { getGuideView } from '../src/i18n/data';
import { getLeagueReward } from '../src/shared/league-rewards';
import { getCampaignBonusTotals, getCampaignBonusChoiceOptions } from '../src/shared/campaign-bonus-choice';
import { getRunPaceSnapshot } from '../src/renderer/run-pace';
import { buildRunHistoryDetailModel, getRunHistoryActRows } from '../src/renderer/run-history-detail';
import { DEFAULT_RUN_TIMER } from '../src/shared/defaults';
import { normalizeSavedRunHistoryEntry } from '../src/main/services/config-store';
import { loadGuideService, createTestAppInstance } from './helpers/zoneTestUtils';
import type { CampaignBonusDefinition, CampaignBonusProgress, GuideEntry, SavedRunHistoryEntry } from '../src/shared/types';

const release = 'release-1.0' as const;
const legacy = 'legacy-0.5' as const;

test('campaign slots distinguish old Interludes, real act 6 and T15; duplicates never inflate progress', () => {
  const splits = [1,2,3,4,5,6,6,7,8,0,1.5].map(act => ({ act }));
  assert.equal(countRecordedCampaignActs(splits, legacy), 5);
  assert.equal(countRecordedCampaignActs(splits, release), 6);
  assert.equal(isCampaignAct(6, release), true);
  assert.equal(isCampaignAct(6, legacy), false);
  assert.equal(isCampaignStage(7, release), true);
  assert.equal(isCampaignStage(7, legacy), false);
  assert.equal(isGuideInCampaign({act:6,campaignProfiles:[legacy,release]}, legacy), false);
  assert.equal(isCampaignBonusInProfile({act:'interlude',campaignProfiles:[release]}, release), false);
  assert.match(formatCampaignActLabel(6, 'en', release), /6/);
  assert.match(formatCampaignActLabel(7, 'en', release), /T15/i);
  assert.match(formatCampaignActLabel(5, 'en', legacy), /Interlude/i);
});

test('profile-specific Act 4 instructions do not leak old Interludes into 1.0, and switch back intact', () => {
  const service = loadGuideService() as unknown as import('../src/main/services/guide-service').GuideService;
  const id = 'a4_heart_of_the_tribe';
  assert.equal(service.findById(id)?.next_zone_ru, 'Опушка');
  service.setCampaignProfile(release);
  const guide = service.findById(id)!;
  assert.equal(guide.checklist?.length, 3);
  assert.equal(getGuideView(guide, 'en')?.nextZoneName, 'Act 5 — route pending verification');
  assert.doesNotMatch(JSON.stringify({checklist:guide.checklist,details:guide.details,important:guide.important,rewards:guide.rewards}), /интерлюд/i);
  assert.equal(service.findById('interlude_the_glade'), null);
  assert.equal(service.findByZoneName('P3_2'), null);
  service.setCampaignProfile(legacy);
  assert.equal(service.findById(id)?.next_zone_ru, 'Опушка');
  assert.ok(service.findById('interlude_the_glade'));
});

test('synthetic colliding area/name matches resolve by active profile, not insertion order', () => {
  const service = loadGuideService() as unknown as import('../src/main/services/guide-service').GuideService;
  const base = service.findById('interlude_the_glade')!;
  const future: GuideEntry = { ...base, id: 'fixture_release_act6', act: 6, campaignProfiles: [release] };
  // Test-only fixture. No invented area IDs or guide entries are shipped in production data.
  const internal = service as unknown as { entries: GuideEntry[]; rebuildCampaignIndexes: () => void };
  internal.entries = [base, future]; internal.rebuildCampaignIndexes();
  assert.equal(service.findByZoneName(base.zone_en)?.id, base.id);
  service.setCampaignProfile(release);
  assert.equal(service.findByZoneName(base.zone_en)?.id, future.id);
  const area = base.area_ids?.[0];
  assert.ok(area);
  assert.equal(service.resolveZoneMatch({extractedInternalAreaId:area,extractedZoneName:base.zone_en})?.guide?.id, future.id);
  service.setCampaignProfile(legacy);
  assert.equal(service.findByZoneName(base.zone_en)?.id, base.id);
});

test('future maps use only actual supplied zones, with neutral automatic positions and optional overrides', () => {
  assert.deepEqual(buildReleaseActPositions([]), {});
  const guides = Array.from({length:18}, (_,i) => ({id:`fixture-${i}`}));
  const positions = buildReleaseActPositions(guides);
  assert.equal(Object.keys(positions).length, 18);
  assert.equal(new Set(Object.values(positions).map(p => p.join(','))).size, 18);
  assert.ok(Object.values(positions).flat().every(p => p >= 0 && p <= 100));
  assert.deepEqual(buildReleaseActPositions([{id:'authored',routeMapPosition:[40,60]}]), {authored:[40,60]});
});

test('new reward choices and shared effects use their definition and never count unconfirmed alternatives', () => {
  const fixture: CampaignBonusDefinition = {
    id:'fixture-choice',act:6,campaignProfiles:[release],zone_ru:'fixture',title:'fixture',category:'choice',source:'fixture',details:[],eventRules:[],reward:{type:'choice',value:1},
    sharedRewards:[{type:'charm_slots',value:2}],choices:[{value:'strength',ru:'fixture',en:'fixture',reward:{type:'strength',value:7}},{value:'spirit',ru:'fixture',en:'fixture',reward:{type:'spirit',value:12}}]
  };
  const mark: CampaignBonusProgress = {state:'done',timestamp:'2026-12-06T00:00:00Z',detectedBy:'manual'};
  assert.equal(getCampaignBonusChoiceOptions(fixture).length,2);
  const noChoice=getCampaignBonusTotals([fixture],{[fixture.id]:mark});
  assert.equal(noChoice.charmSlots,2); assert.equal(noChoice.strength,0); assert.equal(noChoice.spirit,0);
  const choice=getCampaignBonusTotals([fixture],{[fixture.id]:{...mark,selectedChoice:'strength'}});
  assert.equal(choice.charmSlots,2); assert.equal(choice.strength,7);
});

const makeRun = (id:string, profile:typeof release|typeof legacy, mixed=false):SavedRunHistoryEntry => {
  const count = profile === release ? 7 : 6;
  const actSplits = Array.from({length:count},(_,i)=>({act:i+1,elapsedMs:(i+1)*1000,timestamp:(i+1)*1000}));
  return {id,campaignProfile:profile,label:id,savedAt:100,totalElapsedMs:count*1000,currentAct:count,status:'finished',actSplits,longestZones:[],zoneTimeHistory:[{zoneId:'same',zone_ru:'same',act:1,elapsedMs:1000,enteredAt:1,leftAt:1001}],runTimer:{...DEFAULT_RUN_TIMER,status:'finished',elapsedMs:count*1000,actSplits,finishedAt:count*1000,finishReason:'endgame_t15',...(mixed?{mixedCampaignProfiles:true as const}:{})}};
};
test('history and live pace isolate the profile and exclude mixed runs', () => {
  const old=makeRun('old',legacy); const fresh=makeRun('fresh',release); const mixed=makeRun('mixed',release,true);
  assert.equal(getRunHistoryActRows(old).slice(-1)[0]?.act,6); assert.equal(getRunHistoryActRows(fresh).slice(-1)[0]?.act,7);
  assert.equal(buildRunHistoryDetailModel([old,fresh,mixed],'fresh').bestRun?.id,'fresh');
  assert.equal(buildRunHistoryDetailModel([old,fresh,mixed],'mixed').bestRun,null);
  const opts={runHistory:[old,fresh,mixed],campaignProfile:release,zoneId:'same',currentRunElapsedMs:2000,currentAct:1,currentActElapsedMs:2000,targetRunTimeMs:null,timerStatus:'running' as const};
  assert.equal(getRunPaceSnapshot(opts).referenceRun?.id,'fresh');
  assert.equal(getRunPaceSnapshot({...opts,mixedCampaignProfiles:true}).referenceRun,null);
  assert.equal(normalizeSavedRunHistoryEntry(mixed)?.runTimer.mixedCampaignProfiles,true);
});

test('archive reward is explicitly marked as fallback in the release preview', () => {
  const zone={sceneKind:'gameplay',rawZoneName:'Clearfell'} as const;
  const guide={id:'a1_clearfell'};
  assert.equal(getLeagueReward(release,true,guide,zone,'en')?.isFallback,true);
  assert.equal(getLeagueReward(legacy,true,guide,zone,'en')?.isFallback,false);
});

test('timer records 4 → 5 → 6 → endgame 7 in release, never treats act 6 as old endgame', () => {
  const app = createTestAppInstance() as any;
  const now = Date.now();
  app.config = app.configStore.update({campaignProfile:release,runTimer:{...DEFAULT_RUN_TIMER,status:'running',startedAt:now-10000,resumedAt:now-10000}});
  app.rebindCurrentZoneAfterGuideReload();
  for (const [prev,next] of [[4,5],[5,6],[6,7]]) app.recordActTransitionByHint(prev,next,now);
  assert.deepEqual(app.config.runTimer.actSplits.map((s:{act:number})=>s.act),[4,5,6]);
  app.recordActTransitionByHint(6,5,now);
  app.recordActTransitionByHint(7,8,now);
  assert.deepEqual(app.config.runTimer.actSplits.map((s:{act:number})=>s.act),[4,5,6]);
  app.currentZone={rawZoneName:'fixture',guide:null,sceneKind:'gameplay',actHint:7};
  app.finishRunTimer();
  assert.deepEqual(app.config.runTimer.actSplits.map((s:{act:number})=>s.act),[4,5,6,7]);
});
