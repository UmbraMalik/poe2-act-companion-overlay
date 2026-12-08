import test from 'node:test';
import assert from 'node:assert/strict';
import { installScrollPerformance, isDecorativeScrollAnimation, SCROLL_IDLE_MS } from '../src/renderer/scroll-performance';
import { readText } from './test-utils';

function makeAnimation(name: string, iterations = Infinity, initial: AnimationPlayState = 'running') {
  let state = initial;
  let pauses = 0;
  let plays = 0;
  const animation = {
    animationName: name,
    get playState() { return state; },
    effect: { getTiming: () => ({ iterations }) },
    pause: () => { state = 'paused'; pauses++; },
    play: () => { state = 'running'; plays++; }
  } as unknown as Animation;
  return { animation, counts: () => [pauses, plays], cancel: () => { state = 'idle'; } };
}

function fixture(animations: Animation[]) {
  const listeners = new Map<string, () => void>();
  const frames = new Map<number, () => void>();
  const timers = new Map<number, () => void>();
  let nextId = 0;
  let scans = 0;
  const doc = {
    hidden: false,
    getAnimations: () => { scans++; return animations; },
    defaultView: {
      requestAnimationFrame: (fn: () => void) => { const id = ++nextId; frames.set(id, fn); return id; },
      cancelAnimationFrame: (id: number) => { frames.delete(id); },
      setTimeout: (fn: () => void, delay: number) => { assert.equal(delay, SCROLL_IDLE_MS); const id = ++nextId; timers.set(id, fn); return id; },
      clearTimeout: (id: number) => { timers.delete(id); }
    },
    addEventListener: (name: string, fn: () => void) => { listeners.set(name, fn); },
    removeEventListener: (name: string) => { listeners.delete(name); }
  };
  const dispose = installScrollPerformance(doc as unknown as Document);
  const flush = (queue: Map<number, () => void>) => { const pending = [...queue.values()]; queue.clear(); pending.forEach(fn => fn()); };
  return { doc, dispose, listeners, frames, timers, scans: () => scans, scroll: () => listeners.get('scroll')?.(), frame: () => flush(frames), idle: () => flush(timers) };
}

test('scroll pauses decorative infinite animations only, not clicks, progress or pre-paused effects', () => {
  for (const [name, iterations, state, expected] of [
    ['poe2-ambient-edge-orbit', Infinity, 'running', true],
    ['poe2-ambient-edge-orbit-composited', Infinity, 'running', true],
    ['poe2-dark-fx-field-sweep', Infinity, 'running', true],
    ['poe2-ambient-route-focus-flash', 1, 'running', false],
    ['poe2-click-feedback-burst', 1, 'running', false],
    ['poe2-ambient-progress-energy', Infinity, 'running', false],
    ['poe2-ambient-edge-orbit', Infinity, 'paused', false]
  ] as const) assert.equal(isDecorativeScrollAnimation(makeAnimation(name, iterations, state).animation), expected, name);
});

test('scroll bursts coalesce animation scans and restore only animations paused by the guard', () => {
  const glow = makeAnimation('poe2-ambient-edge-orbit');
  const cancelled = makeAnimation('poe2-dark-fx-field-sweep');
  const click = makeAnimation('poe2-click-feedback-burst', 1);
  const alreadyPaused = makeAnimation('poe2-ambient-edge-breathe', Infinity, 'paused');
  const f = fixture([glow.animation, cancelled.animation, click.animation, alreadyPaused.animation]);
  f.scroll(); f.scroll(); f.scroll();
  assert.equal(f.frames.size, 1); assert.equal(f.timers.size, 1); assert.equal(f.scans(), 0);
  f.frame(); f.scroll(); f.scroll();
  assert.equal(f.scans(), 1); assert.equal(f.frames.size, 0);
  assert.deepEqual(glow.counts(), [1, 0]);
  cancelled.cancel(); f.idle();
  assert.deepEqual(glow.counts(), [1, 1]);
  assert.deepEqual(cancelled.counts(), [1, 0]);
  assert.deepEqual(click.counts(), [0, 0]);
  assert.deepEqual(alreadyPaused.counts(), [0, 0]);
  f.scroll(); f.frame(); assert.equal(f.scans(), 2);
  f.doc.hidden = true; f.listeners.get('visibilitychange')?.();
  assert.deepEqual(glow.counts(), [2, 2]);
  f.dispose(); assert.equal(f.listeners.size, 0); assert.equal(f.timers.size, 0);
});

test('settings navigation batches scroll measurements and route jumps use native immediate scrolling', () => {
  const nav = readText('src/renderer/settings/SettingsQuickNav.tsx');
  assert.match(nav, /if \(frame === null\) frame = window.requestAnimationFrame\(updateActiveSection\)/);
  assert.match(nav, /cancelAnimationFrame\(frame\)/);
  assert.match(nav, /behavior: 'auto'/);
  assert.match(readText('src/renderer/pages/CompanionPage.tsx'), /scrollIntoView\(\{ block: 'nearest', behavior: 'auto' \}\)/);
  assert.doesNotMatch(readText('src/renderer/styles/35-dark-fantasy-theme.css'), /scroll-behavior:\s*smooth/);
  assert.match(readText('src/renderer/main.tsx'), /installScrollPerformance\(document\)/);
});
