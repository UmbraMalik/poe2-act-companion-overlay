import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, appendFileSync, rmSync, openSync, closeSync, ftruncateSync, writeSync, utimesSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installElectronMock } from './helpers/electron-mock';
import { parseLevelUp, normalizePoeMarkup, parseLogLine } from '../src/main/services/log-parser';
import { NewRunDetector } from '../src/main/new-run-detector';
installElectronMock();
const { GuideService } = require('../src/main/services/guide-service') as typeof import('../src/main/services/guide-service');
const { LogWatcher } = require('../src/main/services/log-watcher') as typeof import('../src/main/services/log-watcher');
const { ZoneMatchExtractor } = require('../src/main/services/zone-match-extractor') as typeof import('../src/main/services/zone-match-extractor');
function guide() { const service = new GuideService(); service.load(); return service; }
async function withLog(content: string | Buffer, fn: (watcher: InstanceType<typeof LogWatcher>, path: string, lines: Array<[string,string]>) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'poe-log-fuzz-')); const path = join(dir, 'Client.txt');
  writeFileSync(path, content); const lines: Array<[string,string]> = [];
  const watcher = new LogWatcher(guide(), { onLine: (line, source) => lines.push([line,source]), onAppendLine: () => {}, onZoneDetected: () => {}, onStatusChange: () => {}, onRuntimeStateChange: () => {} });
  try { await fn(watcher,path,lines); } finally { watcher.stop(); rmSync(dir,{recursive:true,force:true}); }
}

test('seek past an incomplete historical line never treats its suffix as live', async () => {
  await withLog('old unfinished prefix ', async (watcher,path,lines) => {
    await watcher.start(path,{skipBootstrap:true});
    appendFileSync(path,'[SCENE] Set Source [Grelwood]\nnext real line\n'); await watcher.checkNow();
    assert.deepEqual(lines,[['next real line','append']]);
  });
});

test('same-inode overwrite with equal or larger size resyncs as historical', async () => {
  for (const extra of ['', 'extra line\n']) {
    await withLog('old first line\nold second line\n', async (watcher,path,lines) => {
      await watcher.start(path); lines.length=0;
      const replacement='new first line\nnew second line\n'+extra;
      writeFileSync(path,replacement); utimesSync(path,new Date(),new Date(Date.now()+2000));
      await watcher.checkNow();
      assert.deepEqual(lines,replacement.trimEnd().split('\n').map(line=>[line,'bootstrap']));
      lines.length=0; appendFileSync(path,'live after rewrite\n'); await watcher.checkNow();
      assert.deepEqual(lines,[['live after rewrite','append']]);
    });
  }
});

test('malformed level events do not truncate large or fractional levels', () => {
  for (const line of ['is now level 1000', ': Umbra (Witch) is now level 8.5', 'is now level 8.5', 'достигает 1000 уровня', ': Umbra (Witch) достигает 8.5 уровня']) assert.equal(parseLevelUp(line),null,line);
  assert.equal(parseLevelUp(': Umbra (Witch) is now level 100.')?.level,100);
  assert.equal(parseLevelUp(': Umbra (Witch) достигает 16 уровня')?.level,16);
});

test('client restart and login handshake clear pending area metadata', () => {
  for (const boundary of ['***** LOG FILE OPENING *****','2026/12/06 16:42:27 19806015 2d8e653d [DEBUG Client 32256] Got Instance Details from login server','[SCENE] Set Source [Login]']) {
    const extractor=new ZoneMatchExtractor(guide());
    extractor.extractFromLogLine('Generating level 11 area "G1_11" with seed 1');
    const transition=extractor.extractFromLogLine(boundary);
    assert.equal(transition?.guide ?? null,null,boundary);
    const match=extractor.extractFromLogLine('[SCENE] Set Source [Freythorn]');
    assert.equal(match?.guide?.id,'a1_freythorn'); assert.equal(match?.areaLevel,null); assert.equal(match?.extractedInternalAreaId,null);
  }
});

