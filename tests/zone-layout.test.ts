import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZoneLayoutSnapshot, normalizeLayoutBounds, normalizeLayoutOpacity, resolveLayoutZoneId } from '../src/shared/zone-layout';
import { findZoneLayout, layoutImageUrl, LAYOUT_IMAGE_ROOT, ZONE_LAYOUTS } from '../src/renderer/zone-layout-data';
import { readJson, readText } from './helpers/loadJson';
import type { AppConfig, CurrentZoneState, GuideEntry } from '../src/shared/types';
import { installElectronMock, mockIpcEvent, invokeIpcHandlerWithEvent, resetElectronMockState } from './helpers/electron-mock';
import { createTestAppInstance } from './helpers/zoneTestUtils';
installElectronMock();

test('Act 1 gallery uses upstream filenames and existing guide and internal-area IDs', () => {
  const guide = readJson<{ zones: GuideEntry[] }>('src/data/guide.json');
  const aliases = readJson<{areaToGuideId: Record<string,string>}>('src/data/internal-area-aliases.en.json');
  assert.equal(ZONE_LAYOUTS.length, 14);
  assert.equal(new Set(ZONE_LAYOUTS.map(z => z.id)).size, 14);
  const images = ZONE_LAYOUTS.flatMap(z => z.images);
  assert.equal(images.length,109);
  assert.equal(new Set(images).size,images.length);
  for (const z of ZONE_LAYOUTS) {
    const entry = guide.zones.find(g => g.id === z.id);
    assert.ok(entry,z.id);
    assert.equal(entry.act,1);
    assert.deepEqual(z.title,[entry.zone_ru,entry.zone_en]);
    assert.equal(aliases.areaToGuideId[z.areaId],z.id);
    assert.ok(z.images.length);
    for (const file of z.images) {
      assert.ok(file.startsWith(z.areaId+' '));
      assert.match(file,/^g1_\d+(?:_\d+)? [0-9x_]+\.jpg$/);
      assert.equal(layoutImageUrl(file),LAYOUT_IMAGE_ROOT+encodeURIComponent(file));
    }
  }
  assert.equal(findZoneLayout('a1_freythorn')?.images.length,2);
  assert.equal(findZoneLayout('a1_clearfell_encampment'),undefined);
  assert.equal(findZoneLayout('unknown'),undefined);
  assert.equal(findZoneLayout(null),undefined);
  assert.throws(() => layoutImageUrl('../evil.jpg'));
  assert.throws(() => layoutImageUrl('https://example.com/1.jpg'));
});

test('layout snapshot contains only current gameplay zone and UI preferences', () => {
  const config: Pick<AppConfig, 'appLanguage' | 'theme' | 'campaignProfile' | 'devPanelEnabled'> = { appLanguage: 'en', theme: 'classic', campaignProfile: 'legacy-0.5', devPanelEnabled: false };
  const zone: CurrentZoneState = { rawZoneName: 'Grelwood', guide: { id: 'a1_grelwood', zone_en: 'Grelwood', zone_ru: 'Грельвуд' } as GuideEntry, sceneKind: 'gameplay', actHint: 1 };
  assert.deepEqual(buildZoneLayoutSnapshot(config, zone, .8), { language:'en', theme:'classic', profile:'legacy-0.5', zoneId:'a1_grelwood', zoneName:'Grelwood', opacity:.8, debugEnabled:false });
  assert.equal(buildZoneLayoutSnapshot({...config,appLanguage:'ru'}, zone, 1).zoneName, 'Грельвуд');
  for (const sceneKind of ['town','login','inactive','unknown'] as const) assert.equal(buildZoneLayoutSnapshot(config, {...zone,sceneKind}, 1).zoneId,null);
});

test('layout window geometry is clamped and opacity rejects invalid inputs', () => {
  const area = {x:-1920,y:0,width:1920,height:1040};
  assert.deepEqual(normalizeLayoutBounds({x:2000,y:-100,width:9000,height:1},area),{x:-1920,y:0,width:1920,height:280});
  assert.equal(normalizeLayoutOpacity(.01),.45);
  assert.equal(normalizeLayoutOpacity(3),1);
  for (const v of [NaN,Infinity,'0.8',null]) assert.equal(normalizeLayoutOpacity(v),null);
});

