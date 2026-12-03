import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './test-utils';

test('language selectors share label, control and description rows on two-column layouts', () => {
  const css = readText('src/renderer/styles/12-localization-toggle.css');
  assert.match(css, /@media\s*\(min-width:\s*561px\)\s*\{\s*\.i18n-language-card > \.settings-grid\s*\{[^}]*grid-template-rows:\s*auto auto auto/);
  assert.match(css, /\.i18n-language-card > \.settings-grid > \.settings-field\s*\{[^}]*grid-row:\s*span 3;[^}]*grid-template-rows:\s*subgrid/);
});

test('shared select portal is not clipped by the rounded settings window shell', () => {
  const css = readText('src/renderer/styles/36-companion-cohesion.css');
  const portal = css.match(/\.settings-select-layer\.settings-page\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(portal, /clip-path:\s*none\s*!important/);
  assert.match(portal, /overflow:\s*visible\s*!important/);
  assert.match(css, /\.settings-page:not\(\.companion-page\)\s*\{[^}]*clip-path:\s*inset\(0 round 24px\)/);
});
