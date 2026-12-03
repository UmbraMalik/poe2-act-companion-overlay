import test from 'node:test';
import assert from 'node:assert/strict';
import { getAutoscrollSpeed, installMiddleMouseAutoscroll } from '../src/renderer/middle-mouse-autoscroll';

function fixture() {
  class FakeElement {
    parentElement: FakeElement | null = null;
    scrollHeight = 100;
    clientHeight = 100;
    isConnected = true;
    overflowY = 'visible';
    scrollTop = 0;
    excluded = false;
    tab: FakeElement | null = null;
    style = { cssText: '' };
    textContent = '';
    closest(selector: string) { return selector === '.companion-tab-body' ? this.tab : this.excluded ? this : null; }
    setAttribute() {}
    remove() { this.isConnected = false; }
    appendChild(node: FakeElement) { markers.push(node); }
    scrollBy(options: ScrollToOptions) {
      assert.equal(options.behavior, 'instant');
      this.scrollTop = Math.min(this.scrollHeight - this.clientHeight, Math.max(0, this.scrollTop + (options.top ?? 0)));
    }
  }
  const markers: FakeElement[] = [];
  const listeners = new Map<string, (event: any) => void>();
  const viewListeners = new Map<string, () => void>();
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  const body = new FakeElement();
  const tab = new FakeElement();
  const scroll = new FakeElement();
  scroll.parentElement = body;
  scroll.tab = tab;
  scroll.overflowY = 'auto';
  scroll.scrollHeight = 3000;
  scroll.scrollTop = 1000;
  const child = new FakeElement();
  child.parentElement = scroll;
  child.tab = tab;
  const view = {
    Element: FakeElement, HTMLElement: FakeElement,
    getComputedStyle: (node: FakeElement) => ({ overflowY: node.overflowY }),
    requestAnimationFrame: (fn: FrameRequestCallback) => { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    addEventListener: (name: string, fn: () => void) => viewListeners.set(name, fn),
    removeEventListener: (name: string) => viewListeners.delete(name)
  };
  const doc = {
    body, scrollingElement: body, hidden: false, defaultView: view,
    createElement: () => new FakeElement(),
    addEventListener: (name: string, fn: (event: any) => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name)
  };
  const dispose = installMiddleMouseAutoscroll(doc as unknown as Document);
  const emit = (name: string, options: Record<string, unknown> = {}) => {
    let prevented = false;
    listeners.get(name)?.({ target: child, button: 1, clientX: 50, clientY: 100, preventDefault: () => { prevented = true; }, ...options });
    return prevented;
  };
  const frame = (time: number) => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach(fn => fn(time));
  };
  return { doc, scroll, child, tab, body, frames, markers, listeners, viewListeners, emit, frame, dispose };
}

test('middle mouse speed has a dead zone, signed direction and a bounded maximum', () => {
  assert.equal(getAutoscrollSpeed(0), 0);
  assert.equal(getAutoscrollSpeed(10), 0);
  assert.equal(Math.abs(getAutoscrollSpeed(-10)), 0);
  assert.equal(getAutoscrollSpeed(110), 800);
  assert.equal(getAutoscrollSpeed(-110), -800);
  assert.equal(getAutoscrollSpeed(10000), 1500);
});

test('middle click toggles one frame loop, scrolls both ways and suppresses native activation and auxclick', () => {
  const f = fixture();
  assert.equal(f.emit('mousedown'), true);
  assert.equal(f.emit('auxclick'), true);
  assert.equal(f.frames.size, 1);
  f.frame(0); f.frame(16);
  assert.equal(f.scroll.scrollTop, 1000);
  f.emit('mousemove', { clientY: 210 });
  f.frame(32); f.frame(48);
  assert.equal(f.scroll.scrollTop, 1025);
  f.emit('mousemove', { clientY: -10 });
  f.frame(64); f.frame(80);
  assert.equal(f.scroll.scrollTop, 1000);
  assert.equal(f.emit('mousedown', { target: f.body }), true);
  assert.equal(f.emit('auxclick'), true);
  assert.equal(f.frames.size, 0);
  assert.equal(f.markers[0].isConnected, false);
  f.frame(1000);
  assert.equal(f.scroll.scrollTop, 1000);
  assert.equal(f.emit('mousedown'), true);
  assert.equal(f.frames.size, 1);
  f.dispose();
  assert.equal(f.frames.size, 0);
  assert.equal(f.listeners.size, 0);
  assert.equal(f.viewListeners.size, 0);
});

test('autoscroll stops on normal input, focus loss, hidden window or removed tab/container', () => {
  for (const cancel of [
    (f: ReturnType<typeof fixture>) => { assert.equal(f.emit('mousedown', { button: 0 }), false); },
    (f: ReturnType<typeof fixture>) => { assert.equal(f.emit('wheel'), false); },
    (f: ReturnType<typeof fixture>) => f.emit('keydown', { key: 'Escape' }),
    (f: ReturnType<typeof fixture>) => f.emit('mouseout', { relatedTarget: null }),
    (f: ReturnType<typeof fixture>) => f.viewListeners.get('blur')?.(),
    (f: ReturnType<typeof fixture>) => f.viewListeners.get('pagehide')?.(),
    (f: ReturnType<typeof fixture>) => { f.doc.hidden = true; f.emit('visibilitychange'); },
    (f: ReturnType<typeof fixture>) => { f.tab.isConnected = false; f.frame(16); },
    (f: ReturnType<typeof fixture>) => { f.scroll.isConnected = false; f.frame(16); }
  ]) {
    const f = fixture();
    f.emit('mousedown'); f.emit('mousemove', { clientY: 250 }); f.frame(0);
    cancel(f);
    assert.equal(f.frames.size, 0);
    assert.equal(f.markers[0].isConnected, false);
    f.frame(100);
    assert.equal(f.scroll.scrollTop, 1000);
    f.dispose();
  }
});

test('excluded controls, non-scrollable content and ordinary mouse clicks retain native handling', () => {
  const f = fixture();
  f.child.excluded = true;
  assert.equal(f.emit('mousedown'), false);
  assert.equal(f.emit('auxclick'), false);
  f.child.excluded = false;
  assert.equal(f.emit('mousedown', { target: f.body }), false);
  assert.equal(f.emit('mousedown', { button: 0 }), false);
  assert.equal(f.frames.size, 0);
  f.dispose();
});

test('a long frame stall cannot produce a large catch-up scroll jump', () => {
  const f = fixture();
  f.emit('mousedown'); f.emit('mousemove', { clientY: 10000 }); f.frame(0); f.frame(2000);
  assert.equal(f.scroll.scrollTop, 1048);
  f.dispose();
});
