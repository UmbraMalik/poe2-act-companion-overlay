import type { AppConfig, AppLanguage, CurrentZoneState, OverlayBounds } from './types';

export const ZONE_LAYOUT_SHORTCUT = 'Ctrl+Shift+F10';
export interface ZoneLayoutSnapshot {
  language: AppLanguage;
  theme: AppConfig['theme'];
  profile: AppConfig['campaignProfile'];
  zoneId: string | null;
  zoneName: string | null;
  opacity: number;
}
export function buildZoneLayoutSnapshot(config: Pick<AppConfig, 'appLanguage' | 'theme' | 'campaignProfile'>, zone: CurrentZoneState, opacity: number): ZoneLayoutSnapshot {
  const guide = zone.sceneKind === 'gameplay' ? zone.guide : null;
  return { language: config.appLanguage, theme: config.theme, profile: config.campaignProfile,
    zoneId: guide?.id ?? null, zoneName: guide ? (config.appLanguage === 'en' ? guide.zone_en : guide.zone_ru) : null, opacity };
}
export function normalizeLayoutOpacity(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(.45, Math.min(1, value)) : null;
}
export function normalizeLayoutBounds(value: unknown, area: OverlayBounds): OverlayBounds {
  const raw = value && typeof value === 'object' ? value as Partial<OverlayBounds> : {};
  const finite = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  const width = Math.min(area.width, Math.max(300, finite(raw.width, 420)));
  const height = Math.min(area.height, Math.max(320, finite(raw.height, 540)));
  return { width, height, x: Math.max(area.x, Math.min(area.x + area.width - width, finite(raw.x, area.x + area.width - width - 24))),
    y: Math.max(area.y, Math.min(area.y + area.height - height, finite(raw.y, area.y + 40))) };
}
