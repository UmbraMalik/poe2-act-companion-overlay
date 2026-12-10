import { powerMonitor, screen } from 'electron';
import type { BrowserWindow } from 'electron';
import { areOverlayBoundsEqual, getOverlayVisibleWidth, getOverlayVisibleHeight, recoverReachableWindowBounds } from './overlay-window-bounds';
import { diagnosticWarn } from './diagnostic-logger';

/** Keep native window state and focus intact; only recover inaccessible normal windows. */
export function recoverWindowPosition(window: BrowserWindow | null | undefined, overlay = false): boolean {
  if (!window || window.isDestroyed() || window.isMinimized() || window.isMaximized() || window.isFullScreen()) return false;
  const bounds = window.getBounds();
  const next = recoverReachableWindowBounds(bounds, screen.getAllDisplays().map(display => display.workArea),
    overlay ? getOverlayVisibleWidth(bounds.width) : 160,
    overlay ? getOverlayVisibleHeight(bounds.height) : 32);
  if (areOverlayBoundsEqual(bounds, next)) return false;
  window.setPosition(next.x, next.y, false);
  return true;
}

// All coordinates from Electron screen/BrowserWindow are DIPs. No scaleFactor multiplication.
// Coalesce hotplug/DPI bursts; there is no periodic polling or forced activation.
export function bindWindowsCompatibility(owner: any): () => void {
  let pending: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const recover = () => {
    pending = null;
    if (disposed || owner.isQuitting) return;
    const windows = [owner.overlayWindow, owner.companionWindow, owner.settingsWindow,
      owner.infoWindow, owner.communityWindow, owner.supportWindow, owner.reportWindow];
    for (const window of windows) {
      try { recoverWindowPosition(window, window === owner.overlayWindow); }
      catch (error) { diagnosticWarn('WindowsCompatibility', 'Window position recovery failed', error); }
    }
  };
  const schedule = () => {
    if (disposed || owner.isQuitting) return;
    if (pending) clearTimeout(pending);
    pending = setTimeout(recover, 200);
  };
  const onResume = () => {
    if (disposed || owner.isQuitting) return;
    schedule();
    // Reuse the existing serialized read; do not restart/seek or alter timer semantics.
    void owner.logWatcher.checkNow().catch((error: unknown) => {
      diagnosticWarn('WindowsCompatibility', 'Log check after resume failed', error);
    });
  };
  screen.on('display-added', schedule);
  screen.on('display-removed', schedule);
  screen.on('display-metrics-changed', schedule);
  const onSuspend = () => {
    try { owner.pauseRunTimerForQuit?.(); }
    catch (error) { diagnosticWarn('timer', 'Could not save pause before suspension', error); }
  };
  powerMonitor.on('suspend', onSuspend);
  powerMonitor.on('resume', onResume);
  return () => {
    if (disposed) return;
    disposed = true;
    if (pending) clearTimeout(pending);
    pending = null;
    screen.removeListener('display-added', schedule);
    screen.removeListener('display-removed', schedule);
    screen.removeListener('display-metrics-changed', schedule);
    powerMonitor.removeListener('suspend', onSuspend);
    powerMonitor.removeListener('resume', onResume);
  };
}
