import type { RouteZoneStatus } from './companion-helpers';
import type { VisitedZoneEntry } from '../shared/types';
import type { getCampaignXpGap } from '../shared/campaign-xp';

/** Count observed or resolved zones, never infer visits from route ordering. */
export function getNowRouteProgress(zones: ReadonlyArray<Pick<RouteZoneStatus, 'guide' | 'status'>>, visited: ReadonlyArray<Pick<VisitedZoneEntry, 'zoneId'>>) {
  const visitedIds = new Set(visited.map((entry) => entry.zoneId));
  const segments = zones.map(({ guide, status }) => ({
    id: guide.id, status,
    counted: status === 'current' || status === 'visited' || status === 'completed' || visitedIds.has(guide.id)
  }));
  const total = segments.length;
  const currentCount = segments.filter((segment) => segment.counted).length;
  return { segments, total, currentCount, percent: total ? 100 * currentCount / total : 0,
    currentIndex: segments.findIndex((segment) => segment.status === 'current') };
}

/** Scale includes both observed levels and the entire safe band. */
export function getNowXpScale(character: number, area: number, gap: NonNullable<ReturnType<typeof getCampaignXpGap>>) {
  const min = Math.max(1, Math.min(character, area, gap.minimumAreaLevel) - 2);
  const max = Math.max(character, area, gap.maximumAreaLevel) + 2;
  const percent = (level: number) => 100 * (level - min) / (max - min);
  return { min, max, character: percent(character), area: percent(area),
    safeStart: percent(gap.minimumAreaLevel), safeEnd: percent(gap.maximumAreaLevel) };
}
