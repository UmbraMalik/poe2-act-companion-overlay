import { normalizeDiscordPresence } from '../../shared/discord-presence';
import { normalizeGameNamesLanguage } from '../../shared/game-names-language';
import { isCampaignBonusChoice } from '../../shared/campaign-bonus-choice';
import { isComparableBestRun } from '../../shared/run-completion';
import { RELEASE_CAMPAIGN_PROFILE } from '../../shared/campaign-profile';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { TextDecoder } from 'node:util';
import { diagnosticWarn } from '../diagnostic-logger';
import { basename, dirname, extname, join } from 'node:path';
import {
  CURRENT_CONFIG_SCHEMA_VERSION,
  DEFAULT_CONFIG,
  DEFAULT_RUN_TIMER,
  DEFAULT_TOWN_TIMER,
  DEFAULT_RUN_TIMER_SETTINGS,
  DEFAULT_HOTKEYS
} from '../../shared/defaults';
import type {
  AppConfig,
  AppTheme,
  CampaignBonusProgress,
  ChecklistDetectedBy,
  ChecklistItemProgress,
  ChecklistItemState,
  HotkeySettings,
  MainOverlaySettings,
  OverlayBounds,
  OverlayDensity,
  OverlayScale,
  OverlayTextSize,
  OverlayVisibleSections,
  OverlayLayoutSection,
  OverlayLayoutPreset,
  RunTimerActSplit,
  RunTimerState,
  RunTimerStatus,
  SavedRunHistoryEntry,
  SettingsPatch,
  TownTimerState,
  TownVisitEntry,
  VisualFxIntensity,
  VisitedZoneEntry,
  ZoneTimeEntry
} from '../../shared/types';
import { normalizeHotkeyAccelerator } from '../hotkey-utils';

const OVERLAY_SCALES: OverlayScale[] = [70, 80, 90, 100, 110, 120];
const OVERLAY_TEXT_SIZES: OverlayTextSize[] = [0, 1, 2, 3];
const OVERLAY_DENSITIES: OverlayDensity[] = ['compact', 'normal', 'detailed'];
const VISUAL_FX_INTENSITIES: VisualFxIntensity[] = ['off', 'subtle', 'normal', 'rich'];
const APP_THEMES: AppTheme[] = ['classic', 'dark_fantasy'];
const RUN_TIMER_STATUSES: RunTimerStatus[] = ['not_started', 'armed', 'running', 'paused', 'finished'];
const MAX_SAVED_RUN_ZONE_TIME_HISTORY_ROWS = 240;
const CHECKLIST_ITEM_STATES: ChecklistItemState[] = ['pending', 'current', 'likely_done', 'done', 'missed'];
const CHECKLIST_DETECTED_BY: ChecklistDetectedBy[] = ['log', 'manual', 'zone_leave', 'linked_reward', 'inferred_zone_leave'];
const HOTKEY_KEYS: Array<keyof HotkeySettings> = [
  'toggleTimerPause',
  'openCompanion',
  'toggleOverlayMode'
];

const OVERLAY_BOUNDS_LIMITS = {
  minWidth: 160,
  minHeight: 90,
  maxWidth: 2400,
  maxHeight: 1800,
  minPosition: -10000,
  maxPosition: 10000
};

const COMPANION_BOUNDS_LIMITS = {
  minWidth: 420,
  minHeight: 320,
  maxWidth: 3200,
  maxHeight: 2200,
  minPosition: -10000,
  maxPosition: 10000
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteInteger(value: unknown, min: number, max: number): number | null {
  const numberValue = finiteNumber(value);
  if (numberValue === null) {
    return null;
  }
  return Math.round(clamp(numberValue, min, max));
}

function finiteTimestamp(value: unknown): number | null {
  const numberValue = finiteNumber(value);
  if (numberValue === null || numberValue < 0) {
    return null;
  }
  // Keep timestamps sane enough to prevent broken configs from exploding timer math,
  // but do not reject future league-start values.
  return Math.round(clamp(numberValue, 0, 4_102_444_800_000));
}

function nonNegativeMs(value: unknown): number {
  const numberValue = finiteNumber(value);
  if (numberValue === null || numberValue < 0) {
    return 0;
  }
  return Math.round(clamp(numberValue, 0, 315_360_000_000));
}

function safeString(value: unknown, fallback: string | null = null): string | null {
  return typeof value === 'string' ? value : fallback;
}

function safeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizeEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && allowed.includes(value as T) ? (value as T) : fallback;
}

function normalizeOverlayScale(value: unknown): OverlayScale {
  const numberValue = finiteNumber(value);
  if (numberValue === null) {
    return DEFAULT_CONFIG.overlayScale;
  }

  const clamped = clamp(numberValue, OVERLAY_SCALES[0], OVERLAY_SCALES[OVERLAY_SCALES.length - 1]);
  return OVERLAY_SCALES.reduce((closest, candidate) =>
    Math.abs(candidate - clamped) < Math.abs(closest - clamped) ? candidate : closest
  );
}

function normalizeOverlayTextSize(value: unknown): OverlayTextSize {
  const normalized = finiteInteger(value, OVERLAY_TEXT_SIZES[0], OVERLAY_TEXT_SIZES[OVERLAY_TEXT_SIZES.length - 1]);
  return OVERLAY_TEXT_SIZES.includes(normalized as OverlayTextSize)
    ? (normalized as OverlayTextSize)
    : DEFAULT_CONFIG.overlayTextSize;
}

function normalizeOverlayDensity(value: unknown): OverlayDensity {
  return normalizeEnum(value, OVERLAY_DENSITIES, DEFAULT_CONFIG.overlayDensity);
}

function normalizeVisualFxIntensity(value: unknown): VisualFxIntensity {
  return normalizeEnum(value, VISUAL_FX_INTENSITIES, DEFAULT_CONFIG.visualFxIntensity);
}

function normalizeAppTheme(value: unknown): AppTheme {
  return normalizeEnum(value, APP_THEMES, DEFAULT_CONFIG.theme);
}

function normalizeOverlayOpacity(value: unknown): number {
  const numberValue = finiteNumber(value);
  if (numberValue === null) {
    return DEFAULT_CONFIG.overlayOpacity;
  }
  return Math.round(clamp(numberValue, 0.35, 1) * 100) / 100;
}

function normalizeTargetRunTime(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numberValue = finiteNumber(value);
  if (numberValue === null || numberValue < 10 * 60 * 1000 || numberValue > 72 * 60 * 60 * 1000) {
    return DEFAULT_RUN_TIMER_SETTINGS.targetRunTimeMs;
  }

  return Math.round(numberValue);
}

function normalizeCurrentLevel(value: unknown): number | null {
  if (value === null || value === undefined) {
    return DEFAULT_CONFIG.currentLevel;
  }

  const numberValue = finiteNumber(value);
  if (numberValue === null || numberValue < 1 || numberValue > 100) {
    return DEFAULT_CONFIG.currentLevel;
  }

  return Math.round(numberValue);
}

