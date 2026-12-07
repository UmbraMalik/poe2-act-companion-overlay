import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AppLanguage, VisualFxIntensity } from '../shared/types';
import { AchievementSeal } from './RunAchievement';
import { createCompanionLaunchLifecycle, getCompanionLaunchDuration, shouldMaskCompanionLaunch } from './companion-launch-lifecycle';

type LaunchIntensity = Exclude<VisualFxIntensity, 'off'>;

export function CompanionLaunchSplash({ language, intensity }: { language: AppLanguage; intensity: VisualFxIntensity }) {
  const intensityRef = useRef(intensity);
  const cancelRef = useRef<(() => void) | null>(null);
  const sequence = useRef(0);
  const [nativeVisible, setNativeVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [active, setActive] = useState<{ intensity: LaunchIntensity; id: number } | null>(null);

  useLayoutEffect(() => {
    intensityRef.current = intensity;
    if (intensity === 'off') cancelRef.current?.();
  }, [intensity]);

  // The cached native state must be consumed before React paints the full page.
  useLayoutEffect(() => {
    const api = window.poe2Overlay;
    if (!api?.onCompanionVisibilityChanged) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const lifecycle = createCompanionLaunchLifecycle({
      getIntensity: () => preference.matches ? 'off' : intensityRef.current,
      onChange: value => setActive(value === null ? null : { intensity: value, id: ++sequence.current }),
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      clear: timer => window.clearTimeout(timer)
    });
    cancelRef.current = lifecycle.cancel;
    const onPreferenceChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) lifecycle.cancel();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') lifecycle.cancel();
    };
    const unsubscribe = api.onCompanionVisibilityChanged(visible => {
      // Arm the guard as soon as the window hides. On show, keep it armed
      // until the layout effect below commits the opaque splash into the DOM.
      if (!visible) {
        document.body.toggleAttribute('data-companion-launch-pending', shouldMaskCompanionLaunch(false, intensityRef.current, preference.matches));
      }
      lifecycle.onVisibilityChanged(visible);
      setNativeVisible(visible);
    });
    preference.addEventListener('change', onPreferenceChange);
    window.addEventListener('pointerdown', lifecycle.cancel, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsubscribe();
      preference.removeEventListener('change', onPreferenceChange);
      window.removeEventListener('pointerdown', lifecycle.cancel, true);
      window.removeEventListener('keydown', onKeyDown);
      lifecycle.cancel();
      cancelRef.current = null;
      document.body.removeAttribute('data-companion-launch-pending');
    };
  }, []);

  useLayoutEffect(() => {
    const hasNativeVisibility = Boolean(window.poe2Overlay?.onCompanionVisibilityChanged);
    document.body.toggleAttribute('data-companion-launch-pending', hasNativeVisibility && shouldMaskCompanionLaunch(nativeVisible, intensity, reducedMotion));
  }, [nativeVisible, intensity, reducedMotion]);

  if (!active || intensity === 'off' || reducedMotion) return null;
  return createPortal(
    <div key={active.id} className="companion-launch-splash" data-intensity={active.intensity} aria-hidden="true" style={{ animationDuration: `${getCompanionLaunchDuration(active.intensity)}ms` }}>
      <div className="companion-launch-artwork">
        <AchievementSeal kind="launch" intensity={active.intensity}/>
        <div className="companion-launch-title">POE2 Act Companion Overlay</div>
        <div className="companion-launch-subtitle">{language === 'ru' ? 'Твой проводник по кампании' : 'Your campaign companion'}</div>
        <div className="companion-launch-divider"/>
      </div>
    </div>, document.body
  );
}
