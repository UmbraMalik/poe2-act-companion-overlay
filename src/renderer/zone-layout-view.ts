export type LayoutRotation = 0 | 90 | 180 | 270;

export function rotateLayoutAngle(angle: LayoutRotation, step: -90 | 90): LayoutRotation {
  return ((angle + step + 360) % 360) as LayoutRotation;
}

// Fit into the frame after rotation, not into its unrotated aspect ratio.
// Container units refer to the zoomed frame, so panning bounds stay unchanged.
export function getLayoutImageTransform(angle: LayoutRotation, mirrored = false) {
  const sideways = angle === 90 || angle === 270;
  return {
    width: sideways ? '100cqh' : '100%',
    height: sideways ? '100cqw' : '100%',
    // Reflect along the visible horizontal axis, regardless of the rotation.
    transform: `translate(-50%, -50%)${mirrored ? ' scaleX(-1)' : ''} rotate(${angle}deg)`
  };
}