function normalizeBounds(value: unknown, limits = OVERLAY_BOUNDS_LIMITS): OverlayBounds | null {
  if (!isRecord(value)) {
    return null;
  }

  const x = finiteNumber(value.x);
  const y = finiteNumber(value.y);
  const width = finiteNumber(value.width);
  const height = finiteNumber(value.height);

  if (x === null || y === null || width === null || height === null) {
    return null;
  }

  return {
    x: Math.round(clamp(x, limits.minPosition, limits.maxPosition)),
    y: Math.round(clamp(y, limits.minPosition, limits.maxPosition)),
    width: Math.round(clamp(width, limits.minWidth, limits.maxWidth)),
    height: Math.round(clamp(height, limits.minHeight, limits.maxHeight))
  };
}

function normalizeOverlayVisibleSections(value: unknown): OverlayVisibleSections {
  const source = isRecord(value) ? value : {};
  return Object.fromEntries(
    Object.entries(DEFAULT_CONFIG.overlayVisibleSections).map(([key, fallback]) => [
      key,
      safeBoolean(source[key], fallback)
    ])
  ) as unknown as OverlayVisibleSections;
}

const OVERLAY_LAYOUT_SECTIONS: OverlayLayoutSection[] = ['zoneInfo', 'route', 'nearby', 'tips'];

function normalizeOverlayLayoutOrder(value: unknown): OverlayLayoutSection[] {
  const entries = Array.isArray(value) ? value.filter((entry): entry is OverlayLayoutSection =>
    typeof entry === 'string' && OVERLAY_LAYOUT_SECTIONS.includes(entry as OverlayLayoutSection)) : [];
  return [...new Set([...entries, ...OVERLAY_LAYOUT_SECTIONS])];
}

function normalizeOverlaySavedLayouts(value: unknown): OverlayLayoutPreset[] {
  if (!Array.isArray(value)) return [];
  const names = new Set<string>();
  return value.flatMap((entry): OverlayLayoutPreset[] => {
    if (!isRecord(entry) || typeof entry.name !== 'string') return [];
    const name = entry.name.trim().slice(0, 48);
    if (!name || names.has(name.toLocaleLowerCase())) return [];
    names.add(name.toLocaleLowerCase());
    return [{ name, order: normalizeOverlayLayoutOrder(entry.order),
      visibleSections: normalizeOverlayVisibleSections(entry.visibleSections) }];
  }).slice(0, 8);
}

function normalizeMainOverlaySettings(value: unknown): MainOverlaySettings {
  const source = isRecord(value) ? value : {};
  return {
    showOverlaySkip: safeBoolean(source.showOverlaySkip, DEFAULT_CONFIG.mainOverlaySettings.showOverlaySkip),
    showOverlayCriticalImportant: safeBoolean(
      source.showOverlayCriticalImportant,
      DEFAULT_CONFIG.mainOverlaySettings.showOverlayCriticalImportant
    ),
    showOverlayBossTip: safeBoolean(source.showOverlayBossTip, DEFAULT_CONFIG.mainOverlaySettings.showOverlayBossTip),
    showOverlayVendorReminder: safeBoolean(
      source.showOverlayVendorReminder,
      DEFAULT_CONFIG.mainOverlaySettings.showOverlayVendorReminder
    ),
    showOverlayXpStatus: safeBoolean(source.showOverlayXpStatus, DEFAULT_CONFIG.mainOverlaySettings.showOverlayXpStatus),
    showOverlayPowerSpike: safeBoolean(
      source.showOverlayPowerSpike,
      DEFAULT_CONFIG.mainOverlaySettings.showOverlayPowerSpike
    ),
    overlayMode: source.overlayMode === 'timer_only' ? 'timer_only' : DEFAULT_CONFIG.mainOverlaySettings.overlayMode,
    overlayTimerOnlyMode: safeBoolean(
      source.overlayTimerOnlyMode,
      DEFAULT_CONFIG.mainOverlaySettings.overlayTimerOnlyMode
    )
  };
}

function normalizeHotkeys(value: unknown): HotkeySettings {
  const source = isRecord(value) ? value : {};
  return Object.fromEntries(
    HOTKEY_KEYS.map((key) => {
      const raw = source[key];
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      return [key, trimmed && normalizeHotkeyAccelerator(trimmed) ? trimmed : DEFAULT_HOTKEYS[key]];
    })
  ) as unknown as HotkeySettings;
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function normalizeChecklistItemState(value: unknown): ChecklistItemState | null {
  return typeof value === 'string' && CHECKLIST_ITEM_STATES.includes(value as ChecklistItemState)
    ? value as ChecklistItemState
    : null;
}

function normalizeChecklistDetectedBy(value: unknown): ChecklistDetectedBy | null {
  return typeof value === 'string' && CHECKLIST_DETECTED_BY.includes(value as ChecklistDetectedBy)
    ? value as ChecklistDetectedBy
    : null;
}

function normalizeChecklistItemProgress(value: unknown): ChecklistItemProgress | null {
  if (!isRecord(value)) {
    return null;
  }

  const state = normalizeChecklistItemState(value.state);
  const detectedBy = normalizeChecklistDetectedBy(value.detectedBy);
  const timestamp = safeString(value.timestamp, null);

  if (!state || !detectedBy || !timestamp) {
    return null;
  }

  return {
    state,
    timestamp,
    detectedBy,
    originalText: safeString(value.originalText, '') ?? ''
  };
}

function normalizeChecklistItemStates(value: unknown): Record<string, ChecklistItemProgress> {
  if (!isRecord(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([itemId, progress]) => {
      const normalized = normalizeChecklistItemProgress(progress);
      return normalized ? [[itemId, normalized]] : [];
    })
  );
}

function normalizeCampaignBonusProgressEntry(bonusId: string, value: unknown): CampaignBonusProgress | null {
  // Retired in 1.0; discard even a previously manual mark, including archived progress.
  if (bonusId === 'int2_kima_pillar_choice' || !isRecord(value) || value.state !== 'done') {
    return null;
  }

  const detectedBy =
    value.detectedBy === 'log' ||
    value.detectedBy === 'manual' ||
    value.detectedBy === 'context' ||
    value.detectedBy === 'unknown'
      ? value.detectedBy
      : value.detectedBy === undefined
        ? 'unknown'
        : null;
  const timestamp = safeString(value.timestamp, null);

  if (!detectedBy || !timestamp) {
    return null;
  }

  return {
    state: 'done',
    timestamp,
    detectedBy,
    ...(typeof value.logLine === 'string' ? { logLine: value.logLine } : {}),
    ...(isCampaignBonusChoice(bonusId, value.selectedChoice) ? { selectedChoice: value.selectedChoice } : {})
  };
}

function normalizeCampaignBonusProgress(value: unknown): Record<string, CampaignBonusProgress> {
  if (!isRecord(value)) {
    return { ...DEFAULT_CONFIG.campaignBonusProgress };
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([bonusId, progress]) => {
      const normalized = normalizeCampaignBonusProgressEntry(bonusId, progress);
      return normalized ? [[bonusId, normalized]] : [];
    })
  );
}

