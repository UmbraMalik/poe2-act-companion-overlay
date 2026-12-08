import { getCampaignActCount, isCampaignAct, getEndgameT15Act, isCampaignBonusInProfile } from '../shared/campaign-profile';
import { getCampaignXpGap } from '../shared/campaign-xp';
import type { AppSnapshot, RunTimerState, CampaignProfile, RunTimerActSplit } from '../shared/types';
import { buildReminderRoadmap } from './companion-reminders-model';
import { getCompletedActDuration } from './overlay-event-feedback';

/** A manually finalized last act is not evidence of a campaign clear. */
export function campaignSplitTime(timer: RunTimerState, profile: CampaignProfile): number | null {
  if (timer.mixedCampaignProfiles || timer.startedAt === null || timer.status === 'not_started' || timer.status === 'armed') return null;
  let elapsed = 0;
  for (let act = 1; act <= getCampaignActCount(profile); act++) {
    const matches = timer.actSplits.filter(split => split.act === act);
    if (matches.length !== 1 || !Number.isFinite(matches[0].elapsedMs) || matches[0].elapsedMs <= elapsed) return null;
    if (timer.finishedAt !== null && matches[0].timestamp >= timer.finishedAt) return null;
    elapsed = matches[0].elapsedMs;
  }
  return elapsed;
}

export function getCampaignCompletion(snapshot: AppSnapshot) {
  const { config, runtime, currentZone } = snapshot;
  const profile = config.campaignProfile;
  const elapsed = campaignSplitTime(config.runTimer, profile);
  const endgame = getEndgameT15Act(profile);
  if (elapsed === null || (currentZone.actHint !== endgame && runtime.lastGameplayAct !== endgame && !config.runTimer.actSplits.some(split => split.act === endgame))) return null;
  if (runtime.lastZoneSource === 'simulation') return null;
  const previous = config.runHistory.filter(run => run.campaignProfile === profile && run.runTimer.startedAt !== config.runTimer.startedAt && run.actSplits.some(split => split.act === endgame))
    .map(run => campaignSplitTime(run.runTimer, profile)).filter((time): time is number => time !== null);
  const best = previous.length ? Math.min(...previous) : null;
  return { elapsed, best, delta: best === null ? null : elapsed - best };
}

export type NoticeKind = 'bonus' | 'record' | 'xp' | 'reminder' | 'split' | 'campaign';
export type NoticeEvent = { kind: NoticeKind; id?: string; act?: number; elapsed?: number; level?: number; count?: number };
export function getNewRecordedSplits(previous: RunTimerState, next: RunTimerState, profile: CampaignProfile): RunTimerActSplit[] {
  if (previous.startedAt === null || previous.startedAt !== next.startedAt || previous.status !== 'running' || next.mixedCampaignProfiles) return [];
  return next.actSplits.filter(split => isCampaignAct(split.act, profile) && !previous.actSplits.some(old => old.act === split.act) && (next.finishedAt === null || split.timestamp < next.finishedAt));
}
export function getCompanionNotices(previous: AppSnapshot | null, next: AppSnapshot): NoticeEvent[] {
  if (!previous || previous.config.campaignProfile !== next.config.campaignProfile || previous.config.runTimer.startedAt !== next.config.runTimer.startedAt || next.runtime.lastZoneSource === 'simulation' || previous.runtime.lastZoneSource === 'simulation') return [];
  const a = previous.config, b = next.config;
  if (a.runTimer.status !== 'not_started' && b.runTimer.status === 'not_started') return [];
  const events: NoticeEvent[] = [];
  const bonuses = next.campaignBonuses.filter(bonus => isCampaignBonusInProfile(bonus, b.campaignProfile) && b.campaignBonusProgress[bonus.id]?.state === 'done' && a.campaignBonusProgress[bonus.id]?.state !== 'done');
  if (bonuses.length) events.push({ kind: 'bonus', id: bonuses[0].id, count: bonuses.length });
  const penalty = (s: AppSnapshot) => s.currentZone.sceneKind === 'gameplay' && Boolean(s.currentGuideEntry) && (getCampaignXpGap(s.config.currentLevel, s.currentZone.areaLevel)?.excess ?? 0) > 0;
  if (penalty(next) && !penalty(previous)) events.push({ kind: 'xp' });
  if (a.currentLevel !== null && b.currentLevel !== null && b.currentLevel > a.currentLevel) {
    const reached = buildReminderRoadmap(next.vendorCheckpoints, next.powerSpikes).filter(row => row.level > a.currentLevel! && row.level <= b.currentLevel!);
    if (reached.length) events.push({ kind: 'reminder', level: b.currentLevel, count: reached.length });
  }
  for (const split of getNewRecordedSplits(a.runTimer, b.runTimer, b.campaignProfile)) {
    const duration = getCompletedActDuration(b.runTimer.actSplits, split.act);
    if (duration === null) continue;
    const candidates = a.runHistory.filter(run => run.campaignProfile === b.campaignProfile && !run.runTimer.mixedCampaignProfiles && run.runTimer.startedAt !== b.runTimer.startedAt && (run.runTimer.finishedAt === null || run.actSplits.some(s => s.act === split.act && s.timestamp < run.runTimer.finishedAt!)))
      .map(run => getCompletedActDuration(run.actSplits, split.act)).filter((time): time is number => time !== null);
    const record = candidates.length > 0 && duration < Math.min(...candidates);
    events.push({ kind: record ? 'record' : 'split', act: split.act, elapsed: duration });
  }
  const clear = getCampaignCompletion(next);
  if (clear && !getCampaignCompletion(previous)) events.push({ kind: 'campaign', elapsed: clear.elapsed });
  return events;
}

/** Only verified notice types get artwork; warning/reminder icons stay unchanged. */
export function achievementKindForNotice(kind: NoticeKind): 'act' | 'record' | 'reward' | null {
  switch (kind) {
    case 'split': case 'campaign': return 'act';
    case 'record': return 'record';
    case 'bonus': return 'reward';
    default: return null;
  }
}
