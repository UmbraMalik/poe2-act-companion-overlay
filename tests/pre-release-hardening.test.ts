import test from 'node:test';
import assert from 'node:assert/strict';
import { getConfirmedActSplits, hasFullRunSplits, isComparableSavedRun } from '../src/shared/run-completion';
import { getRunPaceSnapshot } from '../src/renderer/run-pace';
import { buildRunHistoryDetailModel } from '../src/renderer/run-history-detail';
import { subscribeWithInitialState } from '../src/renderer/initial-state-subscription';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { makeRunTimer, withMockedNow } from './helpers/timerTestUtils';
import { resetElectronMockState, mockIpcEvent, invokeIpcHandlerWithEvent } from './helpers/electron-mock';
import type { SavedRunHistoryEntry } from '../src/shared/types';

const splits = Array.from({length:6}, (_,i)=>({act:i+1,elapsedMs:(i+1)*1000,timestamp:(i+2)*1000}));
function saved(id:string, reason:'manual'|'endgame_t15', startedAt=1000):SavedRunHistoryEntry {
  return {id,label:id,campaignProfile:'legacy-0.5',savedAt:7000,totalElapsedMs:6000,currentAct:6,status:'finished',actSplits:splits,longestZones:[],zoneTimeHistory:[{zoneId:'a',zone_ru:'a',act:1,elapsedMs:1000,enteredAt:1000,leftAt:2000},{zoneId:'b',zone_ru:'b',act:2,elapsedMs:1000,runElapsedAtEntryMs:1000,enteredAt:2000,leftAt:3000}],runTimer:makeRunTimer({status:'finished',elapsedMs:6000,startedAt,finishedAt:7000,actSplits:splits,finishReason:reason})};
}
test('only full monotonically ordered comparable distance can set a full-run record',()=>{
  assert.equal(hasFullRunSplits(splits,6000,'legacy-0.5'),true);
  assert.equal(hasFullRunSplits(splits,6000,'release-1.0'),false);
  assert.equal(hasFullRunSplits(splits.slice(0,5),5000,'legacy-0.5'),false);
  assert.equal(hasFullRunSplits(splits.map(s=>s.act===3?{...s,elapsedMs:1000}:s),6000,'legacy-0.5'),false);
  assert.equal(isComparableSavedRun(saved('manual','manual')),false);
  assert.equal(isComparableSavedRun(saved('auto','endgame_t15')),true);
});
test('manual finish saves time but cannot set PB; restoring drops only synthetic final split',()=>{
  const app:any=createTestAppInstance();
  app.config=app.configStore.update({campaignProfile:'release-1.0',runTimer:makeRunTimer({status:'running',startedAt:1000,resumedAt:1000,actSplits:splits.slice(0,1)})});
  app.currentZone={rawZoneName:'fixture',guide:null,sceneKind:'gameplay',actHint:2};
  withMockedNow(5000,()=>app.finishRunTimer());
  assert.equal(app.config.runTimer.finishReason,'manual');
  assert.equal(app.config.lastRunSummary.isNewPb,false);
  assert.equal(app.config.bestRunsByProfile['release-1.0'],undefined);
  assert.deepEqual(getConfirmedActSplits(app.config.runTimer).map(s=>s.act),[1]);
  withMockedNow(6000,()=>app.saveCurrentRunToHistory('manual'));
  const entry=app.config.runHistory[0];
  assert.ok(entry.progress);
  withMockedNow(8000,()=>app.restoreSavedRun(entry.id));
  assert.equal(app.config.runTimer.status,'paused');
  assert.equal(app.config.runTimer.finishReason,undefined);
  assert.deepEqual(app.config.runTimer.actSplits.map((s:{act:number})=>s.act),[1]);
});
test('actual endgame completion with all splits can set a record',()=>{
  const app:any=createTestAppInstance();
  app.config=app.configStore.update({campaignProfile:'release-1.0',runTimer:makeRunTimer({status:'running',startedAt:1000,resumedAt:1000,actSplits:splits})});
  app.currentZone={rawZoneName:'fixture',guide:null,sceneKind:'gameplay',actHint:7};
  withMockedNow(8000,()=>app.finishRunTimer('endgame_t15'));
  assert.equal(app.config.lastRunSummary.isNewPb,true);
  assert.equal(app.config.bestRunsByProfile['release-1.0'].totalElapsedMs,7000);
});
test('partial references allow checkpoint comparisons but no projection; exclude same run and capped tail',()=>{
  const partial=saved('partial','manual');
  const full=saved('full','endgame_t15',2000);
  const options={campaignProfile:'legacy-0.5' as const,runHistory:[partial],zoneId:'b',currentAct:2,currentActElapsedMs:1000,currentRunElapsedMs:1500,currentZoneEntryElapsedMs:1500,targetRunTimeMs:6000,timerStatus:'running' as const};
  const pace=getRunPaceSnapshot(options);
  assert.equal(pace.checkpointDeltaMs,500);
  assert.equal(pace.projectedFinishMs,null); assert.equal(pace.targetDeltaMs,null);
  assert.equal(getRunPaceSnapshot({...options,runHistory:[partial,full]}).referenceRun?.id,'full');
  assert.equal(getRunPaceSnapshot({...options,currentRunStartedAt:1000}).referenceRun,null);
  assert.equal(getRunPaceSnapshot({...options,runHistory:[{...full,zoneTimeHistory:Array(240).fill({ ...full.zoneTimeHistory[1], runElapsedAtEntryMs: undefined })}]}).referenceRun,null);
  assert.equal(buildRunHistoryDetailModel([partial,full],'partial').bestRun?.id,'full');
  assert.equal(buildRunHistoryDetailModel([partial],'partial').actRows.find(row=>row.act===6)?.status,'current');
});
test('new live IPC event beats delayed initial snapshot; cleanup is idempotent',async()=>{
  let emit:(value:number)=>void=()=>{}; let resolve!:(value:number)=>void; let cleaned=0;
  const seen:number[]=[];
  const stop=subscribeWithInitialState(()=>new Promise<number>(r=>{resolve=r}),listener=>{emit=listener;return()=>{cleaned++}},v=>seen.push(v),v=>seen.push(v));
  await Promise.resolve(); emit(2); resolve(1); await new Promise(r=>setImmediate(r));
  assert.deepEqual(seen,[2]); stop();stop();emit(3);assert.deepEqual(seen,[2]);assert.equal(cleaned,1);
});
test('initial subscription ignores late reply and handles rejection after cleanup',async()=>{
  let reject!:(error:Error)=>void;let errors=0;let calls=0;
  const stop=subscribeWithInitialState(()=>new Promise<number>((_,r)=>{reject=r}),()=>()=>{},()=>{calls++},()=>{calls++},()=>{errors++});
  await Promise.resolve();stop();reject(new Error('closed'));await new Promise(r=>setImmediate(r));assert.equal(errors,0);assert.equal(calls,0);
});
test('privileged IPC rejects invalid permanent bonus payload and stale run id',async()=>{
  resetElectronMockState();const app:any=createTestAppInstance();const {BrowserWindow}=require('electron');
  app.companionWindow=new BrowserWindow();app.registerIpc();const event=mockIpcEvent(app.companionWindow,'companion');
  const before=app.config.campaignBonusProgress;
  await assert.rejects(invokeIpcHandlerWithEvent('app:set-campaign-bonus-done',event,'invalid','false'),/Invalid permanent bonus mark/);
  assert.deepEqual(app.config.campaignBonusProgress,before);
  await assert.rejects(invokeIpcHandlerWithEvent('app:restore-saved-run',event,'missing'),/Saved run not found/);
  await assert.rejects(invokeIpcHandlerWithEvent('app:delete-saved-run',event,'missing'),/Saved run not found/);
});
