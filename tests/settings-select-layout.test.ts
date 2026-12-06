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


test('shared select positions its portal via Floating UI and stays hidden until positioned', () => {
  const source = readText('src/renderer/settings/SettingsSelect.tsx');
  assert.match(source, /from '@floating-ui\/react-dom'/);
  assert.match(source, /strategy: 'fixed'/);
  assert.match(source, /whileElementsMounted: autoUpdate/);
  assert.match(source, /offset\(8\)[\s\S]*flip\([\s\S]*shift\([\s\S]*size\(/);
  assert.match(source, /hide\(\{ strategy: 'referenceHidden' \}\)/);
  assert.match(source, /visibility: menuVisible \? 'visible' : 'hidden'/);
  assert.doesNotMatch(source, /getBoundingClientRect\(/);
});

test('Motion entrance is finite, respects reduced motion and is keyed to tab/menu rather than timer updates', () => {
  const motion = readText('src/renderer/use-entrance-motion.ts');
  const companion = readText('src/renderer/pages/CompanionPage.tsx');
  const select = readText('src/renderer/settings/SettingsSelect.tsx');
  assert.match(motion, /from 'motion\/mini'/);
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /animation\.cancel\(\)/);
  assert.match(motion, /\[enabled, entranceKey, fromOpacity\]/);
  assert.match(companion, /useEntranceMotion\([\s\S]*?visualFxIntensity !== 'off'\),\s*activeTab/);
  assert.match(select, /useEntranceMotion\(menuVisible && !settingsRoot\?\.classList\.contains\('fx-off'\)/);
  assert.doesNotMatch(readText('src/renderer/styles/35-dark-fantasy-theme.css'), /poe2-select-menu-enter/);
});


test('collapsed companion hints use a single anchored body portal and retain accessible button labels', () => {
  const source = readText('src/renderer/CompanionNavigation.tsx');
  assert.match(source, /elements: \{ reference: anchor \}/);
  assert.match(source, /placement: 'right'/);
  assert.match(source, /whileElementsMounted: autoUpdate/);
  assert.match(source, /collapsed && hint && <CollapsedSidebarHint/);
  assert.match(source, /aria-label=\{`\$\{tabLabels\[tab\]\}/);
  assert.match(source, /event.key === 'Escape'/);
});
