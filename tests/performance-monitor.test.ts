import test from 'node:test';
import assert from 'node:assert/strict';
import { PerformanceMonitor } from '../src/main/performance-monitor';
import { readFileSync } from 'node:fs';

function harness() {
  let now = 0;
  let finish!: () => void;
  let reads = 0;
  const monitor = new PerformanceMonitor(() => now, () => new Promise<void>(resolve => { finish = resolve; }));
  const metric = (pid: number, cpu = 0, creationTime = 1) => ({ pid, creationTime, type: 'Tab', cpu: { percentCPUUsage: cpu }, memory: { workingSetSize: 1024 } });
  let metrics = [metric(1), metric(2)];
  const capture = () => ({ metrics, roles: new Map([[1, ['overlay']]]), visibleWindows: 1, openWindows: 2, version: 'test', uptimeSeconds: 10, logicalCpus: 8, read: ++reads });
  return { monitor, metric, capture, reads: () => reads, time: (t: number) => { now = t; }, finish: () => finish(), metrics: (m: typeof metrics) => { metrics = m; } };
}

test('monitor is on demand, counts only active events and samples CPU twice', async () => {
  const h = harness(); const m = h.monitor;
  let serializations = 0;
  const payload = { toJSON: () => { serializations++; return { text: 'тест' }; } };
  m.noteInvoke(); m.noteSend(); m.noteSnapshot('overlay', payload); assert.equal(m.beginLog(), null);
  assert.equal(serializations, 0); assert.equal(h.reads(), 0);
  const first = m.sample(h.capture); assert.equal(m.sample(h.capture), first);
  m.noteInvoke(); m.noteSend(); m.noteSend(); m.noteSnapshot('overlay', payload); m.noteSnapshot('overlay', payload);
  h.time(1); const token = m.beginLog(); h.time(4); m.endLog(token);
  h.time(5000); h.metrics([h.metric(1, 2), h.metric(2, 3)]); h.finish(); const r = await first;
  assert.equal(h.reads(), 2); assert.equal(r.durationMs, 5000); assert.equal(r.totalCpuPercent, 5);
  assert.equal(r.totalWorkingSetKiB, 2048); assert.equal(r.ipcInvokes, 1); assert.equal(r.ipcSends, 2);
  assert.equal(r.logLines, 1); assert.equal(r.logHandlerTotalMs, 3); assert.equal(r.logHandlerMaxMs, 3);
  assert.equal(r.snapshotJsonBytes.overlay, Buffer.byteLength(JSON.stringify({ text: 'тест' })));
  assert.equal(r.snapshotJsonBytes.full, null); assert.equal(serializations, 1);
  assert.deepEqual(r.processes[0].roles, ['overlay']);
  assert.equal(m.beginLog(), null); m.noteSnapshot('overlay', payload); assert.equal(serializations, 1);
});
test('fresh sample has empty counters; snapshot serialization failure does not throw', async () => {
  const h = harness(); const m = h.monitor; const a = m.sample(h.capture);
  const circular: any = {}; circular.self = circular;
  assert.doesNotThrow(() => m.noteSnapshot('full', circular)); m.noteSnapshot('full', { ok: true });
  m.noteSend(); h.time(5000); h.finish(); assert.equal((await a).snapshotJsonBytes.full, 11);
  const b = m.sample(h.capture); h.time(10000); h.finish(); const r = await b;
  assert.equal(r.ipcSends, 0); assert.equal(r.snapshotJsonBytes.full, null); assert.equal(r.logLines, 0);
});
test('process replacement or disappearance does not report false zero CPU', async () => {
  const h = harness(); const a = h.monitor.sample(h.capture);
  h.metrics([h.metric(1, 9, 2), h.metric(3, 7)]); h.time(5000); h.finish(); const r = await a;
  assert.equal(r.processSetChanged, true); assert.equal(r.totalCpuPercent, null);
  assert.deepEqual(r.processes.map(p => p.cpuPercent), [null, null]);
});
test('failed capture releases the single flight and disables collection', async () => {
  const h = harness(); await assert.rejects(h.monitor.sample(() => { throw new Error('capture failed'); }));
  assert.equal(h.monitor.beginLog(), null);
  const a = h.monitor.sample(h.capture); h.time(5000); h.finish(); assert.equal((await a).ipcInvokes, 0);
});
test('monitor discards raw payloads and reports missing metrics as unavailable', async () => {
  const h = harness(); const a = h.monitor.sample(h.capture);
  h.monitor.noteSnapshot('overlay', { path: 'PRIVATE_PATH', token: 'PRIVATE_TOKEN' });
  h.metrics([h.metric(1, NaN), h.metric(2, 4)]); h.time(5000); h.finish(); const r = await a;
  assert.equal(r.totalCpuPercent, null); assert.equal(r.processes[0].cpuPercent, null);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_PATH|PRIVATE_TOKEN/);
});
test('monitor IPC is settings-only and UI is available outside developer mode', () => {
  const security = readFileSync('src/main/ipc-security.ts', 'utf8');
  const page = readFileSync('src/renderer/pages/SettingsPage.tsx', 'utf8');
  const preload = readFileSync('src/main/preload.ts', 'utf8');
  assert.match(security, /allow\(\['settings'\], \['app:measure-performance'\]\)/);
  assert.equal(security.match(/app:measure-performance/g)?.length, 1);
  assert.match(preload, /measurePerformance: \(\) => ipcRenderer\.invoke\('app:measure-performance'\)/);
  const advanced = page.indexOf('<section id="settings-advanced"');
  const monitor = page.indexOf('<PerformanceMonitorPanel');
  assert.ok(advanced >= 0 && monitor > advanced && monitor < page.indexOf('</section>', advanced));
});
