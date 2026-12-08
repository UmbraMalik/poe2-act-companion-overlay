import test from 'node:test';
import assert from 'node:assert/strict';
import { getClickFeedbackPosition } from '../src/renderer/click-feedback';
import { readText } from './test-utils';

function target(scale: number): HTMLElement {
  return {
    getBoundingClientRect: () => ({ left: 20, top: 40, width: 200 * scale, height: 60 * scale }),
    offsetWidth: 200, offsetHeight: 60, clientLeft: 2, clientTop: 2, clientWidth: 196, clientHeight: 56
  } as unknown as HTMLElement;
}

test('click feedback uses the local padding box at different visual scales', () => {
  for (const scale of [0.7, 1, 1.25, 1.5]) {
    const position = getClickFeedbackPosition(target(scale), {
      clientX: 20 + (2 + 196 * 0.23) * scale,
      clientY: 40 + (2 + 56 * 0.17) * scale
    });
    assert.ok(Math.abs(position.x - 23) < 0.00001);
    assert.ok(Math.abs(position.y - 17) < 0.00001);
  }
});

test('click feedback clamps clicks on borders and safely handles a hidden button', () => {
  assert.deepEqual(getClickFeedbackPosition(target(1), { clientX: 20, clientY: 100 }), { x: 0, y: 100 });
  assert.deepEqual(getClickFeedbackPosition(target(0), { clientX: 20, clientY: 40 }), { x: 50, y: 50 });
});

test('the pointer burst keeps its own centered animation instead of the child glyph animation', () => {
  const css = readText('src/renderer/styles/33-click-feedback.css');
  const glyphRules = css.match(/[^{}]+\{[^{}]*animation:\s*poe2-click-feedback-glyph-pop[^{}]*\}/g) ?? [];
  assert.equal(glyphRules.length, 1);
  const selectors = glyphRules[0].split('{')[0].split(',').filter((selector: string) => />\s*span/.test(selector));
  assert.equal(selectors.length, 5);
  for (const selector of selectors) assert.match(selector, /span:not\(\.click-feedback-burst\)/);
  assert.match(css, /@keyframes poe2-click-feedback-burst\s*\{[\s\S]*?transform:\s*translate\(-50%, -50%\) scale\(/);
  const main = readText('src/renderer/main.tsx');
  assert.match(main, /getClickFeedbackPosition\(target, event\)/);
  assert.match(main, /'--click-x', `\$\{x\}%`/);
  assert.match(main, /'--click-y', `\$\{y\}%`/);
});
