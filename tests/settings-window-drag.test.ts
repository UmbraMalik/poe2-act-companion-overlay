import test from 'node:test';
import assert from 'node:assert/strict';
import { invokeIpcHandlerWithEvent, mockIpcEvent, resetElectronMockState } from './helpers/electron-mock';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { readText } from './helpers/loadJson';

function setup() {
  resetElectronMockState();
  const app = createTestAppInstance() as any;
  const { BrowserWindow } = require('electron') as typeof import('electron');
  app.settingsWindow = new BrowserWindow({ width: 880, height: 720 });
  app.settingsWindow.setPosition(100, 80);
  app.overlayWindow = new BrowserWindow({ width: 310, height: 400 });
  app.registerIpc();
  return { app, event: mockIpcEvent(app.settingsWindow, 'settings') };
}

test('settings header drag moves only settings and preserves size', async () => {
  const { app, event } = setup();
  assert.equal(await invokeIpcHandlerWithEvent('app:move-settings-window', event, 425.5, 270), true);
  assert.deepEqual(app.settingsWindow.getBounds(), { x: 426, y: 270, width: 880, height: 720 });
  assert.deepEqual(app.overlayWindow.getBounds(), { x: 0, y: 0, width: 310, height: 400 });
});

test('settings drag rejects invalid coordinates and untrusted senders', async () => {
  const { app, event } = setup();
  for (const x of [NaN, Infinity, '200', null, 1e20]) {
    assert.equal(await invokeIpcHandlerWithEvent('app:move-settings-window', event, x, 200), false);
  }
  await assert.rejects(invokeIpcHandlerWithEvent('app:move-settings-window', mockIpcEvent(app.overlayWindow, 'overlay'), 200, 200), /IPC request denied/);
  assert.deepEqual(app.settingsWindow.getBounds(), { x: 100, y: 80, width: 880, height: 720 });
});

test('settings drag keeps the header reachable and leaves window size unchanged', async () => {
  const { app, event } = setup();
  await invokeIpcHandlerWithEvent('app:move-settings-window', event, -10000, -10000);
  assert.deepEqual(app.settingsWindow.getBounds(), { x: 0, y: 0, width: 880, height: 720 });
});

test('settings header uses pointer drag instead of native app-region, excluding controls', () => {
  const page = readText('src/renderer/pages/SettingsPage.tsx');
  const css = readText('src/renderer/styles/60-settings-visual-polish.css');
  const hook = readText('src/renderer/settings/useSettingsWindowDrag.ts');
  assert.match(page, /settings-header window-drag-strip" \{\.\.\.settingsWindowDrag\}/);
  assert.match(css, /\.settings-page\.settings-polish > \.settings-header\.window-drag-strip\s*\{[^}]*-webkit-app-region: no-drag !important/);
  assert.match(hook, /closest\('button, a, input, select, textarea, label,/);
  assert.match(hook, /setPointerCapture\(pointerId\)/);
  assert.match(hook, /lostpointercapture/);
  assert.match(hook, /requestAnimationFrame\(flush\)/);
});
