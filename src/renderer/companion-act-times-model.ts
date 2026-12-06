import type { CampaignProfile } from '../shared/types';
import type { ActTimeRow } from './companion-helpers';
import { getTimerSplitOverview } from './companion-timer-splits';

/** Presentation only. Compare recorded, positive campaign splits, never the live
 * segment or endgame. The original timer rows and cumulative totals stay intact. */
export function getActTimesPresentation(rows: readonly ActTimeRow[], profile: CampaignProfile) {
  const valid = rows.filter(row => Number.isFinite(row.elapsedMs) && row.elapsedMs >= 0 &&
    Number.isFinite(row.totalElapsedMs) && row.totalElapsedMs >= 0 &&
    (row.status === 'current' || (row.timestamp !== null && Number.isFinite(row.timestamp))));
  const overview = getTimerSplitOverview(valid, profile);
  const comparable = overview.acts.flatMap(({ row }) => row?.status === 'finished' && row.elapsedMs > 0 ? [row] : []);
  const fastestMs = comparable.length ? Math.min(...comparable.map(row => row.elapsedMs)) : null;
  const slowestMs = comparable.length ? Math.max(...comparable.map(row => row.elapsedMs)) : null;
  const averageMs = comparable.length ? Math.round(comparable.reduce((sum, row) => sum + row.elapsedMs, 0) / comparable.length) : null;
  const fastest = comparable.filter(row => row.elapsedMs === fastestMs);
  const slowest = comparable.filter(row => row.elapsedMs === slowestMs);
  const distinctExtremes = comparable.length > 1 && fastestMs !== slowestMs;
  const acts = overview.acts.map(({ act, row }) => {
    const eligible = row?.status === 'finished' && row.elapsedMs > 0;
    return {
      act, row,
      share: eligible && slowestMs ? row.elapsedMs / slowestMs * 100 : null,
      deltaMs: eligible && averageMs !== null ? row.elapsedMs - averageMs : null,
      rank: eligible && distinctExtremes ? row.elapsedMs === fastestMs ? 'fastest' as const : row.elapsedMs === slowestMs ? 'slowest' as const : null : null
    };
  });
  return { ...overview, acts, fastest, slowest, fastestMs, slowestMs, averageMs, comparableCount: comparable.length };
}
