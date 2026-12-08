import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, writeFileSync, utimesSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { LogWatcherRuntimeState } from '../src/shared/types';
import { installElectronMock } from './helpers/electron-mock';

installElectronMock();

const { GuideService } = require('../src/main/services/guide-service') as typeof import('../src/main/services/guide-service');
const { LogWatcher } = require('../src/main/services/log-watcher') as typeof import('../src/main/services/log-watcher');

test('LogWatcher resyncs large files from the capped tail and continues appended reads', async () => {
  const tempDir = join(
    process.cwd(),
    '.tmp-tests',
    `log-watcher-large-resync-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const logPath = join(tempDir, 'Client.txt');
  mkdirSync(tempDir, { recursive: true });

  const fillerLine = `2026/05/16 22:00:00 000 [INFO Client] ${'x'.repeat(120)}\n`;
  const oldHeadLine = 'EARLY_SHOULD_NOT_BE_READ\n';
  const tailZoneLine = '[SCENE] Set Source [Grelwood]\n';
  writeFileSync(logPath, `${oldHeadLine}${fillerLine.repeat(3000)}${tailZoneLine}`, 'utf8');

  const guideService = new GuideService();
  guideService.load();

  const seenLines: Array<{ line: string; source: 'bootstrap' | 'append' }> = [];
  const detectedZones: string[] = [];
  const runtimeStates: Array<LogWatcherRuntimeState & { fileExists: boolean }> = [];

  const watcher = new LogWatcher(guideService, {
    onLine: (line, source) => {
      seenLines.push({ line, source });
    },
    onAppendLine: () => {},
    onZoneDetected: (zoneMatch) => {
      detectedZones.push(zoneMatch.guide?.zone_en ?? zoneMatch.rawZoneName);
    },
    onStatusChange: () => {},
    onRuntimeStateChange: (state) => {
      runtimeStates.push(state);
    }
  });

  try {
    await watcher.start(logPath, { skipBootstrap: true });
    seenLines.length = 0;
    detectedZones.length = 0;
    (watcher as unknown as { needsResync: boolean }).needsResync = true;

    await watcher.checkNow();

    assert.equal(seenLines.some((entry) => entry.line.includes('EARLY_SHOULD_NOT_BE_READ')), false);
    assert.equal(seenLines.some((entry) => entry.line.includes('Grelwood')), true);
    assert.equal(seenLines.every((entry) => entry.source === 'bootstrap'), true);
    assert.ok(seenLines.length < 3000, 'large resync should not replay the full old file');
    assert.ok(detectedZones.includes('Grelwood'));
    const latestRuntimeState = runtimeStates[runtimeStates.length - 1];
  assert.equal(
    latestRuntimeState?.currentOffset,
    Buffer.byteLength(`${oldHeadLine}${fillerLine.repeat(3000)}${tailZoneLine}`, 'utf8')
);

    seenLines.length = 0;
    appendFileSync(logPath, '[SCENE] Set Source [The Riverbank]\n', 'utf8');
    await watcher.checkNow();

    assert.deepEqual(seenLines, [
      { line: '[SCENE] Set Source [The Riverbank]', source: 'append' }
    ]);
  } finally {
    watcher.stop();
  }
});


test('idle polling and bootstrap do not manufacture file activity or a live zone', async () => {
  const tempDir = join(process.cwd(), '.tmp-tests', `log-health-${process.pid}-${Date.now()}`);
  const logPath = join(tempDir, 'LatestClient.txt');
  mkdirSync(tempDir, { recursive: true });
  writeFileSync(logPath, '[SCENE] Set Source [Grelwood]\n');
  const oldTime = new Date(Date.now() - 600_000);
  utimesSync(logPath, oldTime, oldTime);
  const oldMtime = statSync(logPath).mtime.toISOString();
  const guideService = new GuideService();
  guideService.load();
  const states: LogWatcherRuntimeState[] = [];
  const watcher = new LogWatcher(guideService, {
    onLine: () => {}, onAppendLine: () => {}, onZoneDetected: () => {}, onStatusChange: () => {},
    onRuntimeStateChange: (state) => states.push(state)
  });
  const latest = () => states[states.length - 1];
  try {
    await watcher.start(logPath);
    assert.equal(latest().lastActivityAt, oldMtime);
    assert.equal(latest().lastLiveZoneAt, null);
    await watcher.checkNow();
    assert.equal(latest().lastActivityAt, oldMtime);
    assert.equal(latest().lastLiveZoneAt, null);
    appendFileSync(logPath, '[SCENE] Set Source [The Riverbank]\n');
    await watcher.checkNow();
    assert.notEqual(latest().lastActivityAt, oldMtime);
    assert.ok(latest().lastLiveZoneAt);
    watcher.stop();
    assert.equal(latest().lastActivityAt, null);
    assert.equal(latest().lastLiveZoneAt, null);
  } finally { watcher.stop(); }
});

test('burst of 12000 appended lines preserves order and batches runtime metadata', async () => {
  const tempDir = join(process.cwd(), '.tmp-tests', `log-burst-${process.pid}-${Date.now()}`);
  mkdirSync(tempDir, {recursive:true}); const logPath=join(tempDir,'Client.txt'); writeFileSync(logPath,'');
  const guide = new GuideService(); guide.load(); let updates=0; const lines:string[]=[];
  const watcher=new LogWatcher(guide,{onLine:(line,source)=>{if(source==='append')lines.push(line)},onAppendLine:()=>{},onZoneDetected:()=>{},onStatusChange:()=>{},onRuntimeStateChange:()=>{updates++}});
  try {
    await watcher.start(logPath,{skipBootstrap:true}); updates=0;
    const expected=Array.from({length:12000},(_,i)=>`test ${i} ${'x'.repeat(80)}`);
    appendFileSync(logPath,expected.join('\n')+'\n'); await watcher.checkNow();
    assert.deepEqual(lines,expected); assert.ok(updates<100,`too many metadata updates: ${updates}`);
  } finally {watcher.stop()}
});
