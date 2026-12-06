export type SnapshotKind = 'overlay' | 'full' | 'preferences';
export type PerformanceProcess = {
  pid: number;
  type: string;
  roles: string[];
  cpuPercent: number | null;
  workingSetKiB: number | null;
  privateKiB: number | null;
};
export type PerformanceReport = {
  version: string;
  capturedAt: string;
  durationMs: number;
  uptimeSeconds: number;
  logicalCpus: number;
  processes: PerformanceProcess[];
  processSetChanged: boolean;
  totalCpuPercent: number | null;
  totalWorkingSetKiB: number | null;
  ipcInvokes: number;
  ipcSends: number;
  snapshotJsonBytes: Record<SnapshotKind, number | null>;
  logLines: number;
  logHandlerTotalMs: number;
  logHandlerMaxMs: number;
  visibleWindows: number;
  openWindows: number;
};