function normalizeLevelRemindersState(value: unknown): AppConfig['levelRemindersState'] {
  const source = isRecord(value) ? value : {};
  return {
    shown: normalizeStringArray(source.shown),
    dismissed: normalizeStringArray(source.dismissed),
    activeLevelReminderId: safeString(source.activeLevelReminderId, DEFAULT_CONFIG.levelRemindersState.activeLevelReminderId)
  };
}

function normalizeRunTimerActSplit(value: unknown): RunTimerActSplit | null {
  if (!isRecord(value)) {
    return null;
  }

  const act = finiteInteger(value.act, 1, 10);
  const timestamp = finiteTimestamp(value.timestamp);
  if (act === null || timestamp === null) {
    return null;
  }

  return {
    act,
    elapsedMs: nonNegativeMs(value.elapsedMs),
    timestamp
  };
}

function normalizeRunTimer(value: unknown): RunTimerState {
  const source = isRecord(value) ? value : {};
  return {
    ...DEFAULT_RUN_TIMER,
    ...(typeof source.startedAct === 'number' && Number.isInteger(source.startedAct) ? { startedAct: source.startedAct } : {}),
    ...(typeof source.runId === 'string' ? { runId: source.runId } : {}),
    ...(source.zoneHistoryIncomplete === true ? { zoneHistoryIncomplete: true as const } : {}),
    ...(source.recoveryUncertain === true ? { recoveryUncertain: true as const } : {}),
    ...(isRecord(source.activityCheckpoint) && finiteTimestamp(source.activityCheckpoint.at) !== null ? {
      activityCheckpoint: { at: finiteTimestamp(source.activityCheckpoint.at)!,
        elapsedMs: nonNegativeMs(source.activityCheckpoint.elapsedMs),
        zoneElapsedMs: nonNegativeMs(source.activityCheckpoint.zoneElapsedMs) }
    } : {}),
    ...(finiteNumber(source.zoneEnteredElapsedMs) !== null ? { zoneEnteredElapsedMs: nonNegativeMs(source.zoneEnteredElapsedMs) } : {}),
    ...(isRecord(source.timedZone) && typeof source.timedZone.zoneId === 'string' &&
      typeof source.timedZone.zone_ru === 'string' && (typeof source.timedZone.act === 'number' || source.timedZone.act === 'interlude') ? {
        timedZone: { zoneId: source.timedZone.zoneId, zone_ru: source.timedZone.zone_ru, act: source.timedZone.act }
      } : {}),
    ...(source.mixedCampaignProfiles === true ? { mixedCampaignProfiles: true as const } : {}),
    ...(source.finishReason === 'manual' || source.finishReason === 'endgame_t15' ? { finishReason: source.finishReason } : {}),
    status: normalizeEnum(source.status, RUN_TIMER_STATUSES, DEFAULT_RUN_TIMER.status),
    elapsedMs: nonNegativeMs(source.elapsedMs),
    startedAt: finiteTimestamp(source.startedAt),
    resumedAt: finiteTimestamp(source.resumedAt),
    pausedAt: finiteTimestamp(source.pausedAt),
    finishedAt: finiteTimestamp(source.finishedAt),
    lastZoneEnteredAt: finiteTimestamp(source.lastZoneEnteredAt),
    currentZoneElapsedMs: nonNegativeMs(source.currentZoneElapsedMs),
    currentZoneStartedAt: finiteTimestamp(source.currentZoneStartedAt),
    pauseReason: source.pauseReason === 'manual' ? 'manual' : null,
    pauseCount: finiteInteger(source.pauseCount, 0, 100000) ?? DEFAULT_RUN_TIMER.pauseCount,
    actSplits: Array.isArray(source.actSplits)
      ? source.actSplits.map(normalizeRunTimerActSplit).filter((split): split is RunTimerActSplit => split !== null)
      : [...DEFAULT_RUN_TIMER.actSplits]
  };
}

function normalizeTownVisit(value: unknown): TownVisitEntry | null {
  if (!isRecord(value) || typeof value.townName !== 'string') {
    return null;
  }

  const enteredAt = finiteTimestamp(value.enteredAt);
  if (enteredAt === null) {
    return null;
  }

  return {
    townName: value.townName,
    enteredAt,
    leftAt: finiteTimestamp(value.leftAt),
    elapsedMs: nonNegativeMs(value.elapsedMs)
  };
}

function normalizeTownTimer(value: unknown): TownTimerState {
  const source = isRecord(value) ? value : {};
  return {
    ...DEFAULT_TOWN_TIMER,
    isInTown: safeBoolean(source.isInTown, DEFAULT_TOWN_TIMER.isInTown),
    currentTownName: safeString(source.currentTownName, DEFAULT_TOWN_TIMER.currentTownName),
    townEnteredAt: finiteTimestamp(source.townEnteredAt),
    currentTownElapsedMs: nonNegativeMs(source.currentTownElapsedMs),
    totalTownElapsedMs: nonNegativeMs(source.totalTownElapsedMs),
    townVisits: Array.isArray(source.townVisits)
      ? source.townVisits.map(normalizeTownVisit).filter((visit): visit is TownVisitEntry => visit !== null)
      : [...DEFAULT_TOWN_TIMER.townVisits]
  };
}

function normalizeRunTimerSettings(value: unknown): AppConfig['runTimerSettings'] {
  const source = isRecord(value) ? value : {};
  return {
    ...DEFAULT_RUN_TIMER_SETTINGS,
    autoStartMode: source.autoStartMode === 'manual' ? 'manual' : 'scheduled_time',
    leagueStartAt: finiteTimestamp(source.leagueStartAt),
    leagueStartTimeLabel: safeString(source.leagueStartTimeLabel, DEFAULT_RUN_TIMER_SETTINGS.leagueStartTimeLabel),
    targetRunTimeMs: normalizeTargetRunTime(source.targetRunTimeMs),
    autoStart: safeBoolean(source.autoStart, DEFAULT_RUN_TIMER_SETTINGS.autoStart),
    showCountdownBeforeStart: safeBoolean(
      source.showCountdownBeforeStart,
      DEFAULT_RUN_TIMER_SETTINGS.showCountdownBeforeStart
    ),
    showZoneTimer: safeBoolean(source.showZoneTimer, DEFAULT_RUN_TIMER_SETTINGS.showZoneTimer),
    showActTimer: safeBoolean(source.showActTimer, DEFAULT_RUN_TIMER_SETTINGS.showActTimer)
  };
}