test('layout renderer cannot invoke full snapshot or mutate game state', async () => {
  resetElectronMockState();
  const instance = createTestAppInstance() as any;
  const { BrowserWindow } = require('electron');
  instance.zoneLayoutWindow = new BrowserWindow();
  instance.registerIpc();
  const event = mockIpcEvent(instance.zoneLayoutWindow, 'zone-layout');
  await assert.rejects(invokeIpcHandlerWithEvent('app:get-snapshot', event), /IPC request denied/);
  await assert.rejects(invokeIpcHandlerWithEvent('app:update-settings', event, {}), /IPC request denied/);
  await assert.rejects(invokeIpcHandlerWithEvent('app:toggle-zone-layout', event), /IPC request denied/);
  assert.ok(await invokeIpcHandlerWithEvent('app:get-zone-layout', event));
  assert.equal(await invokeIpcHandlerWithEvent('app:set-zone-layout-opacity', event, 'invalid'),false);
});

test('zone layout is a separate renderer entrypoint and uses event snapshots, not polling or timer ticks', () => {
  assert.match(readText('vite.config.ts'), /'zone-layout': resolve\(__dirname, 'zone-layout.html'\)/);
  const source = readText('src/renderer/pages/ZoneLayoutPage.tsx');
  assert.match(source, /onZoneLayoutChanged/);
  assert.match(source, /settings && debugEnabled && <select/);
  assert.match(source, /if \(!s.debugEnabled\) setPreview/);
  assert.match(readText('src/main/zone-layout-window.ts'), /frame: false, resizable: true/);
  assert.match(readText('src/renderer/pages/zone-layout.css'), /-webkit-app-region:drag/);
  assert.doesNotMatch(source, /setInterval|onTimerVisualTick|getSnapshot\(/);
  assert.match(source, /<img key=/);
  assert.match(source, /layoutImageUrl\(filename\)/);
  assert.doesNotMatch(source, /<svg|<ol|layout\.hints|layout\.sources/);
  const html = readText('zone-layout.html');
  assert.match(html, /src="\/src\/renderer\/zone-layout-entry\.tsx"/);
  assert.match(readText('src/renderer/zone-layout-entry.tsx'), /createRoot\(root\)\.render/);
  assert.match(readText('scripts/check-renderer-source-modules.cjs'), /src\/renderer\/zone-layout-entry\.tsx/);
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  assert.match(html, /script-src 'self' 'unsafe-inline'/);
  assert.match(html, /connect-src 'self' http:\/\/127\.0\.0\.1:5173 ws:\/\/127\.0\.0\.1:5173/);
  assert.doesNotMatch(html, /unsafe-eval/);
  assert.ok(html.includes(`img-src 'self' ${LAYOUT_IMAGE_ROOT};`));
  assert.doesNotMatch(readText('overlay.html'), /raw\.githubusercontent\.com/);
});

test('layout broadcasts only changes while visible, independent of timer snapshots', () => {
  const { broadcastZoneLayout } = require('../src/main/zone-layout-window') as typeof import('../src/main/zone-layout-window');
  const sent: unknown[] = [];
  let visible = true;
  const host = {
    config: { appLanguage: 'ru', theme: 'classic', campaignProfile: 'legacy-0.5' },
    currentZone: { sceneKind: 'gameplay', guide: { id: 'a1_grelwood', zone_ru: 'Грельвуд', zone_en: 'Grelwood' } },
    zoneLayoutWindow: { isDestroyed: () => false, isVisible: () => visible, webContents: {
      isDestroyed: () => false, isLoading: () => false, send: (_channel: string, data: unknown) => sent.push(data)
    }}
  } as any;
  broadcastZoneLayout(host); broadcastZoneLayout(host);
  assert.equal(sent.length,1);
  visible = false; host.currentZone.sceneKind = 'town'; broadcastZoneLayout(host);
  assert.equal(sent.length,1);
  visible = true; broadcastZoneLayout(host);
  assert.equal(sent.length,2);
  assert.equal((sent[1] as { zoneId: string | null }).zoneId,null);
});

test('manual preview is ignored outside diagnostics, including when disabled mid-preview', () => {
  const config = { appLanguage: 'ru', theme: 'classic', campaignProfile: 'legacy-0.5', devPanelEnabled: false } as const;
  const zone = { sceneKind: 'gameplay', guide: { id: 'a1_grelwood', zone_ru: 'Грельвуд', zone_en: 'Grelwood' } } as CurrentZoneState;
  const live = buildZoneLayoutSnapshot(config, zone, 1);
  const debug = buildZoneLayoutSnapshot({...config, devPanelEnabled: true}, zone, 1);
  assert.equal(resolveLayoutZoneId(live, 'a1_freythorn'), 'a1_grelwood');
  assert.equal(resolveLayoutZoneId(debug, 'a1_freythorn'), 'a1_freythorn');
  assert.equal(resolveLayoutZoneId(debug, ''), 'a1_grelwood');
  assert.equal(resolveLayoutZoneId(null, 'a1_freythorn'), null);
  assert.equal(resolveLayoutZoneId({...live, zoneId: null}, 'a1_freythorn'), null);
});

test('compact defaults and one-time legacy migration preserve intentional later resizing', () => {
  const area = {x:0,y:0,width:1920,height:1040};
  assert.deepEqual(normalizeLayoutBounds(undefined, area), {x:1536,y:40,width:360,height:460});
  const old = {x:110,y:80,width:790,height:770};
  assert.deepEqual(normalizeLayoutBounds(old, area, true), {x:110,y:80,width:360,height:460});
  assert.deepEqual(normalizeLayoutBounds(old, area), old);
  const small = {x:110,y:80,width:300,height:330};
  assert.deepEqual(normalizeLayoutBounds(small, area, true), small);
  assert.deepEqual(normalizeLayoutBounds(undefined, {x:0,y:0,width:200,height:240}), {x:0,y:0,width:200,height:240});
});

test('zone layout is non-activating from creation and still accepts mouse input', () => {
  const source = readText('src/main/zone-layout-window.ts');
  const constructor = source.slice(source.indexOf('const win = new BrowserWindow('), source.indexOf('host.zoneLayoutWindow = win;'));
  assert.match(constructor, /\bfocusable:\s*false\b/);
  assert.match(constructor, /\balwaysOnTop:\s*true\b/);
  assert.match(constructor, /\bshow:\s*false\b/);
  assert.match(source, /win\.showInactive\(\)/);
  assert.doesNotMatch(source, /\.focus\(|\.show\(|\.setFocusable\(true\)|\.setIgnoreMouseEvents\(/);
});


test('zone layout uses the main overlay z-order and raises itself without focus', () => {
  const source = readText('src/main/zone-layout-window.ts');
  const overlay = readText('src/main/app-window-controller.ts');
  assert.match(overlay, /setAlwaysOnTop\(true, 'screen-saver'\)/);
  assert.match(source, /win\.setAlwaysOnTop\(true, 'screen-saver'\);\s*win\.showInactive\(\);\s*win\.moveTop\(\);/);
  assert.match(source, /focusable:\s*false/);
  assert.doesNotMatch(source, /win\.focus\(|win\.show\(|win\.setFocusable\(true\)/);
});


test('zoomed layout hides both scrollbars and supports captured mouse panning without window drag', () => {
  const page = readText('src/renderer/pages/ZoneLayoutPage.tsx');
  const css = readText('src/renderer/pages/zone-layout.css');
  assert.match(css, /\.zl-viewport \{[^}]*overflow:hidden;[^}]*-webkit-app-region:no-drag/);
  assert.match(css, /\.zl-viewport\.zl-pannable \{[^}]*cursor:grab/);
  assert.match(css, /\.zl-viewport\.zl-panning \{[^}]*cursor:grabbing/);
  assert.match(page, /zoom > 100 && result === 'loaded'/);
  assert.match(page, /event.button !== 0/);
  assert.match(page, /el.setPointerCapture\(event.pointerId\)/);
  assert.match(page, /el.scrollLeft = start.left \+ start.x - event.clientX/);
  assert.match(page, /el.scrollTop = start.top \+ start.y - event.clientY/);
  assert.match(page, /onPointerUp=\{finishDrag\} onPointerCancel=\{finishDrag\} onLostPointerCapture=\{finishDrag\}/);
  assert.match(page, /releasePointerCapture/);
  assert.match(page, /zoom === 100 \? 0 : anchor.x/);
  assert.match(page, /zoom === 100 \? 0 : anchor.y/);
  assert.match(page, /draggable=\{false\}/);
});
