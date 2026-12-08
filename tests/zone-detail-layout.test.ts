import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './test-utils';

test('current-zone details use aligned two-column rows with a single-column fallback', () => {
  const css = readText('src/renderer/styles/53-companion-now-polish.css');
  assert.match(css, /\.zone-detail-primary-grid,\s*[^{]+\.zone-detail-reward-stack,\s*[^{]+\.zone-detail-advice-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,1fr\);[^}]*align-items:\s*stretch/);
  assert.match(css, /\.zone-detail-reward-stack\s*\{[^}]*align-content:\s*stretch;[^}]*grid-auto-rows:\s*auto/);
  assert.match(css, /@container now-hub \(min-width: 590px\)\s*\{\s*[^{}]+\.zone-detail-primary-grid\.has-rewards,\s*[^{}]+\.zone-detail-advice-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.zone-detail-advice-grid > \.zone-detail-card:last-child:nth-child\(odd\)\s*\{[^}]*grid-column:\s*1 \/ -1/);
  assert.doesNotMatch(css, /\.zone-detail-advice-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/);
  assert.match(css, /\.zone-detail-card\s*\{[^}]*align-content:\s*start/);
});