test('new run detection never carries a login handshake across client restart', () => {
  const detector=new NewRunDetector(); const extractor=new ZoneMatchExtractor(guide());
  const lines=['[DEBUG Client 32256] Got Instance Details from login server','***** LOG FILE OPENING *****','Generating level 1 area "G1_1" with seed 1','[SCENE] Set Source [The Riverbank]'];
  for(const line of lines) assert.equal(detector.observe(line,'append',extractor.extractFromLogLine(line),1000),false,line);
});

test('valid PoE markup survives malformed adjacent brackets without swallowing them', () => {
  assert.equal(normalizePoeMarkup('[[Spirit|Spirit]'), '[Spirit');
  assert.equal(normalizePoeMarkup('[Spirit|духу] [Charm|оберегов]'), 'духу оберегов');
});

test('deterministic UTF-8 fragmentation preserves every live line and CRLF boundary', async () => {
  await withLog('',async(watcher,path,lines)=>{
    await watcher.start(path,{skipBootstrap:true});
    const expected=Array.from({length:160},(_,i)=>`${i}: Берег реки — Hunting Grounds 🐉`);
    const buffer=Buffer.from(expected.join('\r\n')+'\r\n'); let offset=0; let seed=0x12345678;
    while(offset<buffer.length){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const length=1+seed%113;appendFileSync(path,buffer.subarray(offset,offset+length));offset+=length;await watcher.checkNow();}
    assert.deepEqual(lines,expected.map(line=>[line,'append']));
  });
});

test('2 GiB sparse history bootstrap reads only bounded tail and processes following append', { skip: process.platform === 'win32' }, async () => {
  await withLog('',async(watcher,path,lines)=>{
    const fd=openSync(path,'r+');const size=2*1024*1024*1024; const tail=Buffer.from('\n[SCENE] Set Source [Grelwood]\n');
    try{ftruncateSync(fd,size);writeSync(fd,tail,0,tail.length,size-tail.length);}finally{closeSync(fd);}
    await watcher.start(path); assert.deepEqual(lines,[['[SCENE] Set Source [Grelwood]','bootstrap']]);
    lines.length=0;appendFileSync(path,'next\n');await watcher.checkNow();assert.deepEqual(lines,[['next','append']]);
  });
});


test('oversized fragmented line discards its entire suffix and recovers on next newline', async () => {
  await withLog('',async(watcher,path,lines)=>{
    await watcher.start(path,{skipBootstrap:true});
    for(let i=0;i<4;i++){appendFileSync(path,'x'.repeat(48*1024));await watcher.checkNow();}
    appendFileSync(path,'[SCENE] Set Source [Grelwood]\nvalid live line\n');await watcher.checkNow();
    assert.deepEqual(lines,[['valid live line','append']]);
  });
});

test('rotation drops old partial line, treats replacement tail as historical and resumes live reads', async () => {
  await withLog('old prefix ',async(watcher,path,lines)=>{
    await watcher.start(path);
    renameSync(path,path+'.old');writeFileSync(path,'[SCENE] Set Source [Freythorn]\n');
    await watcher.checkNow();await watcher.checkNow();
    assert.ok(lines.some(([line,source])=>line.includes('Freythorn')&&source==='bootstrap'));
    assert.ok(lines.every(([,source])=>source==='bootstrap'));
    lines.length=0;appendFileSync(path,'next live line\n');await watcher.checkNow();
    assert.deepEqual(lines,[['next live line','append']]);
  });
});

test('seeded malformed input corpus leaves noise unclassified and valid RU/EN messages intact', () => {
  let seed=0x8e173bc4;
  for(let i=0;i<2000;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=['[',']',' : ',' (','|','я','\ufffd','😀','x'][seed%9].repeat(1+seed%128);
    assert.equal(parseLogLine(noise).type,'none');
    const level=1+seed%100;
    assert.equal(parseLevelUp(`: Umbra (Witch) is now level ${level}`)?.level,level);
    assert.equal(parseLevelUp(`: Umbra (Witch) достигает ${level} уровня`)?.level,level);
    assert.equal(parseLevelUp(`is now level ${1000+seed%1000}`),null);
  }
  assert.equal(parseLogLine(': '.repeat(65536)).type,'none');
  assert.equal(parseLogLine('['.repeat(131072)).type,'none');
  assert.equal(parseLogLine(': X '+' ('.repeat(65000)+'is now level 1000').type,'none');
});
