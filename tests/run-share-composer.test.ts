import test from 'node:test';
import assert from 'node:assert/strict';
import { drawRunShareCard, normalizeShareLeague, SHARE_FIELDS, sharePresetFields } from '../src/renderer/run-share-art';
import type { RunShareData } from '../src/shared/run-share';
import { readText } from './helpers/loadJson';

const data: RunShareData = { profile: 'release-1.0', elapsedMs: 20538000, completedActs: 6, totalActs: 6, level: 65,
  bonuses: {done:25,total:25}, pauses:3, outcome:'t15', personalBest:true, previousBestDeltaMs:-1104000,
  recordedAt: Date.UTC(2026,11,6,12), actTimes:Array.from({length:6}, (_, index) => ({act:index+1,durationMs:1000*(index+1)})) };
function render(fields = sharePresetFields('detailed'), language: 'ru' | 'en' = 'en', value = data, league = 'Example League') {
  const labels: {text:string; x:number; y:number; width:number}[] = [];
  const noop = () => {};
  const ctx = {createRadialGradient:()=>({addColorStop:noop}),fillRect:noop,strokeRect:noop,save:noop,restore:noop,translate:noop,rotate:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,
    fillText:(text:string,x:number,y:number,width:number)=>labels.push({text,x,y,width})};
  const canvas = {getContext:()=>ctx,width:0,height:0};
  drawRunShareCard(canvas as unknown as HTMLCanvasElement, value, language, 'diamond', fields, league);
  assert.equal(canvas.width,1200); assert.equal(canvas.height,800);
  return labels;
}
test('all selections control the actual PNG drawing, not only the preview UI', () => {
  const none = sharePresetFields('minimal'); for (const field of SHARE_FIELDS) none[field] = false;
  const result = render(none).map(item=>item.text);
  assert.deepEqual(result,['POE2 ACT COMPANION OVERLAY','T15 RUN COMPLETED','PATH OF EXILE 2 · CAMPAIGN RUN','github.com/UmbraMalik/poe2-act-companion-overlay']);
  const only = {...none,level:true}; assert.ok(render(only).some(item=>item.text==='65'));
  assert.ok(!render(only).some(item=>item.text==='Bonuses' || item.text==='05:42:18'));
});
test('default preset omits pauses, version, league, comparison and date', () => {
  const result = render(sharePresetFields('minimal')).map(item=>item.text).join('|');
  assert.match(result,/05:42:18.*NEW PERSONAL BEST.*Acts.*Bonuses.*Level/);
  assert.doesNotMatch(result,/Pauses|Campaign version|Example League|previous best|06\/12\/2026/);
});
test('fully populated layouts fit inside card and localize both languages', () => {
  for (const language of ['ru','en'] as const) {
    const result = render(undefined,language);
    const labels = result.map(item=>item.text).join('|');
    assert.match(labels,language==='ru'?/Лига: Example League.*Версия кампании 1.0.*ВРЕМЯ АКТОВ/:/League: Example League.*Campaign version 1.0.*ACT TIMES/);
    assert.ok(result.slice(0,-2).every(item=>item.y<680 && item.x>=0 && item.x<=1200 && item.width>0));
  }
});
test('unknown archived stats are omitted, and league is optional and bounded', () => {
  const labels = render(undefined,'en',{...data,level:null,bonuses:null,completedActs:null,actTimes:[],recordedAt:undefined},' ').map(item=>item.text).join('|');
  assert.doesNotMatch(labels,/Level|Bonuses|Acts|League:|ACT TIMES/);
  assert.equal(normalizeShareLeague('  Test\n\u202e League  '),'Test League');
  assert.equal(normalizeShareLeague('x'.repeat(80)).length,60);
});
test('publication buttons reuse bounded export IPC and do not post remotely', () => {
  const source = readText('src/renderer/RunSharePanel.tsx');
  assert.match(source,/drawRunShareCard\(canvas.current, data, language, theme, fields, league\);\s*const save/);
  assert.match(source,/action === 'save' \|\| action === 'reddit'/);
  assert.match(source,/exportRunShareCard\(canvas.current.toDataURL\('image\/png'\), save \? 'save' : 'copy'\)/);
  assert.doesNotMatch(source,/fetch\(|openExternal\(|window\.open\(/);
});
