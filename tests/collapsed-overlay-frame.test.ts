import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './test-utils';

test('collapsed overlay clipping and shell share a radius without changing the full overlay mask', () => {
  const chrome = readText('src/renderer/styles/09-overlay-chrome-controls.css');
  const collapsed = readText('src/renderer/styles/11-overlay-header-actions.css');
  assert.match(chrome, /\.overlay-page\s*\{[^}]*clip-path:\s*inset\(0 round 20px\)/);
  assert.match(collapsed, /\.overlay-page\.is-overlay-collapsed\s*\{[^}]*--overlay-collapsed-radius:\s*14px;[^}]*clip-path:\s*inset\(0 round var\(--overlay-collapsed-radius\)\)/);
  assert.match(collapsed, /\.overlay-page\.is-overlay-collapsed \.overlay-hud\.overlay-collapsed-shell\s*\{[^}]*border-radius:\s*var\(--overlay-collapsed-radius\)\s*!important/);
});
