import type { AppConfig, AppLanguage, CurrentZoneState, OverlayBounds } from './types';

export const ZONE_LAYOUT_SHORTCUT = 'Ctrl+Shift+F10';
export const ZONE_LAYOUT_DEFAULT_SIZE = { width: 360, height: 460 } as const;
export const ZONE_LAYOUT_MIN_SIZE = { width: 260, height: 280 } as const;
export const ZONE_LAYOUT_BOUNDS_VERSION = 2;
export interface ZoneLayoutSnapshot {
  language: AppLanguage;
  theme: AppConfig['theme'];
  profile: AppConfig['campaignProfile'];
  zoneId: string | null;
  zoneName: string | null;
  opacity: number;
  locked: boolean;
  debugEnabled: boolean;
}
export function buildZoneLayoutSnapshot(config: Pick<AppConfig, 'appLanguage' | 'theme' | 'campaignProfile' | 'devPanelEnabled'>, zone: CurrentZoneState, opacity: number, locked = false): ZoneLayoutSnapshot {
  const guide = zone.sceneKind === 'gameplay' ? zone.guide : null;
  return { language: config.appLanguage, theme: config.theme, profile: config.campaignProfile,
    zoneId: guide?.id ?? null, zoneName: guide ? (config.appLanguage === 'en' ? guide.zone_en : guide.zone_ru) : null, opacity, locked, debugEnabled: config.devPanelEnabled === true };
}
export function normalizeLayoutOpacity(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(.45, Math.min(1, value)) : null;
}
export function resolveLayoutZoneId(snapshot: ZoneLayoutSnapshot | null, preview: string): string | null {
  return (snapshot?.debugEnabled && preview) || snapshot?.zoneId || null;
}
export function normalizeLayoutBounds(value: unknown, area: OverlayBounds, compactLegacy = false): OverlayBounds {
  const raw = value && typeof value === 'object' ? value as Partial<OverlayBounds> : {};
  const finite = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  const savedWidth = finite(raw.width, ZONE_LAYOUT_DEFAULT_SIZE.width);
  const savedHeight = finite(raw.height, ZONE_LAYOUT_DEFAULT_SIZE.height);
  const width = Math.min(area.width, Math.max(ZONE_LAYOUT_MIN_SIZE.width, compactLegacy ? Math.min(savedWidth, ZONE_LAYOUT_DEFAULT_SIZE.width) : savedWidth));
  const height = Math.min(area.height, Math.max(ZONE_LAYOUT_MIN_SIZE.height, compactLegacy ? Math.min(savedHeight, ZONE_LAYOUT_DEFAULT_SIZE.height) : savedHeight));
  return { width, height, x: Math.max(area.x, Math.min(area.x + area.width - width, finite(raw.x, area.x + area.width - width - 24))),
    y: Math.max(area.y, Math.min(area.y + area.height - height, finite(raw.y, area.y + 40))) };
}
