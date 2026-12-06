import type { GameNamesLanguage } from '../shared/types';
import { getCampaignActCount, isGuideInCampaign } from '../shared/campaign-profile';
import {
  buildChecklistViewItems,
  shouldItemBeMissed
} from '../shared/checklist';
import {
  getRunTimerDisplayElapsed
} from '../shared/timers';
import { getDisplayZoneName, getGuideView, getPowerSpikeView } from '../i18n/data';
import { translate } from '../i18n/translations';
import { getCampaignXpGap } from '../shared/campaign-xp';
import type {
  AppLanguage,
  AppSnapshot,
  ChecklistViewItem,
  GuideEntry,
  LevelReminder,
  PowerSpike,
  RunTimerActSplit,
  RunTimerState,
  RunTimerStatus,
  ZoneAct,
  ZoneTimeEntry
} from '../shared/types';

export interface XpStatus {
  shortLabel: string;
  longLabel: string;
  variant: 'ok' | 'low' | 'farm' | 'unknown';
}

type XpStatusSnapshot = Pick<AppSnapshot, 'currentGuideEntry'> & { config: Pick<AppSnapshot['config'], 'currentLevel'> };

type SceneDisplaySnapshot = Pick<AppSnapshot, 'currentGuideEntry' | 'currentZone'>;

export interface RouteZoneStatus {
  guide: GuideEntry;
  status: 'current' | 'missed' | 'completed' | 'visited' | 'pending';
  rewardItems: ChecklistViewItem[];
  missedItems: ChecklistViewItem[];
}

export interface RouteActGroup {
  key: string;
  label: string;
  act: ZoneAct;
  zones: RouteZoneStatus[];
}

export interface RouteProgressState {
  total: number;
  currentCount: number;
  percent: number;
  currentIndex: number;
}

export interface ActTimeRow {
  act: number;
  elapsedMs: number;
  totalElapsedMs: number;
  timestamp: number | null;
  status: 'finished' | 'current';
}

export function getRunElapsedMs(runTimer: RunTimerState, now: number): number {
  return getRunTimerDisplayElapsed(runTimer, now);
}

export function getCurrentActElapsedMsForAct(
  runTimer: RunTimerState,
  currentAct: number | null | undefined,
  now: number
): number | null {
  if (typeof currentAct !== 'number') {
    return null;
  }

  const currentRow = getActTimeRowsFromSplits(runTimer.actSplits, getRunElapsedMs(runTimer, now), {
    currentAct,
    includeCurrentAct: runTimer.status === 'running' || runTimer.status === 'paused',
    currentStatus: runTimer.status
  })
    .reverse()
    .find((row) => row.act === currentAct);

  return currentRow?.elapsedMs ?? null;
}

export function getCurrentActElapsedMs(
  runTimer: RunTimerState,
  guide: GuideEntry | null,
  now: number
): number | null {
  return getCurrentActElapsedMsForAct(
    runTimer,
    guide && typeof guide.act === 'number' ? guide.act : null,
    now
  );
}

function getSortedActSplits(actSplits: RunTimerActSplit[]): RunTimerActSplit[] {
  return [...actSplits]
    .filter(
      (split) =>
        Number.isFinite(split.act) &&
        Number.isFinite(split.elapsedMs) &&
        Number.isFinite(split.timestamp)
    )
    .sort((left, right) => left.act - right.act || left.timestamp - right.timestamp);
}

export function getActTimeRowsFromSplits(
  actSplits: RunTimerActSplit[],
  totalElapsedMs: number,
  options: {
    currentAct?: number | null;
    includeCurrentAct?: boolean;
    currentStatus?: RunTimerStatus;
  } = {}
): ActTimeRow[] {
  const sortedSplits = getSortedActSplits(actSplits);
  const rows: ActTimeRow[] = [];
  let previousTotalElapsedMs = 0;

  for (const split of sortedSplits) {
    const safeTotalElapsedMs = Math.max(previousTotalElapsedMs, split.elapsedMs);
    rows.push({
      act: split.act,
      elapsedMs: Math.max(0, safeTotalElapsedMs - previousTotalElapsedMs),
      totalElapsedMs: safeTotalElapsedMs,
      timestamp: split.timestamp,
      status: 'finished'
    });
    previousTotalElapsedMs = safeTotalElapsedMs;
  }

  const currentAct = options.currentAct ?? null;
  const includeCurrentAct = options.includeCurrentAct ?? false;
  const highestRecordedAct = sortedSplits[sortedSplits.length - 1]?.act ?? 0;

  if (
    includeCurrentAct &&
    currentAct !== null &&
    currentAct > highestRecordedAct &&
    !sortedSplits.some((split) => split.act === currentAct)
  ) {
    const safeTotalElapsedMs = Math.max(previousTotalElapsedMs, totalElapsedMs);
    rows.push({
      act: currentAct,
      elapsedMs: Math.max(0, safeTotalElapsedMs - previousTotalElapsedMs),
      totalElapsedMs: safeTotalElapsedMs,
      timestamp: null,
      status: options.currentStatus === 'finished' ? 'finished' : 'current'
    });
  }

  return rows;
}