function normalizeVisitedZones(value: unknown): VisitedZoneEntry[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_CONFIG.visitedZones];
  }

  return value.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.zoneId !== 'string' || typeof entry.zone_ru !== 'string') {
      return [];
    }

    const firstEnteredAt = finiteTimestamp(entry.firstEnteredAt);
    const lastEnteredAt = finiteTimestamp(entry.lastEnteredAt);
    const visitCount = finiteInteger(entry.visitCount, 1, 100000);
    if (firstEnteredAt === null || lastEnteredAt === null || visitCount === null) {
      return [];
    }

    const act = typeof entry.act === 'number' || entry.act === 'interlude' ? entry.act : 'interlude';
    return [{
      zoneId: entry.zoneId,
      zone_ru: entry.zone_ru,
      act,
      firstEnteredAt,
      lastEnteredAt,
      visitCount
    }];
  });
}

function normalizeZoneTimeHistory(value: unknown): ZoneTimeEntry[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_CONFIG.zoneTimeHistory];
  }

  return value.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.zoneId !== 'string' || typeof entry.zone_ru !== 'string') {
      return [];
    }

    const enteredAt = finiteTimestamp(entry.enteredAt);
    const leftAt = finiteTimestamp(entry.leftAt);
    if (enteredAt === null || leftAt === null) {
      return [];
    }

    const act = typeof entry.act === 'number' || entry.act === 'interlude' ? entry.act : 'interlude';
    return [{
      zoneId: entry.zoneId,
      zone_ru: entry.zone_ru,
      act,
      elapsedMs: nonNegativeMs(entry.elapsedMs),
      ...(finiteNumber(entry.runElapsedAtEntryMs) !== null ? { runElapsedAtEntryMs: nonNegativeMs(entry.runElapsedAtEntryMs) } : {}),
      enteredAt,
      leftAt
    }];
  });
}

function normalizeZoneProgress(value: unknown): AppConfig['zoneProgress'] {
  const rawZoneProgress = isRecord(value) ? value : DEFAULT_CONFIG.zoneProgress;
  return Object.fromEntries(
    Object.entries(rawZoneProgress).flatMap(([zoneId, zoneProgress]) => {
      if (!isRecord(zoneProgress)) {
        return [];
      }
      return [[
        zoneId,
        {
          itemStates: normalizeChecklistItemStates(zoneProgress.itemStates),
          likelyDoneKeywords: normalizeStringArray(zoneProgress.likelyDoneKeywords),
          lastVisitedAt: safeString(zoneProgress.lastVisitedAt, null)
        }
      ]];
    })
  );
}

function normalizeRunProgress(progress: Record<string, unknown>) {
  return {
    lastZoneName: safeString(progress.lastZoneName, null),
    currentLevel: normalizeCurrentLevel(progress.currentLevel),
    zoneProgress: normalizeZoneProgress(progress.zoneProgress),
    visitedZones: normalizeVisitedZones(progress.visitedZones),
    campaignBonusProgress: normalizeCampaignBonusProgress(progress.campaignBonusProgress),
    levelRemindersState: normalizeLevelRemindersState(progress.levelRemindersState)
  };
}

export function normalizeSavedRunHistoryEntry(value: unknown): SavedRunHistoryEntry | null {
  if (!isRecord(value) || value.campaignProfile !== RELEASE_CAMPAIGN_PROFILE ||
      (isRecord(value.runTimer) && value.runTimer.mixedCampaignProfiles === true)) {
    return null;
  }

  const id = safeString(value.id, null);
  const savedAt = finiteTimestamp(value.savedAt);
  if (!id || savedAt === null) {
    return null;
  }

  const currentAct = typeof value.currentAct === 'number' || value.currentAct === 'interlude'
    ? value.currentAct
    : null;
  const runTimer = normalizeRunTimer(value.runTimer);
  const totalElapsedMs = nonNegativeMs(value.totalElapsedMs);

  return {
    campaignProfile: RELEASE_CAMPAIGN_PROFILE,
    id,
    label: safeString(value.label, '') ?? '',
    savedAt,
    totalElapsedMs,
    currentAct,
    status: normalizeEnum(value.status, RUN_TIMER_STATUSES, runTimer.status),
    actSplits: Array.isArray(value.actSplits)
      ? value.actSplits.map(normalizeRunTimerActSplit).filter((split): split is RunTimerActSplit => split !== null)
      : [...runTimer.actSplits],
    longestZones: normalizeZoneTimeHistory(value.longestZones),
    zoneTimeHistory: normalizeZoneTimeHistory(value.zoneTimeHistory),
    ...(value.zoneHistoryIncomplete === true || (Array.isArray(value.zoneTimeHistory) &&
      value.zoneTimeHistory.length === MAX_SAVED_RUN_ZONE_TIME_HISTORY_ROWS &&
      value.zoneTimeHistory.some(row => !isRecord(row) || row.runElapsedAtEntryMs === undefined))
      ? { zoneHistoryIncomplete: true as const } : {}),
    ...(isRecord(value.progress) ? { progress: normalizeRunProgress(value.progress) } : {}),
    ...(isRecord(value.recoveryProgress) ? { recoveryProgress: normalizeRunProgress(value.recoveryProgress) } : {}),
    runTimer: {
      ...runTimer,
      elapsedMs: runTimer.elapsedMs > 0 ? runTimer.elapsedMs : totalElapsedMs
    }
  };
}

export function normalizeAppConfig(config: Partial<AppConfig> = {}): AppConfig {
  return normalizeAppConfigInternal(config);
}

