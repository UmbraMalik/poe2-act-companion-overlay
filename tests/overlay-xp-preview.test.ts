import test from 'node:test';
import assert from 'node:assert/strict';
import { getPreviewSnapshot } from '../src/renderer/preview-snapshot';
import { getCampaignXpStatus } from '../src/renderer/companion-helpers';

function demo(query: string) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { search: query } } });
  try { return getPreviewSnapshot(); }
  finally {
    if (old) Object.defineProperty(globalThis, 'window', old);
    else Reflect.deleteProperty(globalThis, 'window');
  }
}

test('XP demonstration is confined to the explicit embedded preview', () => {
  const query = '?preview=1&zoneId=a1_grelwood&level=3';
  for (const suffix of ['', '&previewEvent=xp', '&embeddedPreview=1&previewEvent=bonus']) {
    assert.equal(demo(query + suffix).currentZone.areaLevel, null);
  }
  const snapshot = demo(query + '&embeddedPreview=1&previewEvent=xp');
  assert.equal(snapshot.currentZone.areaLevel, 11);
  assert.equal(getCampaignXpStatus(snapshot, 'ru')?.penalty, true);
});
