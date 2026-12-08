import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './test-utils';

test('first-run wizard constrains its shell and navigation to the native viewport', () => {
  const css = readText('src/renderer/styles/36-companion-cohesion.css');
  const shell = css.match(/\.overlay-page\.overlay-page-setup \.overlay-shell\.overlay-setup-shell\s*\{([^}]+)\}/)?.[1] ?? '';
  const wizard = css.match(/\.overlay-setup-wizard\s*\{([^}]+)\}/)?.[1] ?? '';
  const body = css.match(/\.overlay-setup-wizard-body\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(shell, /max-height:\s*100vh\s*!important/);
  assert.match(wizard, /min-height:\s*min\(470px, max\(0px, calc\(100vh - 14px\)\)\)/);
  assert.match(wizard, /max-height:\s*max\(0px, calc\(100vh - 14px\)\)/);
  assert.match(wizard, /grid-template-rows:\s*auto auto minmax\(0, 1fr\) auto/);
  assert.match(css, /@media\s*\(max-width:\s*360px\)\s*\{\s*\.overlay-setup-wizard\s*\{\s*min-height:\s*min\(455px, max\(0px, calc\(100vh - 14px\)\)\)/);
  assert.match(body, /min-height:\s*0/);
  assert.match(body, /overflow-y:\s*auto/);
});
