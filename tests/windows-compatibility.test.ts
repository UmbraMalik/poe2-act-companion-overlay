import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { installElectronMock } from './helpers/electron-mock';
import { createTestAppInstance } from './helpers/zoneTestUtils';
import { hasReachableWindowTop, recoverReachableWindowBounds } from '../src/main/overlay-window-bounds';
import { normalizeHotkeyAccelerator } from '../src/main/hotkey-utils';
installElectronMock();
const { screen, powerMonitor, globalShortcut } = require('electron') as typeof import('electron');
const { recoverWindowPosition, bindWindowsCompatibility } = require('../src/main/windows-compatibility') as typeof import('../src/main/windows-compatibility');
const { runRegisterGlobalHotkeys, runGetLocalInputAccelerator, runAttachManualHotkeys, runToggleSettingsWindow, runToggleCompanionWindow } = require('../src/main/app-window-controller') as typeof import('../src/main/app-window-controller');
const primary = { x: 0, y: 0, width: 1920, height: 1040 };
const secondary = { x: -1280, y: 500, width: 1280, height: 720 };
const gap = { x: -900, y: 100, width: 500, height: 300 };
function mockDisplays(areas: typeof primary[]): () => void {
  const original = screen.getAllDisplays;
  screen.getAllDisplays = () => areas.map((workArea, id) => ({ id, workArea } as Electron.Display));
  return () => { screen.getAllDisplays = original; };
}
function fakeWindow(bounds = gap) {
  let position = { ...bounds };
  const window = {
    destroyed: false, minimized: false, maximized: false, fullscreen: false, visible: true,
    moves: 0, hides: 0, shows: 0, focuses: 0, restores: 0,
    isDestroyed() { return this.destroyed; }, isMinimized() { return this.minimized; },
    isMaximized() { return this.maximized; }, isFullScreen() { return this.fullscreen; },
    isVisible() { return this.visible; }, getBounds() { return { ...position }; },
    setPosition(x: number, y: number) { position = { ...position, x, y }; this.moves++; },
    hide() { this.hides++; this.visible = false; }, show() { this.shows++; this.visible = true; },
    focus() { this.focuses++; }, restore() { this.restores++; this.minimized = false; },
    webContents: { isLoading: () => false }
  };
  return window;
}

test('monitor gaps are not valid window locations; negative coordinates on real monitors are valid', () => {
  const areas = [primary, secondary];
  const next = recoverReachableWindowBounds(gap, areas, 160, 120);
  assert.notDeepEqual(next, gap);
  assert.ok(areas.some(area => hasReachableWindowTop(next, area, 160, 120)));
  assert.equal(next.width, gap.width);
  assert.equal(next.height, gap.height);
  const valid = { ...gap, y: 600 };
  assert.equal(recoverReachableWindowBounds(valid, areas, 160, 120), valid);
  const partial = { ...gap, x: -120, y: 80 };
  assert.equal(recoverReachableWindowBounds(partial, areas, 160, 120), partial);
});

test('normalizing overlay geometry never leaves its top in an empty monitor gap', () => {
  const app = createTestAppInstance() as any;
  const restore = mockDisplays([primary, secondary]);
  try {
    const next = app.normalizeOverlayBoundsForMode(gap, 'full', 'normal');
    assert.ok([primary, secondary].some(area => hasReachableWindowTop(next, area, 160, 120)));
    assert.equal(app.isBoundsVisible(gap), false);
    assert.equal(app.isBoundsVisible({ ...gap, y: 600 }), true);
    // Visible bottom alone is insufficient to operate the title area.
    assert.equal(app.isBoundsVisible({ ...gap, y: 450 }), false);
  } finally { restore(); }
});

test('recovering a hidden window never shows, focuses or resizes it; native special states are untouched', () => {
  const restore = mockDisplays([primary]);
  try {
    const w = fakeWindow(); w.visible = false;
    assert.equal(recoverWindowPosition(w as any), true);
    assert.equal(w.getBounds().width, gap.width);
    assert.equal(w.getBounds().height, gap.height);
    assert.equal(w.visible, false);
    assert.equal(w.shows + w.focuses, 0);
    assert.equal(recoverWindowPosition(w as any), false);
    for (const state of ['destroyed', 'minimized', 'maximized', 'fullscreen'] as const) {
      const special = fakeWindow(); special[state] = true;
      assert.equal(recoverWindowPosition(special as any), false);
      assert.equal(special.moves, 0);
    }
  } finally { restore(); }
});

test('display notifications coalesce; resume checks the existing log; disposal cancels pending recovery', async () => {
  const restore = mockDisplays([primary]);
  const overlay = fakeWindow(); const settings = fakeWindow(); settings.visible = false;
  let checks = 0;
  const owner = { overlayWindow: overlay, settingsWindow: settings, isQuitting: false,
    logWatcher: { checkNow: async () => { checks++; } } };
  const initialListeners = screen.listenerCount('display-removed');
  const dispose = bindWindowsCompatibility(owner);
  try {
    screen.emit('display-removed'); screen.emit('display-metrics-changed'); screen.emit('display-added');
    await wait(260);
    assert.equal(overlay.moves, 1); assert.equal(settings.moves, 1);
    assert.equal(settings.shows + settings.focuses, 0);
    assert.equal(checks, 0);
    powerMonitor.emit('resume');
    assert.equal(checks, 1);
    const next = fakeWindow(); owner.overlayWindow = next;
    dispose(); dispose();
    screen.emit('display-removed'); powerMonitor.emit('resume');
    await wait(260);
    assert.equal(next.moves, 0); assert.equal(checks, 1);
    assert.equal(screen.listenerCount('display-removed'), initialListeners);
  } finally { dispose(); restore(); }
});

