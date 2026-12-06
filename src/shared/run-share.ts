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
  return { profile, elapsedMs, completedActs, totalActs, level: progress?.currentLevel ?? null, bonuses,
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