// Only ConfigStore may reuse its own previously normalized history. Untrusted
// config loads and explicit history changes must still normalize every entry.
function normalizeAppConfigInternal(config: Partial<AppConfig>, normalizedHistory?: AppConfig['runHistory']): AppConfig {
  const sourceConfig: Record<string, unknown> = isRecord(config) ? config : {};
  // Untagged saves predate campaign profiles; never reinterpret their splits,
  // checklist or rewards as 1.0. Preserve unrelated user preferences.
  const retiredCampaign = (sourceConfig.campaignProfile !== RELEASE_CAMPAIGN_PROFILE &&
    Object.keys(sourceConfig).length > 0) ||
    (isRecord(sourceConfig.runTimer) && sourceConfig.runTimer.mixedCampaignProfiles === true);
  const rawConfig: Record<string, unknown> = retiredCampaign ? {
    ...sourceConfig,
    lastZoneName: null, currentLevel: null, zoneProgress: {}, visitedZones: [],
    zoneTimeHistory: [], campaignBonusProgress: {}, lastRunSummary: null,
    levelRemindersState: DEFAULT_CONFIG.levelRemindersState,
    runTimer: DEFAULT_RUN_TIMER, townTimer: DEFAULT_TOWN_TIMER,
    ignoreExistingLogOnNextStart: Boolean(sourceConfig.lastZoneName || sourceConfig.runTimer || sourceConfig.logFilePath),
    runTimerSettings: { ...normalizeRunTimerSettings(sourceConfig.runTimerSettings), autoStart: false }
  } : sourceConfig;
  const mergedZoneProgress = normalizeZoneProgress(rawConfig.zoneProgress);

  const bestRun = null; // The unversioned record belongs to retired 0.5.
  const savedBestRuns = isRecord(rawConfig.bestRunsByProfile) ? rawConfig.bestRunsByProfile : {};
  const bestRunsByProfile: AppConfig['bestRunsByProfile'] = {};
  for (const profile of [RELEASE_CAMPAIGN_PROFILE] as const) {
    const source = savedBestRuns[profile];
    if (isRecord(source)) {
      const candidate = {
        totalElapsedMs: nonNegativeMs(source.totalElapsedMs),
        finishedAt: finiteTimestamp(source.finishedAt) ?? 0,
        actSplits: Array.isArray(source.actSplits)
          ? source.actSplits.map(normalizeRunTimerActSplit).filter((split): split is RunTimerActSplit => split !== null)
          : []
      };
      if (isComparableBestRun(candidate, profile)) bestRunsByProfile[profile] = candidate;
    }
  }
  const lastRunSummary = isRecord(rawConfig.lastRunSummary)
    ? {
        totalElapsedMs: nonNegativeMs(rawConfig.lastRunSummary.totalElapsedMs),
        finishedAt: finiteTimestamp(rawConfig.lastRunSummary.finishedAt) ?? 0,
        actSplits: Array.isArray(rawConfig.lastRunSummary.actSplits)
          ? rawConfig.lastRunSummary.actSplits.map(normalizeRunTimerActSplit).filter((split): split is RunTimerActSplit => split !== null)
          : [],
        missedRequiredRewards: normalizeStringArray(rawConfig.lastRunSummary.missedRequiredRewards),
        skippedRequiredItems: normalizeStringArray(rawConfig.lastRunSummary.skippedRequiredItems),
        unfinishedChecklistItems: normalizeStringArray(rawConfig.lastRunSummary.unfinishedChecklistItems),
        pauseCount: finiteInteger(rawConfig.lastRunSummary.pauseCount, 0, 100000) ?? 0,
        longestZones: normalizeZoneTimeHistory(rawConfig.lastRunSummary.longestZones),
        townTimeTotalMs: nonNegativeMs(rawConfig.lastRunSummary.townTimeTotalMs),
        isNewPb: safeBoolean(rawConfig.lastRunSummary.isNewPb, false) &&
          isComparableBestRun(bestRunsByProfile[RELEASE_CAMPAIGN_PROFILE], RELEASE_CAMPAIGN_PROFILE) &&
          bestRunsByProfile[RELEASE_CAMPAIGN_PROFILE]?.finishedAt === rawConfig.lastRunSummary.finishedAt
      }
    : DEFAULT_CONFIG.lastRunSummary;

  const runHistory = normalizedHistory ?? (Array.isArray(rawConfig.runHistory)
    ? rawConfig.runHistory
        .map(normalizeSavedRunHistoryEntry)
        .filter((entry): entry is SavedRunHistoryEntry => entry !== null)
    : [...DEFAULT_CONFIG.runHistory]);

  return {
    ...DEFAULT_CONFIG,
    configSchemaVersion: CURRENT_CONFIG_SCHEMA_VERSION,
    campaignProfile: RELEASE_CAMPAIGN_PROFILE,
    gameNamesLanguage: normalizeGameNamesLanguage(rawConfig.gameNamesLanguage),
    appLanguage: rawConfig.appLanguage === 'en' ? 'en' : DEFAULT_CONFIG.appLanguage,
    logFilePath: safeString(rawConfig.logFilePath, DEFAULT_CONFIG.logFilePath),
    logFileSelectionMode:
      rawConfig.logFileSelectionMode === 'auto' || rawConfig.logFileSelectionMode === 'manual'
        ? rawConfig.logFileSelectionMode
        : DEFAULT_CONFIG.logFileSelectionMode,
    lastZoneName: safeString(rawConfig.lastZoneName, DEFAULT_CONFIG.lastZoneName),
    ignoreExistingLogOnNextStart: safeBoolean(
      rawConfig.ignoreExistingLogOnNextStart,
      DEFAULT_CONFIG.ignoreExistingLogOnNextStart
    ),
    currentLevel: normalizeCurrentLevel(rawConfig.currentLevel),
    overlayBounds: normalizeBounds(rawConfig.overlayBounds),
    overlayCompactBounds: normalizeBounds(rawConfig.overlayCompactBounds),
    overlayTimerOnlyBounds: normalizeBounds(rawConfig.overlayTimerOnlyBounds),
    overlayOpacity: normalizeOverlayOpacity(rawConfig.overlayOpacity),
    overlayMovementLocked: safeBoolean(rawConfig.overlayMovementLocked, DEFAULT_CONFIG.overlayMovementLocked),
    realtimePriorityEnabled: safeBoolean(rawConfig.realtimePriorityEnabled, DEFAULT_CONFIG.realtimePriorityEnabled),
    discordPresence: normalizeDiscordPresence(rawConfig.discordPresence),
    overlayScale: normalizeOverlayScale(rawConfig.overlayScale),
    overlayTextSize: normalizeOverlayTextSize(rawConfig.overlayTextSize),
    overlayDensity: normalizeOverlayDensity(rawConfig.overlayDensity),
    visualFxIntensity: normalizeVisualFxIntensity(rawConfig.visualFxIntensity),
    overlayEffectsEnabled: safeBoolean(rawConfig.overlayEffectsEnabled, DEFAULT_CONFIG.overlayEffectsEnabled),
    overlayActColorsEnabled: safeBoolean(rawConfig.overlayActColorsEnabled, DEFAULT_CONFIG.overlayActColorsEnabled),
    theme: normalizeAppTheme(rawConfig.theme),
    themePreferencePrompted: safeBoolean(rawConfig.themePreferencePrompted, DEFAULT_CONFIG.themePreferencePrompted),
    setupWizardCompleted: safeBoolean(
      rawConfig.setupWizardCompleted,
      DEFAULT_CONFIG.setupWizardCompleted
    ),
    overlayDebugLayoutEnabled: safeBoolean(
      rawConfig.overlayDebugLayoutEnabled,
      DEFAULT_CONFIG.overlayDebugLayoutEnabled
    ),
    overlayVisibleSections: normalizeOverlayVisibleSections(rawConfig.overlayVisibleSections),
    overlayLayoutOrder: normalizeOverlayLayoutOrder(rawConfig.overlayLayoutOrder),
    overlaySavedLayouts: normalizeOverlaySavedLayouts(rawConfig.overlaySavedLayouts),
    mainOverlaySettings: normalizeMainOverlaySettings(rawConfig.mainOverlaySettings),
    devPanelEnabled: safeBoolean(rawConfig.devPanelEnabled, DEFAULT_CONFIG.devPanelEnabled),
    hotkeys: normalizeHotkeys(rawConfig.hotkeys),
    companionBounds: normalizeBounds(rawConfig.companionBounds, COMPANION_BOUNDS_LIMITS),
    companionAlwaysOnTop: safeBoolean(rawConfig.companionAlwaysOnTop, DEFAULT_CONFIG.companionAlwaysOnTop),
    zoneProgress: mergedZoneProgress,
    visitedZones: normalizeVisitedZones(rawConfig.visitedZones),
    zoneTimeHistory: normalizeZoneTimeHistory(rawConfig.zoneTimeHistory),
    bestRun,
    bestRunsByProfile,
    lastRunSummary,
    runHistory,
    levelRemindersState: normalizeLevelRemindersState(rawConfig.levelRemindersState),
    runTimer: normalizeRunTimer(rawConfig.runTimer),
    townTimer: normalizeTownTimer(rawConfig.townTimer),
    runTimerSettings: normalizeRunTimerSettings(rawConfig.runTimerSettings),
    campaignBonusProgress: normalizeCampaignBonusProgress(rawConfig.campaignBonusProgress)
  };
}

