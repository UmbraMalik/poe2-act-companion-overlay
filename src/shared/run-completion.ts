import { getEndgameT15Act } from './campaign-profile';
import type { BestRunSummary, CampaignProfile, RunTimerActSplit, RunTimerState, SavedRunHistoryEntry } from './types';

/** Old releases did not persist a finish reason. Accept only structurally complete
 * historical runs, never a prefix or a duplicate/missing/decreasing split. */
export function hasFullRunSplits(splits: readonly RunTimerActSplit[], elapsedMs: number, profile: CampaignProfile): boolean {
  const count = getEndgameT15Act(profile);
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || splits.length !== count) return false;
  let previousElapsed = 0;
  let previousTimestamp = -Infinity;
  const ordered = [...splits].sort((a, b) => a.act - b.act);
  for (let index = 0; index < count; index++) {
    const split = ordered[index];
    if (split.act !== index + 1 || !Number.isFinite(split.elapsedMs) || split.elapsedMs <= previousElapsed ||
      !Number.isFinite(split.timestamp) || split.timestamp <= previousTimestamp) return false;
    previousElapsed = split.elapsedMs;
    previousTimestamp = split.timestamp;
  }
  return previousElapsed === elapsedMs;
}

export function isComparableFinishedRun(timer: RunTimerState, profile: CampaignProfile, elapsedMs = timer?.elapsedMs, splits = timer?.actSplits ?? []): boolean {
  return timer?.status === 'finished' && timer.finishReason !== 'manual' && !timer.mixedCampaignProfiles && !timer.recoveryUncertain &&
    hasFullRunSplits(splits, elapsedMs, profile);
}

export function isComparableSavedRun(entry: SavedRunHistoryEntry): boolean {
  return entry.status === 'finished' && isComparableFinishedRun(entry.runTimer, entry.campaignProfile, entry.totalElapsedMs, entry.actSplits);
}

export function isComparableBestRun(best: BestRunSummary | null | undefined, profile: CampaignProfile): best is BestRunSummary {
  return Boolean(best && Number.isFinite(best.finishedAt) && best.finishedAt > 0 && hasFullRunSplits(best.actSplits, best.totalElapsedMs, profile));
}

/** Manual Finish closes the current timing segment, not the actual act. Keep
 * that segment in the archive for diagnostics but never treat it as a record. */
export function getConfirmedActSplits(timer: RunTimerState, splits = timer?.actSplits ?? []): RunTimerActSplit[] {
  return timer?.finishReason === 'manual' && timer.finishedAt !== null
    ? splits.filter(split => split.timestamp < timer.finishedAt!)
    : splits;
}
