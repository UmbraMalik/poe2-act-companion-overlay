import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZoneLayoutSnapshot, normalizeLayoutBounds, normalizeLayoutOpacity } from '../src/shared/zone-layout';
import { findZoneLayout, ZONE_LAYOUTS } from '../src/renderer/zone-layout-data';
import { readJson, readText } from './helpers/loadJson';
import type { AppConfig, CurrentZoneState, GuideEntry } from '../src/shared/types';
import { installElectronMock, mockIpcEvent, invokeIpcHandlerWithEvent, resetElectronMockState } from './helpers/electron-mock';
import { createTestAppInstance } from './helpers/zoneTestUtils';
installElectronMock();

test('layout has all Act 1 zone IDs and valid schematic edges with bilingual labels', () => {
  const guide = readJson<{ zones: GuideEntry[] }>('src/data/guide.json');
  assert.deepEqual(ZONE_LAYOUTS.map(z => z.id), guide.zones.filter(g => g.act === 1).map(g => g.id));
  assert.equal(new Set(ZONE_LAYOUTS.map(z => z.id)).size, ZONE_LAYOUTS.length);
  for (const z of ZONE_LAYOUTS) {
    assert.ok(guide.zones.some(g => g.id === z.id), z.id);
    assert.ok(z.hints.length && z.sources.length);
    assert.equal(new Set(z.variants.map(v => v.id)).size, z.variants.length);
    for (const v of z.variants) {
      assert.ok(v.nodes.every(n => n.x >= 0 && n.x <= 320 && n.y >= 0 && n.y <= 250 && n.label.every(Boolean)));
      assert.ok(v.edges.every(([a,b]) => a !== b && Boolean(v.nodes[a]) && Boolean(v.nodes[b])));
    }
  }
  assert.equal(findZoneLayout('unknown'), undefined);
  assert.equal(findZoneLayout(null), undefined);
});

test('layout snapshot contains only current gameplay zone and UI preferences', () => {
  const config: Pick<AppConfig, 'appLanguage' | 'theme' | 'campaignProfile'> = { appLanguage: 'en', theme: 'classic', campaignProfile: 'legacy-0.5' };
  const zone: CurrentZoneState = { rawZoneName: 'Grelwood', guide: { id: 'a1_grelwood', zone_en: 'Grelwood', zone_ru: 'Грельвуд' } as GuideEntry, sceneKind: 'gameplay', actHint: 1 };
  assert.deepEqual(buildZoneLayoutSnapshot(config, zone, .8), { language:'en', theme:'classic', profile:'legacy-0.5', zoneId:'a1_grelwood', zoneName:'Grelwood', opacity:.8 });
  assert.equal(buildZoneLayoutSnapshot({...config,appLanguage:'ru'}, zone, 1).zoneName, 'Грельвуд');
  for (const sceneKind of ['town','login','inactive','unknown'] as const) assert.equal(buildZoneLayoutSnapshot(config, {...zone,sceneKind}, 1).zoneId,null);
});

test('layout window geometry is clamped and opacity rejects invalid inputs', () => {
  const area = {x:-1920,y:0,width:1920,height:1040};
  assert.deepEqual(normalizeLayoutBounds({x:2000,y:-100,width:9000,height:1},area),{x:-1920,y:0,width:1920,height:320});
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

test('zone layout is a separate lazy entrypoint and uses event snapshots, not polling or timer ticks', () => {
  assert.match(readText('vite.config.ts'), /'zone-layout': resolve\(__dirname, 'zone-layout.html'\)/);
  const source = readText('src/renderer/pages/ZoneLayoutPage.tsx');
  assert.match(source, /onZoneLayoutChanged/);
  assert.doesNotMatch(source, /setInterval|onTimerVisualTick|getSnapshot\(/);
  assert.match(source, /Unknown — use landmarks/);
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