type ConfigCandidate =
  | { kind: 'missing' }
  | { kind: 'corrupt'; raw: Buffer }
  | { kind: 'valid'; raw: Buffer; parsed: Partial<AppConfig> };

// Only actual missing files and invalid contents are recoverable. Access errors,
// sharing violations and other I/O failures must never be interpreted as an
// empty profile and written back over the user's data.
function hasValidRunData(config: Record<string, unknown>): boolean {
  const hasValidSplits = (value: unknown) => Array.isArray(value) && value.every(split =>
    isRecord(split) && Number.isInteger(split.act) && finiteTimestamp(split.timestamp) !== null &&
    typeof split.elapsedMs === 'number' && Number.isFinite(split.elapsedMs) && split.elapsedMs >= 0);
  const hasValidTimer = (timer: unknown) => isRecord(timer) &&
    (timer.status === undefined || RUN_TIMER_STATUSES.includes(timer.status as RunTimerStatus)) &&
    (timer.actSplits === undefined || hasValidSplits(timer.actSplits)) &&
    (timer.elapsedMs === undefined || (typeof timer.elapsedMs === 'number' && Number.isFinite(timer.elapsedMs) && timer.elapsedMs >= 0));
  const hasValidZones = (value: unknown) => Array.isArray(value) && value.every(zone =>
    isRecord(zone) && typeof zone.zoneId === 'string' && typeof zone.zone_ru === 'string' &&
    finiteTimestamp(zone.enteredAt) !== null && finiteTimestamp(zone.leftAt) !== null &&
    typeof zone.elapsedMs === 'number' && Number.isFinite(zone.elapsedMs) && zone.elapsedMs >= 0);
  if (config.runTimer !== undefined && !hasValidTimer(config.runTimer)) return false;
  if (config.zoneTimeHistory !== undefined && !hasValidZones(config.zoneTimeHistory)) return false;
  if (config.runHistory === undefined) return true;
  return Array.isArray(config.runHistory) && config.runHistory.every(entry =>
    isRecord(entry) && (config.configSchemaVersion !== CURRENT_CONFIG_SCHEMA_VERSION ||
      (typeof entry.id === 'string' && finiteTimestamp(entry.savedAt) !== null && hasValidTimer(entry.runTimer))) &&
    (entry.actSplits === undefined || hasValidSplits(entry.actSplits)) &&
    (entry.zoneTimeHistory === undefined || hasValidZones(entry.zoneTimeHistory)));
}

