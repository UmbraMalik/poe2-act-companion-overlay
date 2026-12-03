// Chromium's native middle-click autoscroll has no renderer-side lifecycle API.
// Own the gesture only in scrollable content; leave map and editable controls alone.
const EXCLUDED_TARGETS = 'a[href], input, textarea, select, [contenteditable]:not([contenteditable="false"]), .act-atlas-scroll, .interlude-atlas';
const DEAD_ZONE_PX = 10;
const MAX_SPEED_PX_PER_SECOND = 1500;

export function getAutoscrollSpeed(distance: number): number {
  const offset = Math.abs(distance) - DEAD_ZONE_PX;
  return offset <= 0 ? 0 : Math.sign(distance) * Math.min(MAX_SPEED_PX_PER_SECOND, offset * 8);
}

export function installMiddleMouseAutoscroll(doc: Document): () => void {
  const view = doc.defaultView;
  if (!view) return () => {};

  let active: {
    target: HTMLElement;
    tab: Element | null;
    marker: HTMLElement;
    originY: number;
    mouseY: number;
    lastTime: number | null;
    remainder: number;
  } | null = null;
  let frame: number | null = null;
  let suppressMiddleClick = false;

  const findTarget = (event: MouseEvent): HTMLElement | null => {
    if (!(event.target instanceof view.Element) || event.target.closest(EXCLUDED_TARGETS)) return null;
    for (let node: Element | null = event.target; node; node = node.parentElement) {
      if (!(node instanceof view.HTMLElement) || node.scrollHeight <= node.clientHeight) continue;
      const { overflowY } = view.getComputedStyle(node);
      if (overflowY === 'auto' || overflowY === 'scroll' ||
          (node === doc.scrollingElement && overflowY === 'visible')) return node;
    }
    return null;
  };

  const stop = () => {
    if (frame !== null) view.cancelAnimationFrame(frame);
    frame = null;
    active?.marker.remove();
    active = null;
  };

  const tick = (time: number) => {
    frame = null;
    const current = active;
    if (!current) return;
    if (!current.target.isConnected || (current.tab && !current.tab.isConnected) || doc.hidden) {
      stop();
      return;
    }
    const speed = getAutoscrollSpeed(current.mouseY - current.originY);
    const elapsed = current.lastTime === null ? 0 : Math.max(0, Math.min(32, time - current.lastTime));
    current.lastTime = time;
    if (speed === 0) {
      current.remainder = 0;
    } else {
      if (Math.sign(current.remainder) !== Math.sign(speed)) current.remainder = 0;
      const distance = current.remainder + speed * elapsed / 1000;
      const pixels = Math.trunc(distance);
      current.remainder = distance - pixels;
      if (pixels !== 0) current.target.scrollBy({ top: pixels, behavior: 'instant' });
    }
    frame = view.requestAnimationFrame(tick);
  };

  const onMouseDown = (event: MouseEvent) => {
    if (event.button !== 1) {
      stop();
      return;
    }
    suppressMiddleClick = false;
    if (active) {
      event.preventDefault(); // Do not start native autoscroll on the stopping click.
      suppressMiddleClick = true;
      stop();
      return;
    }
    const target = findTarget(event);
    if (!target) return;
    event.preventDefault();
    suppressMiddleClick = true;

    const marker = doc.createElement('span');
    marker.setAttribute('aria-hidden', 'true');
    marker.textContent = '↕';
    marker.style.cssText = `position:fixed;left:${event.clientX}px;top:${event.clientY}px;transform:translate(-50%,-50%);z-index:2147483647;pointer-events:none;width:24px;height:24px;display:grid;place-items:center;border:1px solid #858585;border-radius:50%;background:#202124;color:#fff;font:16px sans-serif;`;
    doc.body.appendChild(marker);
    active = { target, tab: target.closest('.companion-tab-body') ?? (event.target as Element).closest('.companion-tab-body'), marker, originY: event.clientY, mouseY: event.clientY, lastTime: null, remainder: 0 };
    frame = view.requestAnimationFrame(tick);
  };
  const onMouseMove = (event: MouseEvent) => {
    if (active) active.mouseY = event.clientY;
  };
  const onAuxClick = (event: MouseEvent) => {
    if (event.button === 1 && suppressMiddleClick) {
      event.preventDefault();
      suppressMiddleClick = false;
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') stop();
  };
  const onVisibilityChange = () => { if (doc.hidden) stop(); };
  const onMouseOut = (event: MouseEvent) => { if (event.relatedTarget === null) stop(); };

  doc.addEventListener('mousedown', onMouseDown, { capture: true, passive: false });
  doc.addEventListener('mousemove', onMouseMove, { capture: true, passive: true });
  doc.addEventListener('auxclick', onAuxClick, { capture: true, passive: false });
  doc.addEventListener('wheel', stop, { capture: true, passive: true });
  doc.addEventListener('keydown', onKeyDown, true);
  doc.addEventListener('mouseout', onMouseOut, true);
  doc.addEventListener('visibilitychange', onVisibilityChange);
  view.addEventListener('blur', stop);
  view.addEventListener('pagehide', stop);
  return () => {
    stop();
    doc.removeEventListener('mousedown', onMouseDown, true);
    doc.removeEventListener('mousemove', onMouseMove, true);
    doc.removeEventListener('auxclick', onAuxClick, true);
    doc.removeEventListener('wheel', stop, true);
    doc.removeEventListener('keydown', onKeyDown, true);
    doc.removeEventListener('mouseout', onMouseOut, true);
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    view.removeEventListener('blur', stop);
    view.removeEventListener('pagehide', stop);
  };
}