test('saving a maximized companion uses normal bounds rather than full desktop geometry', () => {
  const app = createTestAppInstance() as any;
  const original = { x: 150, y: 80, width: 1100, height: 800 };
  app.companionWindow = { isDestroyed: () => false, getBounds: () => primary, getNormalBounds: () => original };
  assert.equal(app.persistCompanionBoundsImmediately(), true);
  assert.deepEqual(app.config.companionBounds, original);
  assert.equal(app.persistCompanionBoundsImmediately(), false);
});

test('local fallback supports modified Space and rejects ambiguous multi-key accelerators', () => {
  assert.equal(runGetLocalInputAccelerator.call({}, { key: ' ', control: true }), 'CommandOrControl+Space');
  assert.equal(runGetLocalInputAccelerator.call({}, { key: ' ' }), null);
  assert.equal(normalizeHotkeyAccelerator('Ctrl+A+B'), null);
  assert.equal(normalizeHotkeyAccelerator('Ctrl+F1+Space'), null);
  assert.equal(normalizeHotkeyAccelerator('Ctrl+Space'), 'CommandOrControl+Space');
});

test('one native registration exception or conflict does not prevent remaining hotkeys', () => {
  const originalRegister = globalShortcut.register, originalUnregister = globalShortcut.unregisterAll;
  const originalWarn = console.warn;
  const attempted: string[] = [];
  const owner = {
    config: { manualHotkeysEnabled: true }, registeredGlobalHotkeys: new Set<string>(), globalHotkeysRegistered: false,
    getConfiguredHotkeys: () => ({ markChecklistDone: 'F6', undoChecklistMark: 'F7', toggleTimerPause: 'F1', openCompanion: 'F2', toggleOverlayMode: 'F3' }),
    refreshTrayMenu: () => {}
  };
  try {
    console.warn = () => {};
    globalShortcut.unregisterAll = () => {};
    globalShortcut.register = (accelerator) => {
      attempted.push(accelerator);
      if (accelerator === 'F1') throw new Error('Native failure');
      return accelerator !== 'F2';
    };
    runRegisterGlobalHotkeys.call(owner);
    assert.deepEqual(attempted, ['F1', 'F2', 'F3']);
    assert.deepEqual([...owner.registeredGlobalHotkeys], ['F3']);
    assert.equal(owner.globalHotkeysRegistered, true);
  } finally { console.warn = originalWarn; globalShortcut.register = originalRegister; globalShortcut.unregisterAll = originalUnregister; }
});

test('fallback matches native collision precedence and suppresses local repeat or shutdown input', () => {
  const events = new EventEmitter();
  const window = Object.assign(new EventEmitter(), { webContents: events });
  let pauses = 0, companion = 0, prevented = 0;
  const owner = { config: { manualHotkeysEnabled: true, runTimer: { status: 'running' } },
    registeredGlobalHotkeys: new Set<string>(), isQuitting: false,
    getConfiguredHotkeys: () => ({ markChecklistDone: 'F6', undoChecklistMark: 'F7', toggleTimerPause: 'F1', openCompanion: 'F1', toggleOverlayMode: 'F2' }),
    getLocalInputAccelerator: runGetLocalInputAccelerator,
    pauseRunTimer: () => { pauses++; }, toggleCompanionWindow: () => { companion++; } };
  runAttachManualHotkeys.call(owner, window);
  const send = (isAutoRepeat = false) => events.emit('before-input-event', { preventDefault: () => { prevented++; } }, { key: 'F1', type: 'keyDown', isAutoRepeat });
  for (const key of ['F6', 'F7']) events.emit('before-input-event', { preventDefault: () => { prevented++; } }, { key, type: 'keyDown', isAutoRepeat: false });
  send(); send(true);
  owner.registeredGlobalHotkeys.add('F1'); send(); owner.registeredGlobalHotkeys.clear();
  owner.isQuitting = true; send();
  assert.equal(pauses, 1); assert.equal(companion, 0); assert.equal(prevented, 1);
});

test('minimized utility and companion windows restore on toggle instead of hiding', () => {
  const restore = mockDisplays([primary]);
  try {
    const settings = fakeWindow({ ...gap, x: 100, y: 100 }); settings.minimized = true;
    const companion = fakeWindow({ ...gap, x: 100, y: 100 }); companion.minimized = true;
    let persisted = 0;
    const owner = { settingsWindow: settings, companionWindow: companion, broadcastState: () => {}, persistCompanionBoundsImmediately: () => { persisted++; } };
    runToggleSettingsWindow.call(owner); runToggleCompanionWindow.call(owner);
    for (const w of [settings, companion]) { assert.equal(w.restores, 1); assert.equal(w.hides, 0); assert.equal(w.shows, 1); }
    assert.equal(persisted, 0);
    runToggleSettingsWindow.call(owner); runToggleCompanionWindow.call(owner);
    assert.equal(settings.hides, 1); assert.equal(companion.hides, 1); assert.equal(persisted, 1);
  } finally { restore(); }
});

test('overlay recovery preserves its existing partial-offscreen policy in narrow mode', () => {
  const restore = mockDisplays([primary]);
  try {
    const overlay = fakeWindow({ x: -120, y: 20, width: 240, height: 140 });
    assert.equal(recoverWindowPosition(overlay as any, true), false);
    assert.equal(overlay.moves, 0);
    const bottomClipped = fakeWindow({ x: 20, y: 1020, width: 240, height: 140 });
    assert.equal(recoverWindowPosition(bottomClipped as any, true), true);
    assert.ok(hasReachableWindowTop(bottomClipped.getBounds(), primary, 120, 120));
  } finally { restore(); }
});
