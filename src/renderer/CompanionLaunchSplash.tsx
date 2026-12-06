import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AppLanguage, VisualFxIntensity } from '../shared/types';
import { AchievementSeal } from './RunAchievement';
import { createCompanionLaunchLifecycle, getCompanionLaunchDuration } from './companion-launch-lifecycle';

type LaunchIntensity = Exclude<VisualFxIntensity, 'off'>;

export function CompanionLaunchSplash({ language, intensity }: { language: AppLanguage; intensity: VisualFxIntensity }) {
  const intensityRef = useRef(intensity);
  const cancelRef = useRef<(() => void) | null>(null);
  const sequence = useRef(0);
  const [active, setActive] = useState<{ intensity: LaunchIntensity; id: number } | null>(null);

  useLayoutEffect(() => {
    intensityRef.current = intensity;
    if (intensity === 'off') cancelRef.current?.();
  }, [intensity]);

  useEffect(() => {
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
      if (event.matches) lifecycle.cancel();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') lifecycle.cancel();
    };
    const unsubscribe = api.onCompanionVisibilityChanged(lifecycle.onVisibilityChanged);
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
    };
  }, []);

  if (!active || intensity === 'off') return null;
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