/** Separate the route recommendation from the actual area-level gap. */
export function getCampaignXpStatus(
  snapshot: Pick<AppSnapshot, 'currentGuideEntry' | 'currentZone'> & { config: Pick<AppSnapshot['config'], 'currentLevel'> },
  language: AppLanguage = 'ru'
): { shortLabel: string; longLabel: string; penalty: boolean | null } | null {
  if (snapshot.currentZone.sceneKind !== 'gameplay' || !snapshot.currentGuideEntry) return null;
  const gap = getCampaignXpGap(snapshot.config.currentLevel, snapshot.currentZone.areaLevel);
  if (!gap) return {
    shortLabel: translate(language, 'xp.gapUnknownShort'),
    longLabel: translate(language, 'xp.gapUnknownLong'),
    penalty: null
  };
  const values = { area: snapshot.currentZone.areaLevel!, threshold: gap.threshold, excess: gap.excess };
  return {
    shortLabel: translate(language, gap.excess ? 'xp.gapPenaltyShort' : 'xp.gapSafeShort', values),
    longLabel: translate(language, gap.excess ? 'xp.gapPenaltyLong' : 'xp.gapSafeLong', values),
    penalty: gap.excess > 0
  };
}

export function getXpStatus(
  snapshot: XpStatusSnapshot,
  language: AppLanguage = 'ru'
): XpStatus {
  const currentLevel = snapshot.config.currentLevel;
  const guide = snapshot.currentGuideEntry;
  const recommended = guide?.recommended_level ?? null;

  if (!guide || currentLevel === null || recommended === null) {
    return {
      shortLabel: translate(language, 'xp.unknownShort'),
      longLabel: translate(language, 'xp.unknownLong'),
      variant: 'unknown'
    };
  }

  if (guide.is_good_xp_zone && currentLevel < recommended) {
    return {
      shortLabel: translate(language, 'xp.farmShort'),
      longLabel: translate(language, 'xp.farmLong'),
      variant: 'farm'
    };
  }

  if (currentLevel < recommended) {
    return {
      shortLabel: translate(language, 'xp.lowShort'),
      longLabel: translate(language, 'xp.lowLong'),
      variant: 'low'
    };
  }

  if (guide.is_good_xp_zone) {
    return {
      shortLabel: translate(language, 'xp.farmShort'),
      longLabel: translate(language, 'xp.farmLong'),
      variant: 'farm'
    };
  }

  return {
    shortLabel: translate(language, 'xp.okShort'),
    longLabel: translate(language, 'xp.okLong'),
    variant: 'ok'
  };
}

export function getNearestPowerSpike(
  powerSpikes: PowerSpike[],
  currentLevel: number | null,
  maxDelta = 2
): PowerSpike | null {
  if (currentLevel === null) {
    return null;
  }

  return (
    [...powerSpikes]
      .filter((entry) => entry.level >= currentLevel && entry.level - currentLevel <= maxDelta)
      .sort((left, right) => left.level - right.level)[0] ?? null
  );
}

export function getUpcomingVendorReminders(
  reminders: LevelReminder[],
  currentLevel: number | null
): LevelReminder[] {
  if (currentLevel === null) {
    return [...reminders].sort((left, right) => left.level - right.level);
  }

  return reminders
    .filter((entry) => entry.level >= currentLevel)
    .sort((left, right) => left.level - right.level);
}

export function getDismissedReminderHistory(
  reminders: LevelReminder[],
  dismissedIds: string[]
): LevelReminder[] {
  const dismissedSet = new Set(dismissedIds);
  return reminders.filter((entry) => dismissedSet.has(entry.id));
}

