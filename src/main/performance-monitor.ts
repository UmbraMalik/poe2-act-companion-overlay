import { performance } from 'node:perf_hooks';
import type { PerformanceReport, SnapshotKind } from '../shared/performance-monitor';

export const PERFORMANCE_SAMPLE_MS = 5000;
type Metric = {
  pid: number;
  creationTime: number;
  type: string;
  cpu: { percentCPUUsage: number };
  memory: { workingSetSize: number; privateBytes?: number };
};
type Capture = {
  metrics: Metric[];
  roles: Map<number, string[]>;
  visibleWindows: number;
  openWindows: number;
  version: string;
  uptimeSeconds: number;
  logicalCpus: number;
};
type Session = {
  invokes: number;
  sends: number;
  snapshots: PerformanceReport['snapshotJsonBytes'];
  lines: number;
  totalMs: number;
  maxMs: number;
};
const valid = (n: unknown): number | null => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
const identity = (metric: Metric) => `${metric.pid}:${metric.creationTime}`;
const sum = (values: (number | null)[]) => values.length && values.every(v => v !== null)
  ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : null;
const processTypes = new Set(['Browser', 'Tab', 'Utility', 'GPU', 'Zygote', 'Sandbox helper', 'Pepper Plugin', 'Pepper Plugin Broker']);

export class PerformanceMonitor {
  private active: Session | null = null;
  private inFlight: Promise<PerformanceReport> | null = null;

  constructor(private readonly clock = () => performance.now(),
    private readonly wait = () => new Promise<void>(resolve => setTimeout(resolve, PERFORMANCE_SAMPLE_MS))) {}

  noteInvoke() { if (this.active) this.active.invokes++; }
  noteSend() { if (this.active) this.active.sends++; }
  noteSnapshot(kind: SnapshotKind, payload: unknown) {
    const session = this.active;
    if (!session || session.snapshots[kind] !== null) return;
    // One representative JSON size per kind, not the structured-clone wire size.
    try { session.snapshots[kind] = Buffer.byteLength(JSON.stringify(payload), 'utf8'); }
    catch { /* Diagnostics must never interrupt delivery. */ }
  }
  beginLog(): { session: Session; started: number } | null {
    return this.active ? { session: this.active, started: this.clock() } : null;
  }
  endLog(token: ReturnType<PerformanceMonitor['beginLog']>) {
    if (!token || token.session !== this.active) return;
    const elapsed = Math.max(0, this.clock() - token.started);
    token.session.lines++;
    token.session.totalMs += elapsed;
    token.session.maxMs = Math.max(token.session.maxMs, elapsed);
  }
  sample(capture: () => Capture): Promise<PerformanceReport> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.collect(capture).finally(() => {
      this.active = null;
      this.inFlight = null;
    });
    return this.inFlight;
  }
  private async collect(capture: () => Capture): Promise<PerformanceReport> {
    const before = capture(); // Prime Electron's interval CPU counters.
    const started = this.clock();
    const session: Session = { invokes: 0, sends: 0, snapshots: { overlay: null, full: null, preferences: null }, lines: 0, totalMs: 0, maxMs: 0 };
    this.active = session;
    await this.wait();
    const durationMs = Math.max(1, this.clock() - started);
    this.active = null;
    const after = capture();
    const initial = new Set(before.metrics.map(identity));
    const final = new Set(after.metrics.map(identity));
    const processSetChanged = initial.size !== final.size || [...initial].some(key => !final.has(key));
    const processes = after.metrics.map(metric => ({
      pid: metric.pid,
      type: processTypes.has(metric.type) ? metric.type : 'Unknown',
      roles: after.roles.get(metric.pid) ?? [],
      cpuPercent: initial.has(identity(metric)) ? valid(metric.cpu.percentCPUUsage) : null,
      workingSetKiB: valid(metric.memory?.workingSetSize),
      privateKiB: valid(metric.memory?.privateBytes)
    }));
    return {
      version: after.version, capturedAt: new Date().toISOString(), durationMs,
      uptimeSeconds: after.uptimeSeconds, logicalCpus: after.logicalCpus,
      processes, processSetChanged,
      totalCpuPercent: processSetChanged ? null : sum(processes.map(p => p.cpuPercent)),
      totalWorkingSetKiB: sum(processes.map(p => p.workingSetKiB)),
      ipcInvokes: session.invokes, ipcSends: session.sends, snapshotJsonBytes: session.snapshots,
      logLines: session.lines, logHandlerTotalMs: session.totalMs, logHandlerMaxMs: session.maxMs,
      visibleWindows: after.visibleWindows, openWindows: after.openWindows
    };
  }
}

export const performanceMonitor = new PerformanceMonitor();
