import { nativeImage, type NativeImage } from 'electron';
import { resolveRuntimePath } from './services/runtime-paths';

// A PNG rendition of our existing favicon.ico (32×32), not an SVG data URL:
// nativeImage accepts PNG/JPEG data URLs, and ICO paths on Windows.
const FALLBACK_ICON_PNG_BASE64 =
  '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';

export function createAppIcon(): NativeImage {
  if (process.platform === 'win32') {
    const icon = nativeImage.createFromPath(resolveRuntimePath('favicon.ico'));
    if (!icon.isEmpty()) return icon;
  }
  return nativeImage.createFromDataURL(`data:image/png;base64,${FALLBACK_ICON_PNG_BASE64}`);
}
