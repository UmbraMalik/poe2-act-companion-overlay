import { app, BrowserWindow } from 'electron';
import { cpus } from 'node:os';
import { performanceMonitor } from './performance-monitor';

const windowRoles = {
  overlayWindow: 'overlay', settingsWindow: 'settings', companionWindow: 'companion',
  infoWindow: 'info', communityWindow: 'community', supportWindow: 'support',
  reportWindow: 'report', updateWindow: 'update', closeConfirmWindow: 'close-confirm',
  newRunConfirmWindow: 'new-run-confirm'
} as const;

export function capturePerformance(windows: Partial<Record<keyof typeof windowRoles, BrowserWindow | null>>) {
  return performanceMonitor.sample(() => {
    const roles = new Map<number, string[]>();
    for (const [key, role] of Object.entries(windowRoles)) {
      const win = windows[key as keyof typeof windowRoles];
      if (!win || win.isDestroyed() || win.webContents.isDestroyed()) continue;
      const pid = win.webContents.getOSProcessId();
      roles.set(pid, [...(roles.get(pid) ?? []), role]);
    }
    const all = BrowserWindow.getAllWindows().filter(win => !win.isDestroyed());
    return {
      metrics: app.getAppMetrics(), roles, openWindows: all.length,
      visibleWindows: all.filter(win => win.isVisible()).length,
      version: app.getVersion(), uptimeSeconds: process.uptime(), logicalCpus: cpus().length
    };
  });
}
