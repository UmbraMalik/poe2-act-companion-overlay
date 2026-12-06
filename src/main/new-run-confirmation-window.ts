import { BrowserWindow } from 'electron';
import type { NewRunConfirmationDetails } from '../shared/types';
import { attachWindowNavigationGuards, getSecureWebPreferences } from './window-security';
import { diagnosticWarn } from './diagnostic-logger';

// Keep this window separate from quit confirmation: its IPC role can only
// answer the pending new-run question, never quit or reset the app directly.
export function showNewRunConfirmationWindow(this: any, details: NewRunConfirmationDetails, signal: AbortSignal): Promise<{ response: number }> {
  if (signal.aborted || this.resolveNewRunConfirmResult) return Promise.resolve({ response: 1 });
  return new Promise((resolve, reject) => {
    let win: BrowserWindow | null = null;
    let settled = false;
    let shown = false;
    const finish = (response: number, error?: unknown) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      this.newRunConfirmWindow = null;
      this.newRunConfirmationDetails = null;
      this.resolveNewRunConfirmResult = null;
      if (win && !win.isDestroyed()) win.destroy();
      // Never activate the game or any app window. Restore only a visible HUD;
      // a user-hidden overlay must stay hidden (including on timeout / cancel).
      const overlay = this.overlayWindow as BrowserWindow | null;
      if (shown && !this.isQuitting && overlay && !overlay.isDestroyed() && overlay.isVisible()) {
        try {
          overlay.setAlwaysOnTop(true, 'screen-saver');
          overlay.moveTop();
        } catch (restoreError) {
          diagnosticWarn('new-run', 'Could not restore overlay z-order', { error: String(restoreError) });
        }
      }
      if (error) reject(error);
      else resolve({ response });
    };
    const onAbort = () => finish(1);
    try {
      win = new BrowserWindow({
        width: 580, height: 420, resizable: false, minimizable: false,
        maximizable: false, fullscreenable: false, movable: true,
        frame: false, transparent: false, show: false, skipTaskbar: true,
        backgroundColor: details.theme === 'dark_fantasy' ? '#100b19' : '#101318',
        title: details.language === 'ru' ? 'Новый забег' : 'New run',
        // A modal/activating child can minimize a fullscreen game and disturb
        // the HUD's native z-order. This standalone prompt is mouse-operated.
        alwaysOnTop: true, modal: false, focusable: false,
        webPreferences: getSecureWebPreferences()
      });
      this.newRunConfirmWindow = win;
      this.newRunConfirmationDetails = details;
      this.resolveNewRunConfirmResult = (response: number) => finish(response);
      signal.addEventListener('abort', onAbort, { once: true });
      if (signal.aborted) { onAbort(); return; }
      attachWindowNavigationGuards(win);
      win.removeMenu();
      win.setMenuBarVisibility(false);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.on('close', (event) => { event.preventDefault(); finish(1); });
      win.on('closed', () => finish(1));
      win.webContents.on('render-process-gone', () => finish(1));
      win.once('ready-to-show', () => {
        if (!settled && win && !win.isDestroyed()) {
          shown = true;
          win.showInactive();
          win.moveTop();
        }
      });
      void Promise.resolve(this.loadWindowPage(win, 'new-run-confirm')).catch(error => finish(1, error));
    } catch (error) { finish(1, error); }
  });
}
