import { getConfirmedActSplits } from '../shared/run-completion';
import { getCampaignActCount } from '../shared/campaign-profile';
import type { CampaignProfile, RunTimerActSplit, RunTimerState, SavedRunHistoryEntry } from '../shared/types';

export interface OverlayFeedbackFrame {
  profile: CampaignProfile;
  timer: RunTimerState;
  bonusIds: string[];
  xpPenalty: boolean;
  level: number | null;
  reminders: ReadonlyArray<{ id: string; level: number }>;
  reminderTrigger?: 'reached';
  history: SavedRunHistoryEntry[];
  bestSplits: RunTimerActSplit[];
}

export interface OverlayFeedbackEvents {
  bonus: boolean;
  record: boolean;
  xp: boolean;
  reminders: string[];
}

export const EMPTY_OVERLAY_EVENTS: OverlayFeedbackEvents = { bonus: false, record: false, xp: false, reminders: [] };

// Splits store cumulative run time, not individual act duration. Do not
// compare incomplete/missing previous splits or records from another profile.
export function getCompletedActDuration(splits: RunTimerActSplit[], act: number): number | null {
  const end = splits.find((split) => split.act === act)?.elapsedMs;
  const start = act === 1 ? 0 : splits.find((split) => split.act === act - 1)?.elapsedMs;
  return end !== undefined && start !== undefined && Number.isFinite(end) && Number.isFinite(start) && end > start && start >= 0
    ? end - start : null;
}

export function getOverlayFeedbackEvents(previous: OverlayFeedbackFrame | null, next: OverlayFeedbackFrame): OverlayFeedbackEvents {
  if (!previous || previous.profile !== next.profile || previous.timer.startedAt !== next.timer.startedAt ||
      (previous.timer.status !== 'not_started' && next.timer.status === 'not_started')) return EMPTY_OVERLAY_EVENTS;

  const oldBonuses = new Set(previous.bonusIds);
  const bonus = next.bonusIds.some((id) => !oldBonuses.has(id));
  const xp = next.xpPenalty && !previous.xpPenalty;
  const oldReminders = new Set(previous.reminders.map((entry) => entry.id));
  const reminders = next.level !== null && previous.level !== null && next.level > previous.level
    ? next.reminders.filter((entry) => next.reminderTrigger === 'reached'
      ? entry.level > previous.level! && entry.level <= next.level!
      : !oldReminders.has(entry.id) || entry.level === next.level).map((entry) => entry.id)
    : [];

  let record = false;
  if (!next.timer.mixedCampaignProfiles && next.timer.startedAt !== null && previous.timer.status === 'running' &&
      (next.timer.status === 'running' || next.timer.status === 'finished' || next.timer.status === 'paused')) {
    const oldActs = new Set(previous.timer.actSplits.map((split) => split.act));
    for (const split of getConfirmedActSplits(next.timer)) {
      if (oldActs.has(split.act) || split.act < 1 || split.act > getCampaignActCount(next.profile)) continue;
      const duration = getCompletedActDuration(next.timer.actSplits, split.act);
      if (duration === null) continue;
      const candidates = [previous.bestSplits, ...previous.history
        .filter((run) => run.campaignProfile === next.profile && !run.runTimer.mixedCampaignProfiles && run.runTimer.startedAt !== next.timer.startedAt)
        .map((run) => getConfirmedActSplits(run.runTimer, run.actSplits))];
      const comparable = candidates.map((splits) => getCompletedActDuration(splits, split.act))
        .filter((ms): ms is number => ms !== null);
      // No prior comparable act: establish a baseline rather than claim a PB.
      if (comparable.length > 0 && duration < Math.min(...comparable)) record = true;
    }
  }
  return { bonus, record, xp, reminders };
}
