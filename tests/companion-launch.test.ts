import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompanionLaunchLifecycle, getCompanionLaunchDuration, shouldMaskCompanionLaunch } from '../src/renderer/companion-launch-lifecycle';
import type { VisualFxIntensity } from '../src/shared/types';
import { readText } from './helpers/loadJson';

function setup(initial: VisualFxIntensity = 'normal') {
  let intensity = initial;
  let nextId = 0;
  let active: VisualFxIntensity | null = null;
  const timers = new Map<number, { callback: () => void; delay: number }>();
  const starts: VisualFxIntensity[] = [];
  const lifecycle = createCompanionLaunchLifecycle({
    getIntensity: () => intensity,
    onChange: value => { active = value; if (value) starts.push(value); },
    schedule: (callback, delay) => { const id = ++nextId; timers.set(id, { callback, delay }); return id; },
    clear: id => { timers.delete(id); }
  });
  return { lifecycle, timers, starts, active: () => active, setIntensity: (value: VisualFxIntensity) => { intensity = value; }, finish: () => { const entries = [...timers.values()]; timers.clear(); entries.forEach(entry => entry.callback()); } };
}

test('hidden preload never starts; native show starts one finite splash and duplicate show is ignored', () => {
  const f = setup();
  f.lifecycle.onVisibilityChanged(false);
  assert.equal(f.active(), null); assert.equal(f.timers.size, 0);
  f.lifecycle.onVisibilityChanged(true); f.lifecycle.onVisibilityChanged(true);
  assert.deepEqual(f.starts, ['normal']); assert.equal(f.timers.size, 1);
  assert.equal([...f.timers.values()][0].delay, 1800);
  f.finish(); assert.equal(f.active(), null);
  f.lifecycle.onVisibilityChanged(true); assert.equal(f.starts.length, 1);
});
test('hide cancels the old splash; reopen starts a new one and stale timeout cannot dismiss it', () => {
  const f = setup('rich');
  f.lifecycle.onVisibilityChanged(true);
  const stale = [...f.timers.values()][0].callback;
  f.lifecycle.onVisibilityChanged(false); assert.equal(f.active(), null); assert.equal(f.timers.size, 0);
  f.lifecycle.onVisibilityChanged(true); stale();
  assert.deepEqual(f.starts, ['rich', 'rich']); assert.equal(f.active(), 'rich');
  f.finish(); assert.equal(f.active(), null);
});
test('disabled effects do not start; enabling while open does not replay until the next opening', () => {
  const f = setup('off'); f.lifecycle.onVisibilityChanged(true);
  assert.equal(f.active(), null); assert.equal(f.timers.size, 0);
  f.setIntensity('subtle'); f.lifecycle.onVisibilityChanged(true);
  assert.equal(f.starts.length, 0);
  f.lifecycle.onVisibilityChanged(false); f.lifecycle.onVisibilityChanged(true);
  assert.equal(f.active(), 'subtle'); assert.equal([...f.timers.values()][0].delay, 900);
});
test('dismiss or cleanup cancels timers without restarting while still visible', () => {
  const f = setup(); f.lifecycle.onVisibilityChanged(true); f.lifecycle.cancel();
  assert.equal(f.active(), null); assert.equal(f.timers.size, 0);
  f.lifecycle.onVisibilityChanged(true); assert.equal(f.starts.length, 1);
  assert.equal(getCompanionLaunchDuration('rich'), 1800);
});
test('native visibility is cached before mount; splash is isolated and respects reduced motion', () => {
  const main = readText('src/main/app-window-controller.ts');
  const preload = readText('src/main/preload.ts');
  const splash = readText('src/renderer/CompanionLaunchSplash.tsx');
  const css = readText('src/renderer/styles/62-run-share.css');
  for (const event of ['show','hide','minimize','restore']) assert.ok(main.includes(`companionWindow.on('${event}', publishVisibility)`));
  assert.match(main, /companionWindow\.webContents\.on\('did-finish-load', publishVisibility\)/);
  assert.match(preload, /callback\(companionVisible\)/);
  assert.match(preload, /typeof visible !== 'boolean'/);
  assert.match(splash, /preference\.matches \? 'off'/);
  assert.match(splash, /unsubscribe\(\)/);
  assert.match(splash, /document\.body/);
  assert.match(css, /companion-launch-splash\s*\{[^}]*pointer-events:none/);
  assert.match(css, /prefers-reduced-motion:reduce\) \{ \.companion-launch-splash \{ display:none/);
  assert.match(readText('src/renderer/pages/CompanionPage.tsx'), /<CompanionLaunchSplash language=\{language\}/);
  assert.doesNotMatch(readText('src/renderer/pages/OverlayPage.tsx'), /CompanionLaunchSplash/);
});


test('cold opening keeps the content masked until native show starts the splash, then permits the fade', () => {
  const f = setup();
  assert.equal(shouldMaskCompanionLaunch(false, 'normal', false), true);
  f.lifecycle.onVisibilityChanged(false);
  assert.equal(f.active(), null);
  assert.equal(f.timers.size, 0);
  f.lifecycle.onVisibilityChanged(true);
  assert.equal(f.active(), 'normal');
  assert.equal(shouldMaskCompanionLaunch(true, 'normal', false), false);
  f.finish();
  assert.equal(f.active(), null);
  assert.equal(shouldMaskCompanionLaunch(true, 'normal', false), false);
  f.lifecycle.onVisibilityChanged(false);
  assert.equal(shouldMaskCompanionLaunch(false, 'normal', false), true);
});

test('startup mask is bypassed for disabled effects and reduced motion', () => {
  assert.equal(shouldMaskCompanionLaunch(false, 'off', false), false);
  assert.equal(shouldMaskCompanionLaunch(false, 'rich', true), false);
  assert.equal(shouldMaskCompanionLaunch(false, 'subtle', false), true);
});

test('Companion subscribes and releases the cold-start mask in layout effects before paint', () => {
  const splash = readText('src/renderer/CompanionLaunchSplash.tsx');
  const css = readText('src/renderer/styles/62-run-share.css');
  assert.match(splash, /useLayoutEffect\(\(\) => \{\s*const api = window\.poe2Overlay/);
  assert.match(splash, /lifecycle\.onVisibilityChanged\(visible\);\s*setNativeVisible\(visible\);/);
  assert.match(splash, /useLayoutEffect\(\(\) => \{\s*const hasNativeVisibility[\s\S]*?shouldMaskCompanionLaunch\(nativeVisible, intensity, reducedMotion\)/);
  assert.match(splash, /removeAttribute\('data-companion-launch-pending'\)/);
  assert.match(css, /body\[data-companion-launch-pending\] #root \{[^}]*visibility:hidden; opacity:0; pointer-events:none/);
});
