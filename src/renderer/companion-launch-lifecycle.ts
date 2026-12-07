import type { VisualFxIntensity } from '../shared/types';

type LaunchIntensity = Exclude<VisualFxIntensity, 'off'>;

export function getCompanionLaunchDuration(intensity: LaunchIntensity): number {
  return intensity === 'subtle' ? 900 : 1800;
}

/** Keep the Companion content unpainted until its native opening is acknowledged. */
export function shouldMaskCompanionLaunch(visible: boolean, intensity: VisualFxIntensity, reducedMotion: boolean): boolean {
  return !visible && intensity !== 'off' && !reducedMotion;
}

/** Only a native hidden -> shown transition starts a splash. No recurring work. */
export function createCompanionLaunchLifecycle(options: {
  getIntensity: () => VisualFxIntensity;
  onChange: (intensity: LaunchIntensity | null) => void;
  schedule: (callback: () => void, delay: number) => number;
  clear: (timer: number) => void;
}) {
  let visible = false;
  let timer: number | undefined;
  let generation = 0;
  const cancel = () => {
    generation += 1;
    if (timer !== undefined) options.clear(timer);
    timer = undefined;
    options.onChange(null);
  };
  const onVisibilityChanged = (next: boolean) => {
    if (visible === next) return;
    visible = next;
    cancel();
    if (!next) return;
    const intensity = options.getIntensity();
    if (intensity === 'off') return;
    const current = generation;
    options.onChange(intensity);
    timer = options.schedule(() => {
      if (current !== generation) return;
      timer = undefined;
      options.onChange(null);
    }, getCompanionLaunchDuration(intensity));
  };
  return { onVisibilityChanged, cancel };
}
