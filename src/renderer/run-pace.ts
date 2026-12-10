import { getConfirmedActSplits, isComparableSavedRun } from '../shared/run-completion';
import { RELEASE_CAMPAIGN_PROFILE } from '../shared/campaign-profile';
import type {
  CampaignProfile,
  RunTimerStatus,
  SavedRunHistoryEntry,
  ZoneAct
} from '../shared/types';
import { formatDuration } from './utils';

export type RunPaceTone = 'ahead' | 'behind' | 'even' | 'empty';

export interface RunPaceSnapshot {
  referenceRun: SavedRunHistoryEntry | null;
  referenceCheckpointMs: number | null;
  currentCheckpointMs: number | null;
  checkpointDeltaMs: number | null;
  projectedFinishMs: number | null;
  targetDeltaMs: number | null;
  currentActElapsedMs: number | null;
  bestActElapsedMs: number | null;
  actDeltaMs: number | null;
  tone: RunPaceTone;
}

interface ComparableRun {
  run: SavedRunHistoryEntry;
  checkpointMs: number;
}

function getZoneEntryCheckpoint(entry: SavedRunHistoryEntry, zoneId: string): number | null {
  if (entry.runTimer.recoveryUncertain || entry.zoneHistoryIncomplete) return null;
  const visits = entry.zoneTimeHistory?.filter(zone => zone.zoneId === zoneId);
  const checkpoint = visits?.length === 1 ? visits[0].runElapsedAtEntryMs : undefined;
  return typeof checkpoint === 'number' && Number.isFinite(checkpoint) && checkpoint >= 0 ? checkpoint : null;
}

function getReferenceRun(
  runHistory: SavedRunHistoryEntry[],
  zoneId: string
): ComparableRun | null {
  const comparable = runHistory.flatMap((run): ComparableRun[] => {
    const checkpointMs = getZoneEntryCheckpoint(run, zoneId);
    const totalElapsedMs = Number.isFinite(run.totalElapsedMs) ? Math.max(0, run.totalElapsedMs) : 0;

    if (checkpointMs === null || totalElapsedMs <= checkpointMs) {
      return [];
    }

    return [{ run, checkpointMs }];
  });

  const finished = comparable.filter(({ run }) => isComparableSavedRun(run));
  const candidates = finished.length > 0 ? finished : comparable;

  return [...candidates].sort((left, right) => (
    (finished.length ? left.run.totalElapsedMs - right.run.totalElapsedMs : 0) ||
    left.checkpointMs - right.checkpointMs ||
    right.run.savedAt - left.run.savedAt
  ))[0] ?? null;
}

function getActCheckpointMs(
  entry: SavedRunHistoryEntry,
  zoneId: string,
  act: number
): number | null {
  const atZone = getZoneEntryCheckpoint(entry, zoneId);
  const prior = act === 1 ? 0 : getConfirmedActSplits(entry.runTimer, entry.actSplits)
    .find(split => split.act === act - 1)?.elapsedMs;
  return atZone !== null && prior !== undefined && atZone >= prior ? atZone - prior : null;
}

function getPaceTone(deltaMs: number | null): RunPaceTone {
  if (deltaMs === null) {
    return 'empty';
  }

  if (Math.abs(deltaMs) < 1000) {
    return 'even';
  }

  return deltaMs < 0 ? 'ahead' : 'behind';
}

export function getRunPaceSnapshot(options: {
  runHistory: SavedRunHistoryEntry[];
  campaignProfile?: CampaignProfile;
  mixedCampaignProfiles?: boolean;
  currentRunStartedAt?: number | null;
  zoneId: string | null;
  currentRunElapsedMs: number;
  currentZoneEntryElapsedMs?: number;
  currentActStartElapsedMs?: number;
  recoveryUncertain?: true;
  currentAct: ZoneAct | null;
  currentActElapsedMs: number | null;
  targetRunTimeMs: number | null;
  timerStatus: RunTimerStatus;
}): RunPaceSnapshot {
  const {
    runHistory,
    zoneId,
    currentRunElapsedMs,
    currentAct,
    currentActElapsedMs,
    targetRunTimeMs,
    timerStatus
  } = options;

  const empty: RunPaceSnapshot = {
    referenceRun: null,
    referenceCheckpointMs: null,
    currentCheckpointMs: null,
    checkpointDeltaMs: null,
    projectedFinishMs: null,
    targetDeltaMs: null,
    currentActElapsedMs,
    bestActElapsedMs: null,
    actDeltaMs: null,
    tone: 'empty'
  };

  if (
    options.mixedCampaignProfiles || options.recoveryUncertain || options.currentZoneEntryElapsedMs === undefined ||
    !zoneId ||
    timerStatus === 'not_started' ||
    timerStatus === 'armed' ||
    currentRunElapsedMs <= 0
  ) {
    return empty;
  }

  const reference = getReferenceRun(runHistory.filter(run => !run.runTimer?.mixedCampaignProfiles && run.campaignProfile === (options.campaignProfile ?? RELEASE_CAMPAIGN_PROFILE) &&
    (options.currentRunStartedAt == null || run.runTimer?.startedAt !== options.currentRunStartedAt)), zoneId);
  if (!reference) {
    return empty;
  }

  const currentCheckpointMs = options.currentZoneEntryElapsedMs;
  const checkpointDeltaMs = currentCheckpointMs - reference.checkpointMs;
  const projectedFinishMs = isComparableSavedRun(reference.run) ? Math.max(
    currentRunElapsedMs,
    reference.run.totalElapsedMs + checkpointDeltaMs
  ) : null;
  const bestActElapsedMs = typeof currentAct === 'number'
    ? getActCheckpointMs(reference.run, zoneId, currentAct)
    : null;
  const currentActCheckpointMs = options.currentActStartElapsedMs === undefined ? null
    : Math.max(0, currentCheckpointMs - options.currentActStartElapsedMs);
  const actDeltaMs = currentActCheckpointMs !== null && bestActElapsedMs !== null
    ? currentActCheckpointMs - bestActElapsedMs
    : null;

  return {
    referenceRun: reference.run,
    referenceCheckpointMs: reference.checkpointMs,
    currentCheckpointMs,
    checkpointDeltaMs,
    projectedFinishMs,
    targetDeltaMs: targetRunTimeMs === null || projectedFinishMs === null ? null : projectedFinishMs - targetRunTimeMs,
    currentActElapsedMs,
    bestActElapsedMs,
    actDeltaMs,
    tone: getPaceTone(checkpointDeltaMs)
  };
}

export function formatSignedPaceDuration(deltaMs: number | null): string {
  if (deltaMs === null) {
    return '—';
  }

  if (Math.abs(deltaMs) < 1000) {
    return '±00:00';
  }

  return `${deltaMs < 0 ? '−' : '+'}${formatDuration(Math.abs(deltaMs))}`;
}
