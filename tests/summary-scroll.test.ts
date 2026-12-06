import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './test-utils';

test('results cards allow native scroll chaining to the outer summary scroller', () => {
  const css = readText('src/renderer/styles/59-companion-results-polish.css');
  assert.match(css, /\.companion-page \.recap-dashboard \.summary-scroll-body \.companion-block\s*\{[^}]*overscroll-behavior:\s*auto/);
  const shell = readText('src/renderer/styles/02-settings-shell.css');
  assert.match(shell, /\.summary-scroll-body\s*\{[^}]*overflow-y:\s*auto/);
});