function readPrimaryBytes(path: string): Buffer | null {
  try { return readFileSync(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function readConfigCandidate(path: string): ConfigCandidate {
  const raw = readPrimaryBytes(path);
  if (raw === null) return { kind: 'missing' };
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch (error) {
    if (error instanceof TypeError) return { kind: 'corrupt', raw };
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return { kind: 'corrupt', raw };
    throw error;
  }
  if (!isRecord(parsed) || !Object.keys(DEFAULT_CONFIG).some(key => Object.prototype.hasOwnProperty.call(parsed, key))) {
    return { kind: 'corrupt', raw };
  }
  if (typeof parsed.configSchemaVersion === 'number' && parsed.configSchemaVersion > CURRENT_CONFIG_SCHEMA_VERSION) {
    throw new Error('Config was written by a newer application version. Refusing to overwrite it.');
  }
  if (!hasValidRunData(parsed)) return { kind: 'corrupt', raw };
  return { kind: 'valid', raw, parsed: parsed as Partial<AppConfig> };
}

// Flush contents before atomic replacement. Temporary files are never read as
// committed state; an interrupted write cannot become a valid saved run.
function writeSyncedFile(path: string, raw: string | Buffer, flags: 'w' | 'wx'): void {
  const fd = openSync(path, flags, 0o600);
  try {
    writeFileSync(fd, raw, 'utf8');
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

// A short, bounded retry tolerates transient file locks, notably on Windows.
// Retry the rename independently: the already synced temp file stays intact.
const CONFIG_WRITE_RETRY_ATTEMPTS = 5;

function retryConfigWrite(operation: () => void): void {
  for (let attempt = 0; ; attempt += 1) {
    try {
      operation();
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (attempt + 1 >= CONFIG_WRITE_RETRY_ATTEMPTS ||
          (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
        throw error;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5 * 2 ** attempt);
    }
  }
}

function atomicWriteConfig(path: string, raw: string | Buffer): void {
  const tempPath = path + '.' + randomUUID() + '.tmp';
  try {
    retryConfigWrite(() => writeSyncedFile(tempPath, raw, 'wx'));
    retryConfigWrite(() => renameSync(tempPath, path));
  } catch (error) {
    try { rmSync(tempPath, { force: true }); } catch { /* Preserve the original failure. */ }
    throw error;
  }
  // On POSIX, also flush the directory entry where supported. The rename has
  // already committed, so a directory-sync failure must not roll memory back.
  // Windows does not support opening a directory this way in Node.
  if (process.platform !== 'win32') {
    try {
      const fd = openSync(dirname(path), 'r');
      try { fsyncSync(fd); } finally { closeSync(fd); }
    } catch (error) {
      diagnosticWarn('config-store', 'Directory sync unavailable after config replacement', { code: (error as NodeJS.ErrnoException).code });
    }
  }
}

export class ConfigStore {
  private readonly configPath: string;
  private readonly backupPath: string;
  private config: AppConfig = { ...DEFAULT_CONFIG };
  private needsPersist = false;
  private pendingMigrationSource: Buffer | null = null;
  // The exact bytes of the last committed, validated config. Never rotate a
  // corrupt primary or a partially written candidate into the recovery file.
  private lastCommittedJson: string | Buffer | null = null;
  private expectedPrimary: Buffer | null = null;
  private recoveryStatus: 'restored' | 'defaults' | null = null;

  constructor(configPath: string) {
    this.configPath = configPath;
    this.backupPath = `${configPath}.bak`;
  }

  getRecoveryStatus(): typeof this.recoveryStatus {
    return this.recoveryStatus;
  }

  load(): AppConfig {
    return this.withWriteOwnership(() => this.loadOwned());
  }

  private loadOwned(): AppConfig {
    this.recoveryStatus = null;
    this.needsPersist = false;
    this.lastCommittedJson = null;
    this.pendingMigrationSource = null;
    const primary = readConfigCandidate(this.configPath);
    this.expectedPrimary = primary.kind === 'missing' ? null : primary.raw;
    if (primary.kind === 'valid') {
      this.config = normalizeAppConfig(primary.parsed);
      this.lastCommittedJson = primary.raw;
      if (primary.parsed.configSchemaVersion !== CURRENT_CONFIG_SCHEMA_VERSION) {
        this.pendingMigrationSource = primary.raw;
        try {
          this.save();
        } catch {
          // Keep migrated data in memory and retry even an unchanged update.
          this.needsPersist = true;
        }
      } else if (!existsSync(this.backupPath)) {
        this.seedBackup(primary.raw);
      }
      return this.get();
    }

    const backup = readConfigCandidate(this.backupPath);
    if (primary.kind === 'corrupt') this.preserveCorruptConfig(this.configPath, primary.raw);
    if (backup.kind === 'corrupt') this.preserveCorruptConfig(this.backupPath, backup.raw);
    if (backup.kind === 'valid') {
      this.config = normalizeAppConfig(backup.parsed);
      this.lastCommittedJson = backup.raw;
      if (backup.parsed.configSchemaVersion !== CURRENT_CONFIG_SCHEMA_VERSION) {
        this.pendingMigrationSource = backup.raw;
      }
      this.save();
      this.recoveryStatus = 'restored';
      diagnosticWarn('config-store', 'Recovered config from last known good backup');
    } else {
      // Preserve damaged files first. If preserving them fails, throw rather
      // than overwriting the only remaining copy. A truly fresh install needs
      // no recovery and starts with defaults as before.
      this.config = normalizeAppConfig();
      this.save();
      if (primary.kind === 'corrupt' || backup.kind === 'corrupt') {
        this.recoveryStatus = 'defaults';
        diagnosticWarn('config-store', 'No valid config backup; preserved damaged files before initializing defaults');
      }
    }
    return this.get();
  }

  get(): AppConfig {
    return JSON.parse(JSON.stringify(this.config)) as AppConfig;
  }

  private staging = false;

  /** A log line can change the timer, visit history and rewards together. */
  transaction(action: () => void): void {
    if (this.staging) { action(); return; }
    const before = this.config;
    this.staging = true;
    try {
      action();
      if (this.config !== before) this.commit(this.config);
    } catch (error) {
      this.config = before;
      throw error;
    } finally {
      this.staging = false;
    }
  }

  private commit(config: AppConfig): void {
    this.withWriteOwnership(() => {
      const current = readPrimaryBytes(this.configPath);
      if (current === null ? this.expectedPrimary !== null : !this.expectedPrimary?.equals(current)) {
        throw new Error('Config changed on disk. Reload the profile before writing.');
      }
      this.save(config);
    });
  }

  update(patch: Partial<AppConfig>): AppConfig {
    const reuseHistory = !Object.prototype.hasOwnProperty.call(patch, 'runHistory');
    const nextConfig = normalizeAppConfigInternal({
      ...this.config,
      ...patch,
      campaignProfile: RELEASE_CAMPAIGN_PROFILE
    }, reuseHistory ? this.config.runHistory : undefined);
    // Skip serializing an unchanged archive twice for ordinary timer/settings
    // writes. Keep the full atomic write and defensive copy on actual changes.
    const unchanged = !this.needsPersist && (reuseHistory
      ? JSON.stringify({ ...nextConfig, runHistory: [] }) === JSON.stringify({ ...this.config, runHistory: [] })
      : JSON.stringify(nextConfig) === JSON.stringify(this.config));
    if (unchanged) {
      return this.get();
    }
    if (!this.staging) this.commit(nextConfig);
    this.config = nextConfig;
    return this.get();
  }

  updateSettings(patch: SettingsPatch): AppConfig {
    return this.update({
      // Obsolete clients may send a profile field; it cannot switch the campaign.
      ...(patch.gameNamesLanguage !== undefined
        ? { gameNamesLanguage: normalizeGameNamesLanguage(patch.gameNamesLanguage) }
        : {}),
      ...(patch.appLanguage !== undefined
        ? { appLanguage: patch.appLanguage === 'en' ? 'en' : 'ru' }
        : {}),
      ...(patch.overlayOpacity !== undefined
        ? { overlayOpacity: patch.overlayOpacity }
        : {}),
      ...(patch.overlayMovementLocked !== undefined
        ? { overlayMovementLocked: patch.overlayMovementLocked }
        : {}),
      ...(patch.discordPresence !== undefined
        ? { discordPresence: normalizeDiscordPresence(patch.discordPresence, this.config.discordPresence) }
        : {}),
      ...(patch.realtimePriorityEnabled !== undefined
        ? { realtimePriorityEnabled: patch.realtimePriorityEnabled }
        : {}),
      ...(patch.overlayScale !== undefined
        ? { overlayScale: patch.overlayScale }
        : {}),
      ...(patch.overlayTextSize !== undefined
        ? { overlayTextSize: patch.overlayTextSize }
        : {}),
      ...(patch.overlayDensity !== undefined
        ? { overlayDensity: patch.overlayDensity }
        : {}),
      ...(patch.visualFxIntensity !== undefined
        ? { visualFxIntensity: patch.visualFxIntensity }
        : {}),
      ...(patch.overlayEffectsEnabled !== undefined
        ? { overlayEffectsEnabled: patch.overlayEffectsEnabled }
        : {}),
      ...(patch.overlayActColorsEnabled !== undefined
        ? { overlayActColorsEnabled: patch.overlayActColorsEnabled }
        : {}),
      ...(patch.theme !== undefined
        ? { theme: patch.theme }
        : {}),
      ...(patch.themePreferencePrompted !== undefined
        ? { themePreferencePrompted: patch.themePreferencePrompted }
        : {}),
      ...(patch.setupWizardCompleted !== undefined
        ? { setupWizardCompleted: patch.setupWizardCompleted }
        : {}),
      ...(patch.overlayDebugLayoutEnabled !== undefined
        ? { overlayDebugLayoutEnabled: patch.overlayDebugLayoutEnabled }
        : {}),
      ...(patch.overlayVisibleSections !== undefined
        ? {
            overlayVisibleSections: {
              ...this.config.overlayVisibleSections,
              ...patch.overlayVisibleSections
            }
          }
        : {}),
      ...(patch.overlayLayoutOrder !== undefined
        ? { overlayLayoutOrder: patch.overlayLayoutOrder }
        : {}),
      ...(patch.overlaySavedLayouts !== undefined
        ? { overlaySavedLayouts: patch.overlaySavedLayouts }
        : {}),
      ...(patch.mainOverlaySettings !== undefined
        ? {
            mainOverlaySettings: {
              ...this.config.mainOverlaySettings,
              ...patch.mainOverlaySettings
            }
          }
        : {}),
      ...(patch.devPanelEnabled !== undefined
        ? { devPanelEnabled: patch.devPanelEnabled }
        : {}),
      ...(patch.hotkeys !== undefined
        ? {
            hotkeys: {
              ...this.config.hotkeys,
              ...patch.hotkeys
            }
          }
        : {}),
      ...(patch.companionAlwaysOnTop !== undefined
        ? { companionAlwaysOnTop: patch.companionAlwaysOnTop }
        : {}),
      ...(patch.runTimerSettings !== undefined
        ? {
            runTimerSettings: {
              ...this.config.runTimerSettings,
              ...patch.runTimerSettings
            }
          }
        : {})
    });
  }

  setOverlayBounds(bounds: OverlayBounds): AppConfig {
    return this.update({
      overlayBounds: bounds
    });
  }

  setOverlayCompactBounds(bounds: OverlayBounds): AppConfig {
    return this.update({
      overlayCompactBounds: bounds
    });
  }

  setOverlayTimerOnlyBounds(bounds: OverlayBounds): AppConfig {
    return this.update({
      overlayTimerOnlyBounds: bounds
    });
  }

  setCompanionBounds(bounds: OverlayBounds): AppConfig {
    return this.update({
      companionBounds: bounds
    });
  }

  resetProgress(archivedRun?: SavedRunHistoryEntry, newCharacter = Boolean(archivedRun)): AppConfig {
    const shouldClearPastLeagueStart =
      typeof this.config.runTimerSettings.leagueStartAt === 'number' &&
      this.config.runTimerSettings.leagueStartAt <= Date.now();

    return this.update({
      ignoreExistingLogOnNextStart: true,
      currentLevel: newCharacter ? 1 : null,
      lastZoneName: null,
      zoneProgress: {},
      visitedZones: [],
      zoneTimeHistory: [],
      // A campaign reset must not delete records or saved runs.
      ...(archivedRun ? { runHistory: [archivedRun, ...this.config.runHistory.filter(entry => entry.id !== archivedRun.id)] } : {}),
      lastRunSummary: null,
      campaignBonusProgress: {},
      levelRemindersState: {
        shown: [],
        dismissed: [],
        activeLevelReminderId: null
      },
      runTimer: {
        ...DEFAULT_RUN_TIMER
      },
      townTimer: {
        ...DEFAULT_TOWN_TIMER
      },
      runTimerSettings: {
        ...this.config.runTimerSettings,
        // Reset means "do not resurrect the old run on next launch".
        // The user can arm/start the timer again manually from Settings.
        autoStart: false,
        leagueStartAt: shouldClearPastLeagueStart
          ? null
          : this.config.runTimerSettings.leagueStartAt,
        leagueStartTimeLabel: shouldClearPastLeagueStart
          ? null
          : this.config.runTimerSettings.leagueStartTimeLabel
      }
    });
  }

  // Every contender creates its own marker before looking for other owners.
  // Concurrent attempts may both decline, but cannot both enter the write.
  // Markers left by a dead process are ignored, including after a hard crash.
  private withWriteOwnership<T>(action: () => T): T {
    const directory = dirname(this.configPath);
    mkdirSync(directory, { recursive: true });
    const prefix = basename(this.configPath) + '.writer-';
    const owner = prefix + process.pid + '-' + randomUUID();
    const marker = join(directory, owner);
    closeSync(openSync(marker, 'wx', 0o600));
    try {
      for (const name of readdirSync(directory)) {
        if (name === owner || !name.startsWith(prefix)) continue;
        const pid = Number(name.slice(prefix.length).split('-')[0]);
        if (!Number.isSafeInteger(pid) || pid <= 0) continue;
        try { process.kill(pid, 0); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ESRCH') continue;
          throw error;
        }
        throw new Error('Another writer owns this configuration.');
      }
      return action();
    } finally {
      try { rmSync(marker, { force: true }); }
      catch (error) { diagnosticWarn('config-store', 'Could not remove write marker', { code: (error as NodeJS.ErrnoException).code }); }
    }
  }

  private save(config: AppConfig = this.config): void {
    mkdirSync(dirname(this.configPath), { recursive: true });
    // Keep the pre-migration source even after ordinary .bak rotation. A
    // failed archival write must not permit a later save to overwrite it.
    if (this.pendingMigrationSource !== null) {
      const original = this.pendingMigrationSource;
      const digest = createHash('sha256').update(original).digest('hex');
      const archivePath = `${this.configPath}.pre-migration-${digest}.json`;
      if (existsSync(archivePath)) {
        if (!readFileSync(archivePath).equals(original)) throw new Error('Migration archive contents do not match');
      } else {
        atomicWriteConfig(archivePath, original);
      }
      this.pendingMigrationSource = null;
    }
    const raw = JSON.stringify(config, null, 2);
    const previous = this.lastCommittedJson;
    if (previous !== null) {
      // Rotate the previous successful commit BEFORE replacing the primary.
      // Failure to update the backup aborts the transaction, leaving both the
      // in-memory config and primary untouched.
      atomicWriteConfig(this.backupPath, previous);
    }
    atomicWriteConfig(this.configPath, raw);
    this.lastCommittedJson = raw;
    this.expectedPrimary = Buffer.from(raw);
    this.needsPersist = false;
    // Only after the first successful primary commit can its contents seed a
    // backup. A seed failure cannot undo a successful primary rename.
    if (previous === null) this.seedBackup(raw);
  }

  private seedBackup(raw: string | Buffer): void {
    try {
      atomicWriteConfig(this.backupPath, raw);
    } catch (error) {
      diagnosticWarn('config-store', 'Could not seed config backup', { code: (error as NodeJS.ErrnoException).code });
    }
  }

  private preserveCorruptConfig(path: string, raw: Buffer): void {
    const extension = extname(path);
    const baseName = basename(path, extension);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archivePath = join(dirname(path), `${baseName}.corrupt-${timestamp}-${randomUUID()}.json`);
    // Never replace a damaged file until its original contents are preserved.
    writeSyncedFile(archivePath, raw, 'wx');
  }
}
