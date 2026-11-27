import { app, BrowserWindow, screen } from 'electron';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createAppIcon } from './app-icons';
import { attachWindowNavigationGuards, getSecureWebPreferences } from './window-security';
import { buildZoneLayoutSnapshot, normalizeLayoutBounds, normalizeLayoutOpacity, ZONE_LAYOUT_BOUNDS_VERSION, ZONE_LAYOUT_MIN_SIZE, type ZoneLayoutSnapshot } from '../shared/zone-layout';
import type { AppConfig, CurrentZoneState } from '../shared/types';

interface LayoutHost {
  zoneLayoutWindow: BrowserWindow | null;
  config: AppConfig;
  currentZone: CurrentZoneState;
  isQuitting: boolean;
  loadWindowPage(window: BrowserWindow, page: string): Promise<void>;
}
const lastSent = new WeakMap<BrowserWindow, string>();
const opacityByWindow = new WeakMap<BrowserWindow, number>();
const lockedByWindow = new WeakMap<BrowserWindow, boolean>();
const preferencePath = () => join(app.getPath('userData'), 'zone-layout-window.json');
function readPreferences(): { bounds?: unknown; opacity?: unknown; boundsVersion?: unknown; locked?: unknown } {
  try { return JSON.parse(readFileSync(preferencePath(), 'utf8')) ?? {}; } catch { return {}; }
}
export function getZoneLayoutSnapshot(host: LayoutHost): ZoneLayoutSnapshot {
  return buildZoneLayoutSnapshot(host.config, host.currentZone, host.zoneLayoutWindow ? opacityByWindow.get(host.zoneLayoutWindow) ?? 1 : 1,
    host.zoneLayoutWindow ? lockedByWindow.get(host.zoneLayoutWindow) === true : false);
}
export function broadcastZoneLayout(host: LayoutHost): void {
  const win = host.zoneLayoutWindow;
  if (!win || win.isDestroyed() || !win.isVisible() || win.webContents.isDestroyed() || win.webContents.isLoading()) return;
  const snapshot = getZoneLayoutSnapshot(host);
  const key = JSON.stringify(snapshot);
  if (lastSent.get(win) === key) return;
  try {
    win.webContents.send('app:zone-layout-changed', snapshot);
    lastSent.set(win, key);
  } catch (error) { console.warn('[ZoneLayout] Could not send snapshot', error); }
}
export function setZoneLayoutOpacity(host: LayoutHost, value: unknown): boolean {
  const win = host.zoneLayoutWindow;
  const opacity = normalizeLayoutOpacity(value);
  if (!win || win.isDestroyed() || opacity === null) return false;
  win.setOpacity(opacity);
  opacityByWindow.set(win, opacity);
  broadcastZoneLayout(host);
  return true;
}
function applyLayoutLock(win: BrowserWindow, locked: boolean): void {
  win.setMovable(!locked);
  win.setResizable(!locked);
  lockedByWindow.set(win, locked);
}
export function setZoneLayoutLocked(host: LayoutHost, value: unknown): boolean {
  const win = host.zoneLayoutWindow;
  if (!win || win.isDestroyed() || typeof value !== 'boolean') return false;
  applyLayoutLock(win, value);
  broadcastZoneLayout(host);
  return true;
}
export function closeZoneLayout(host: LayoutHost): void {
  const win = host.zoneLayoutWindow;
  if (!win || win.isDestroyed()) return;
  try {
    const path = preferencePath();
    writeFileSync(`${path}.tmp`, JSON.stringify({ boundsVersion: ZONE_LAYOUT_BOUNDS_VERSION, bounds: win.getNormalBounds(), opacity: opacityByWindow.get(win) ?? 1, locked: lockedByWindow.get(win) === true }), 'utf8');
    renameSync(`${path}.tmp`, path);
  } catch (error) { console.warn('[ZoneLayout] Could not save window preferences', error); }
  win.destroy();
  host.zoneLayoutWindow = null;
}
export function toggleZoneLayout(host: LayoutHost): void {
  if (host.isQuitting) return;
  if (host.zoneLayoutWindow && !host.zoneLayoutWindow.isDestroyed()) { closeZoneLayout(host); return; }
  const preferences = readPreferences();
  const primary = screen.getPrimaryDisplay().workArea;
  const raw = preferences.bounds as Partial<Electron.Rectangle> | undefined;
  const area = raw && [raw.x, raw.y, raw.width, raw.height].every(v => typeof v === 'number' && Number.isSafeInteger(v) && Math.abs(v) <= 1000000)
    ? screen.getDisplayMatching({ x: raw.x!, y: raw.y!, width: Math.max(1, raw.width!), height: Math.max(1, raw.height!) }).workArea : primary;
  const bounds = normalizeLayoutBounds(preferences.bounds, area, preferences.boundsVersion !== ZONE_LAYOUT_BOUNDS_VERSION);
  const win = new BrowserWindow({ ...bounds, minWidth: Math.min(ZONE_LAYOUT_MIN_SIZE.width, area.width), minHeight: Math.min(ZONE_LAYOUT_MIN_SIZE.height, area.height),
    icon: createAppIcon(), title: 'POE2 — Zone Layout', frame: false, resizable: true, maximizable: false,
    // Do not activate this overlay on mouse clicks: keep the game in the foreground.
    // Mouse input remains enabled; showInactive alone only prevents activation on opening.
    minimizable: false, show: false, focusable: false, alwaysOnTop: true, skipTaskbar: true, autoHideMenuBar: true,
    backgroundColor: '#151719', webPreferences: getSecureWebPreferences() });
  host.zoneLayoutWindow = win;
  const opacity = normalizeLayoutOpacity(preferences.opacity) ?? 1;
  opacityByWindow.set(win, opacity);
  win.setOpacity(opacity);
  applyLayoutLock(win, preferences.locked === true);
  win.setMenuBarVisibility(false);
  // Match the main overlay's elevated z-order, without activating the window.
  win.setAlwaysOnTop(true, 'screen-saver');
  attachWindowNavigationGuards(win);
  win.on('close', event => { event.preventDefault(); if (host.zoneLayoutWindow === win) closeZoneLayout(host); });
  win.on('closed', () => { if (host.zoneLayoutWindow === win) host.zoneLayoutWindow = null; });
  void host.loadWindowPage(win, 'zone-layout').then(() => {
    if (!win.isDestroyed() && host.zoneLayoutWindow === win && !host.isQuitting) {
      win.setAlwaysOnTop(true, 'screen-saver');
      win.showInactive();
      win.moveTop();
      broadcastZoneLayout(host);
    }
  }).catch(error => { console.warn('[ZoneLayout] Could not load window', error); if (host.zoneLayoutWindow === win) closeZoneLayout(host); });
}
