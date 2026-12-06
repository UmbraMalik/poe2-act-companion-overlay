import { BrowserWindow } from 'electron';
import type { NewRunConfirmationDetails } from '../shared/types';
import { attachWindowNavigationGuards, getSecureWebPreferences } from './window-security';

// Keep this window separate from quit confirmation: its IPC role can only
// answer the pending new-run question, never quit or reset the app directly.
export function showNewRunConfirmationWindow(this: any, details: NewRunConfirmationDetails, signal: AbortSignal): Promise<{ response: number }> {
  if (signal.aborted || this.resolveNewRunConfirmResult) return Promise.resolve({ response: 1 });
  return new Promise((resolve, reject) => {
    let win: BrowserWindow | null = null;
    let settled = false;
    const finish = (response: number, error?: unknown) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      this.newRunConfirmWindow = null;
      this.newRunConfirmationDetails = null;
      this.resolveNewRunConfirmResult = null;
      if (win && !win.isDestroyed()) win.destroy();
      if (error) reject(error);
      else resolve({ response });
    };
    const onAbort = () => finish(1);
    try {
      const owner = this.getQuitDialogOwnerWindow();
      const parent = owner?.isVisible() ? owner : undefined;
      win = new BrowserWindow({
        width: 580, height: 420, resizable: false, minimizable: false,
        maximizable: false, fullscreenable: false, movable: true,
        frame: false, transparent: false, show: false, skipTaskbar: true,
        backgroundColor: details.theme === 'dark_fantasy' ? '#100b19' : '#101318',
        title: details.language === 'ru' ? 'Новый забег' : 'New run',
        alwaysOnTop: true, modal: Boolean(parent), ...(parent ? { parent } : {}),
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
        if (!settled && win && !win.isDestroyed()) { win.show(); win.focus(); }
      });
      void Promise.resolve(this.loadWindowPage(win, 'new-run-confirm')).catch(error => finish(1, error));
    } catch (error) { finish(1, error); }
  });
}
