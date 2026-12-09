import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

// Move settings independently of the overlay and resize grips.
// Absolute screen deltas avoid accumulating motion as the window follows the pointer.
export function useSettingsWindowDrag() {
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const api = window.poe2Overlay;
    if (!api?.moveSettingsWindow || event.button !== 0 || !event.isPrimary ||
        !(event.target instanceof Element) ||
        event.target.closest('button, a, input, select, textarea, label, [role="button"], .no-drag') ||
        document.body.classList.contains('settings-window-resizing')) return;

    cleanupRef.current?.();
    const header = event.currentTarget;
    const pointerId = event.pointerId;
    const startX = window.screenX;
    const startY = window.screenY;
    const pointerX = event.screenX;
    const pointerY = event.screenY;
    let next: { x: number; y: number } | null = null;
    let frame: number | null = null;
    let inFlight = false;
    let ended = false;
    let cancelled = false;

    event.preventDefault();
    event.stopPropagation();
    try { header.setPointerCapture(pointerId); } catch { return; }
    document.body.classList.add('settings-window-dragging');

    const flush = () => {
      frame = null;
      if (inFlight || !next || cancelled) return;
      const position = next;
      next = null;
      inFlight = true;
      void api.moveSettingsWindow(position.x, position.y).catch(() => {
        stop(true);
      }).finally(() => {
        inFlight = false;
        if (next && !cancelled) {
          if (ended) flush();
          else schedule();
        } else if (ended && cleanupRef.current === cleanup) {
          cleanupRef.current = null;
        }
      });
    };
    const schedule = () => {
      if (frame === null && !inFlight && next && !cancelled) frame = window.requestAnimationFrame(flush);
    };
    const queue = (move: PointerEvent) => {
      next = { x: startX + move.screenX - pointerX, y: startY + move.screenY - pointerY };
      schedule();
    };
    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId || ended) return;
      if (move.buttons === 0) { stop(true); return; }
      move.preventDefault();
      queue(move);
    };
    const onUp = (up: PointerEvent) => {
      if (up.pointerId !== pointerId || ended) return;
      queue(up);
      stop(false);
    };
    const onCancel = (cancel: PointerEvent) => {
      if (cancel.pointerId === pointerId) stop(true);
    };
    const onBlur = () => stop(true);
    const cleanup = () => stop(true);
    function stop(cancel: boolean) {
      if (cancel) { cancelled = true; next = null; }
      if (ended) return;
      ended = true;
      if (frame !== null) { window.cancelAnimationFrame(frame); frame = null; }
      header.removeEventListener('pointermove', onMove);
      header.removeEventListener('pointerup', onUp);
      header.removeEventListener('pointercancel', onCancel);
      header.removeEventListener('lostpointercapture', onCancel);
      window.removeEventListener('blur', onBlur);
      if (header.hasPointerCapture(pointerId)) header.releasePointerCapture(pointerId);
      document.body.classList.remove('settings-window-dragging');
      if (!cancel) flush();
      if (!inFlight && cleanupRef.current === cleanup) cleanupRef.current = null;
    }
    cleanupRef.current = cleanup;
    header.addEventListener('pointermove', onMove);
    header.addEventListener('pointerup', onUp);
    header.addEventListener('pointercancel', onCancel);
    header.addEventListener('lostpointercapture', onCancel);
    window.addEventListener('blur', onBlur);
  };

  return { onPointerDown };
}