export function getSceneDisplayName(
  snapshot: SceneDisplaySnapshot,
  language: AppLanguage = 'ru',
  names?: GameNamesLanguage
): string {
  const currentGuideView = getGuideView(snapshot.currentGuideEntry, language, names);
  const zoneGuideView = getGuideView(snapshot.currentZone.guide, language, names);
  const rawName = snapshot.currentZone.rawZoneName
    ? getDisplayZoneName(snapshot.currentZone.rawZoneName, language, names, true)
    : null;

  if (snapshot.currentZone.sceneKind === 'gameplay') {
    return (
      currentGuideView?.zoneName ??
      zoneGuideView?.zoneName ??
      rawName ??
      translate(language, 'scene.unknownZone')
    );
  }

  return (
    rawName ??
    currentGuideView?.zoneName ??
    translate(language, 'scene.unknownZone')
  );
}

function getRouteRewardItems(guide: GuideEntry, snapshot: AppSnapshot): ChecklistViewItem[] {
  const zoneProgress = snapshot.config.zoneProgress[guide.id];
  const checklist = buildChecklistViewItems(guide, zoneProgress).map((item) => {
    const storedProgress = zoneProgress?.itemStates[item.id] ?? null;

    if (storedProgress?.state === 'missed' && shouldItemBeMissed(item)) {
      return {
        ...item,
        displayState: 'missed' as const,
        detectedBy: storedProgress.detectedBy,
        timestamp: storedProgress.timestamp
      };
    }

    return item;
  });

  return checklist.filter(
    (item) =>
      item.required ||
      item.type === 'boss' ||
      item.autoCompleteMode === 'linked_reward' ||
      item.displayState === 'missed'
  );
}

function isRouteRewardItemDone(item: ChecklistViewItem): boolean {
  return item.displayState === 'done' || item.displayState === 'likely_done';
}

function getRouteZoneStatus(
  guide: GuideEntry,
  snapshot: AppSnapshot,
  visitedZoneIds?: ReadonlySet<string>
): RouteZoneStatus {
  const rewardItems = getRouteRewardItems(guide, snapshot);
  const missedItems = rewardItems.filter((item) => item.displayState === 'missed');
  const completed = rewardItems.length > 0 && rewardItems.every(isRouteRewardItemDone);
  const visited = visitedZoneIds
    ? visitedZoneIds.has(guide.id)
    : snapshot.config.visitedZones.some((entry) => entry.zoneId === guide.id);

  const status: RouteZoneStatus['status'] =
    snapshot.currentGuideEntry?.id === guide.id
      ? 'current'
      : missedItems.length > 0
        ? 'missed'
        : completed
          ? 'completed'
          : visited
            ? 'visited'
            : 'pending';

  return {
    guide,
    status,
    rewardItems,
    missedItems
  };
}


function orderActFiveForRecommendedPowerRoute(zones: RouteZoneStatus[]): RouteZoneStatus[] {
  const khariStart = zones.findIndex((entry) => entry.guide.id === 'interlude_khari_bazaar');
  const kriarStart = zones.findIndex((entry) => entry.guide.id === 'interlude_the_glade');
  const oghamStart = zones.findIndex((entry) => entry.guide.id === 'interlude_refuge');
  const finaleStart = zones.findIndex((entry) => entry.guide.id === 'post_interludes_kingsmarch');

  if (khariStart < 0 || kriarStart <= khariStart || oghamStart <= kriarStart || finaleStart <= oghamStart) {
    return zones;
  }

  return [
    ...zones.slice(kriarStart, oghamStart),
    ...zones.slice(oghamStart, finaleStart),
    ...zones.slice(khariStart, kriarStart),
    ...zones.slice(finaleStart)
  ];
}

