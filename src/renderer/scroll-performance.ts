// Suspend only decorative, infinite CSS animations while a user scrolls.
// Leave the browser's native wheel, trackpad and scrollbar handling untouched.
const DECORATIVE_ANIMATION = /^(?:poe2-ambient-(?!progress-energy$)|poe2-dark-fx-field-sweep$|poe2-route-current-|poe2-zone-title-shimmer$|poe2-overlay-section-|poe2-overlay-local-edge-glow$|poe2-guidance-route-pill$|poe2-feedback-(?:lock-active|soft-sheen|warning-glow)$)/;
export const SCROLL_IDLE_MS = 180;

export function isDecorativeScrollAnimation(animation: Animation): boolean {
  return 'animationName' in animation &&
    typeof animation.animationName === 'string' &&
    DECORATIVE_ANIMATION.test(animation.animationName) &&
    animation.effect?.getTiming().iterations === Infinity &&
    animation.playState === 'running';
}

export function installScrollPerformance(doc: Document): () => void {
  const view = doc.defaultView;
  if (!view || typeof doc.getAnimations !== 'function') return () => {};

  let idleTimer: number | null = null;
  let frame: number | null = null;
  const paused = new Set<Animation>();

  const resume = () => {
    if (idleTimer !== null) view.clearTimeout(idleTimer);
    if (frame !== null) view.cancelAnimationFrame(frame);
    idleTimer = null;
    frame = null;
    for (const animation of paused) {
      // Theme changes or unmounting may cancel an animation during scrolling.
      if (animation.playState === 'paused') animation.play();
    }
    paused.clear();
  };

  const onScroll = () => {
    if (idleTimer === null) {
      // One animation scan per scroll burst, not on every wheel/scroll event.
      frame = view.requestAnimationFrame(() => {
        frame = null;
        for (const animation of doc.getAnimations()) {
          if (!isDecorativeScrollAnimation(animation)) continue;
          animation.pause();
          paused.add(animation);
        }
      });
    } else {
      view.clearTimeout(idleTimer);
    }
    idleTimer = view.setTimeout(resume, SCROLL_IDLE_MS);
  };
  const onVisibilityChange = () => {
    if (doc.hidden) resume();
  };

  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  doc.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    doc.removeEventListener('scroll', onScroll, true);
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    resume();
  };
}
