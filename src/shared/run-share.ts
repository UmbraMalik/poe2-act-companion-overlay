import { getCampaignActCount, isCampaignAct, isCampaignBonusInProfile } from './campaign-profile';
import { getConfirmedActSplits, isComparableBestRun, isComparableFinishedRun, isComparableSavedRun } from './run-completion';
import type { AppConfig, CampaignBonusDefinition, CampaignProfile, RunTimerState } from './types';

export interface RunShareData {
  profile: CampaignProfile;
  elapsedMs: number;
  completedActs: number | null;
  totalActs: number;
  level: number | null;
  bonuses: { done: number; total: number } | null;
  pauses: number;
  outcome: 't15' | 'campaign' | 'saved';
  personalBest: boolean;
  previousBestDeltaMs: number | null;
  /** Date of the recorded finish or archive, not the current date. */
  recordedAt?: number;
  /** Individual durations, only for unambiguous consecutive confirmed splits. */
  actTimes?: readonly { act: number; durationMs: number }[];
  demo?: true;
}

/** Export only aggregate values, not run labels, paths, log lines or character names. */
export function buildRunShareData(config: AppConfig, definitions: readonly CampaignBonusDefinition[], runId: string | null): RunShareData | null {
  const entry = runId === null ? null : config.runHistory.find(run => run.id === runId);
  if (runId !== null && !entry) return null;
  const summary = config.lastRunSummary;
  if (!entry && (config.runTimer.status !== 'finished' || !summary)) return null;
  const timer: RunTimerState = entry?.runTimer ?? config.runTimer;
  const profile = entry?.campaignProfile ?? config.campaignProfile;
  const elapsedMs = entry?.totalElapsedMs ?? summary!.totalElapsedMs;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return null;
  const splits = entry?.actSplits ?? summary!.actSplits;
  const confirmed = new Set(getConfirmedActSplits(timer, splits).filter(split => isCampaignAct(split.act, profile)).map(split => split.act));
  const totalActs = getCampaignActCount(profile);
  const completedActs = timer.mixedCampaignProfiles ? null : confirmed.size;
  const comparable = entry ? isComparableSavedRun(entry) : isComparableFinishedRun(timer, profile, elapsedMs, splits);
  const progress = entry ? entry.progress : config;
  const eligible = definitions.filter(bonus => isCampaignBonusInProfile(bonus, profile));
  const bonuses = progress && eligible.length && !timer.mixedCampaignProfiles ? {
    done: eligible.filter(bonus => progress.campaignBonusProgress[bonus.id]?.state === 'done').length,
    total: eligible.length
  } : null;
  const finishedAt = timer.finishedAt;
  // Compare only with earlier, structurally complete runs of the same profile.
  const prior = comparable && finishedAt !== null ? config.runHistory.filter(run => run.campaignProfile === profile &&
    run.id !== entry?.id && run.runTimer.finishedAt !== null && run.runTimer.finishedAt < finishedAt && isComparableSavedRun(run)) : [];
  const previousBest = prior.length ? Math.min(...prior.map(run => run.totalElapsedMs)) : null;
  const best = config.bestRunsByProfile[profile];
  const personalBest = comparable && (entry ? isComparableBestRun(best, profile) && best.finishedAt === finishedAt && best.totalElapsedMs === elapsedMs : Boolean(summary?.isNewPb));
  const recordedAt = timer.status === 'finished' ? timer.finishedAt ?? entry?.savedAt : entry?.savedAt;
  const actTimes: { act: number; durationMs: number }[] = [];
  if (!timer.mixedCampaignProfiles) {
    const valid = getConfirmedActSplits(timer, splits);
    let previous = 0;
    for (let act = 1; act <= totalActs; act++) {
      const matches = valid.filter(split => split.act === act);
      if (matches.length !== 1 || !Number.isFinite(matches[0].elapsedMs) || matches[0].elapsedMs <= previous || matches[0].elapsedMs > elapsedMs) break;
      actTimes.push({ act, durationMs: matches[0].elapsedMs - previous });
      previous = matches[0].elapsedMs;
    }
  }
  return { profile, elapsedMs, completedActs, totalActs, recordedAt: typeof recordedAt === 'number' && Number.isFinite(recordedAt) && recordedAt > 0 && recordedAt <= 8.64e15 ? recordedAt : undefined, actTimes, level: progress?.currentLevel ?? null, bonuses,
    pauses: timer.pauseCount, outcome: comparable ? 't15' : completedActs === totalActs ? 'campaign' : 'saved',
    personalBest, previousBestDeltaMs: comparable && previousBest !== null ? elapsedMs - previousBest : null };
}

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 800;
export const MAX_SHARE_PNG_BYTES = 4 * 1024 * 1024;

export function isSharePngDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= Math.ceil(MAX_SHARE_PNG_BYTES / 3) * 4 + 22 &&
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value);
}
