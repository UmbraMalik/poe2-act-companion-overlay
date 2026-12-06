import { useLayoutEffect, useRef } from 'react';
import { animate } from 'motion/mini';

/** Finite, compositor-friendly entrance. Never tied to live timer or log updates. */
export function useEntranceMotion(enabled: boolean, entranceKey: string | boolean, fromOpacity = 0.72) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;

    // Opacity only: do not alter layout, pointer coordinates or fixed positioning.
    const animation = animate(element, { opacity: [fromOpacity, 1] }, {
      duration: 0.16,
      ease: 'easeOut'
    });
    const cancel = () => animation.cancel();
    const onPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) cancel();
    };
    preference.addEventListener('change', onPreferenceChange);
    return () => {
      preference.removeEventListener('change', onPreferenceChange);
      cancel();
    };
  }, [enabled, entranceKey, fromOpacity]);

  return ref;
}
