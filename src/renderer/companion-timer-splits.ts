import type { CampaignProfile } from '../shared/types';
import { getCampaignActCount, getEndgameT15Act } from '../shared/campaign-profile';
import type { ActTimeRow } from './companion-helpers';

/** Presentation only: a visited act is not a recorded timer split. */
export function getTimerSplitOverview(rows: readonly ActTimeRow[], profile: CampaignProfile) {
  const count = getCampaignActCount(profile);
  const endgame = getEndgameT15Act(profile);
  const valid = rows.filter(row => Number.isInteger(row.act) && row.act >= 1 && row.act <= endgame);
  const byAct = new Map<number, ActTimeRow>();
  for (const row of valid) {
    const old = byAct.get(row.act);
    if (!old || (old.status !== 'finished' && row.status === 'finished') ||
      (old.status === row.status && (row.timestamp ?? -1) >= (old.timestamp ?? -1))) {
      byAct.set(row.act, row);
    }
  }
  const finished = [...byAct.values()].filter(row => row.status === 'finished');
  const campaignFinished = finished.filter(row => row.act <= count);
  const last = finished.reduce<ActTimeRow | null>((best, row) => !best || (row.timestamp ?? -1) >= (best.timestamp ?? -1) ? row : best, null);
  const longest = campaignFinished.reduce<ActTimeRow | null>((best, row) => !best || row.elapsedMs > best.elapsedMs ? row : best, null);
  const acts = Array.from({ length: count }, (_, index) => ({ act: index + 1, row: byAct.get(index + 1) ?? null }));
  return { acts, recorded: campaignFinished.length, count, last, longest, endgame: byAct.get(endgame) ?? null };
}