export function getRouteActs(
  snapshot: AppSnapshot,
  language: AppLanguage = 'ru'
): RouteActGroup[] {
  const grouped = new Map<string, RouteActGroup>();
  const visitedZoneIds = new Set(snapshot.config.visitedZones.map((entry) => entry.zoneId));

  for (const guide of snapshot.guideEntries.filter((entry) => isGuideInCampaign(entry, snapshot.config.campaignProfile))) {
    const key = guide.act === 'interlude' ? 'interlude' : `act-${guide.act}`;
    const label = guide.act === 'interlude' || (guide.act === 5 && snapshot.config.campaignProfile === 'legacy-0.5')
      ? translate(language, 'route.interludes')
      : translate(language, 'route.act', { act: guide.act });

    if (!grouped.has(key)) {
      grouped.set(key, {
        key,
        label,
        act: guide.act,
        zones: []
      });
    }

    grouped.get(key)!.zones.push(getRouteZoneStatus(guide, snapshot, visitedZoneIds));
  }

  const actFive = snapshot.config.campaignProfile === 'legacy-0.5' ? grouped.get('act-5') : null;
  if (actFive) {
    actFive.zones = orderActFiveForRecommendedPowerRoute(actFive.zones);
  }

  if (snapshot.config.campaignProfile === 'release-1.0') {
    for (let act = 5; act <= getCampaignActCount(snapshot.config.campaignProfile); act += 1) {
      if (grouped.has(`act-${act}`)) continue;
      grouped.set(`act-${act}`, {
        key: `act-${act}`,
        label: translate(language, 'route.act', { act }),
        act,
        zones: [] // Do not invent unreleased zone names or links.
      });
    }
  }

  return [...grouped.values()].sort((left, right) => {
    if (left.act === 'interlude' && right.act === 'interlude') {
      return 0;
    }

    if (left.act === 'interlude') {
      return 1;
    }

    if (right.act === 'interlude') {
      return -1;
    }

    return left.act - right.act;
  });
}

export function getRouteOverviewForAct(
  snapshot: AppSnapshot,
  act: ZoneAct | null,
  language: AppLanguage = 'ru'
): RouteZoneStatus[] {
  if (act === null) {
    return [];
  }

  return getRouteActs(snapshot, language).find((entry) => entry.act === act)?.zones ?? [];
}

export function getRouteProgressState(
  routeZones: RouteZoneStatus[],
  options: {
    isSelectedRouteActCurrent: boolean;
    isSelectedRouteActBeforeCurrent: boolean;
  }
): RouteProgressState {
  const total = routeZones.length;
  const currentIndex = options.isSelectedRouteActCurrent
    ? routeZones.findIndex((entry) => entry.status === 'current')
    : -1;
  const completedCount = options.isSelectedRouteActCurrent
    ? routeZones.filter((entry, index) => (
      entry.status === 'completed' ||
      entry.status === 'visited' ||
      (currentIndex >= 0 && index < currentIndex)
    )).length
    : 0;
  const currentCount = options.isSelectedRouteActBeforeCurrent
    ? total
    : currentIndex >= 0
      ? currentIndex + 1
      : completedCount;
  const percent = total === 0
    ? 0
    : Math.min(100, Math.max(0, (currentCount / total) * 100));

  return {
    total,
    currentCount,
    percent,
    currentIndex
  };
}

export function getCurrentRouteAct(snapshot: AppSnapshot): ZoneAct | null {
  return snapshot.currentGuideEntry?.act ?? snapshot.currentZone.actHint ?? null;
}

export function getRequiredRewardLabelsForZone(
  guide: GuideEntry,
  snapshot: AppSnapshot,
  language: AppLanguage = 'ru'
): string[] {
  const guideView = getGuideView(guide, language, snapshot.config.gameNamesLanguage);
  const translatedChecklist = new Map(
    (guideView?.checklist ?? []).map((item) => [item.id, item.text])
  );

  return getRouteRewardItems(guide, snapshot).map((item) => (
    translatedChecklist.get(item.id) ?? item.text
  ));
}


export function getLongestZones(zoneTimeHistory: ZoneTimeEntry[]): ZoneTimeEntry[] {
  const topRows: ZoneTimeEntry[] = [];

  for (const zone of zoneTimeHistory) {
    if (!Number.isFinite(zone.elapsedMs) || zone.elapsedMs <= 0) {
      continue;
    }

    const insertIndex = topRows.findIndex((candidate) => zone.elapsedMs > candidate.elapsedMs);
    const nextIndex = insertIndex === -1 ? topRows.length : insertIndex;
    if (nextIndex >= 5) {
      continue;
    }

    topRows.splice(nextIndex, 0, zone);
    if (topRows.length > 5) {
      topRows.length = 5;
    }
  }

  return topRows;
}
