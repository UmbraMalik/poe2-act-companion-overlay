// Absolute children are positioned relative to the button's padding box,
// while pointer coordinates and DOMRect are in viewport space.
function axisPosition(pointer: number, start: number, size: number, layoutSize: number, border: number, innerSize: number): number {
  if (size <= 0 || layoutSize <= 0 || innerSize <= 0) return 50;
  const local = (pointer - start) * layoutSize / size - border;
  return Math.min(100, Math.max(0, local / innerSize * 100));
}

export function getClickFeedbackPosition(target: HTMLElement, event: Pick<PointerEvent, 'clientX' | 'clientY'>): { x: number; y: number } {
  const rect = target.getBoundingClientRect();
  return {
    x: axisPosition(event.clientX, rect.left, rect.width, target.offsetWidth, target.clientLeft, target.clientWidth),
    y: axisPosition(event.clientY, rect.top, rect.height, target.offsetHeight, target.clientTop, target.clientHeight)
  };
}
