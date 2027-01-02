import type { DiscordPresenceSettings, DiscordPresenceStatus } from './discord-presence';
import type { PerformanceReport } from './performance-monitor';

export type ChecklistItemType =
  | 'route_task'
  | 'boss'
  | 'reward'
  | 'permanent_reward'
  | 'passive'
  | 'resistance'
  | 'spirit'
  | 'life'
  | 'mana'
  | 'crafting'
  | 'currency';

export type ChecklistAutoCompleteMode =
  | 'log_or_manual'
  | 'manual_or_zone_leave_infer'
  | 'manual'
  | 'none'
  | 'never'
  | 'linked_reward'
  | 'inferred_zone_leave';

export type ChecklistItemState =
  | 'pending'
  | 'current'
  | 'likely_done'
  | 'done'
  | 'missed';

export type ChecklistDetectedBy = 'log' | 'manual' | 'zone_leave' | 'linked_reward' | 'inferred_zone_leave';

export interface ChecklistItemDefinition {
  id: string;
  text: string;
  type: ChecklistItemType;
  required: boolean;
  autoCompleteKeywords: string[];
  autoCompleteMode?: ChecklistAutoCompleteMode;
  linkedChecklistItemIds?: string[];
  displayInOverlay?: boolean;
}

export interface ChecklistViewItem extends ChecklistItemDefinition {
  displayState: ChecklistItemState;
  detectedBy: ChecklistDetectedBy | null;
  timestamp: string | null;
  originalIndex: number;
}

export type OverlayLayoutSection = 'zoneInfo' | 'route' | 'nearby' | 'tips';
export interface OverlayLayoutPreset {
  name: string;
  order: OverlayLayoutSection[];
  visibleSections: OverlayVisibleSections;
}

export type OverlayDensity = 'compact' | 'normal' | 'detailed';
export type OverlayScale = 70 | 80 | 90 | 100 | 110 | 120;
export type OverlayTextSize = 0 | 1 | 2 | 3;
export type VisualFxIntensity = 'off' | 'subtle' | 'normal' | 'rich';
export type OverlayMode = 'full' | 'timer_only';
export type AppLanguage = 'ru' | 'en';
export type GameNamesLanguage = AppLanguage | 'auto';
export type CampaignProfile = 'legacy-0.5' | 'release-1.0';
export interface NewRunConfirmationDetails {
  language: AppLanguage;
  theme: AppTheme;
  elapsedMs: number;
}

export type AppTheme = 'classic' | 'dark_fantasy';

export interface OverlayVisibleSections {
  /** Compact reminder cards above the current-zone content. */
  nearby: boolean;
  /** Main "What is in this zone" card with checklist/no-guide text. */
  zoneInfo: boolean;
  /** Campaign bonus card for the current zone. */
  zoneBonuses: boolean;
  /** Current campaign league-content card for the zone. */
  league: boolean;
  /** Next-zone card. */
  next: boolean;
  /** Optional skip notes card. */
  skip: boolean;
  /** Speedrun/navigation notes card. */
  speedrun: boolean;
  /** "Important now" card. */
  important: boolean;
  // Legacy per-line toggles kept for older user configs and future fine tuning.
  rewards: boolean;
  boss_tips: boolean;
  xp_notes: boolean;
  crafting_tips: boolean;
  after: boolean;
}

export interface GuideDetails {
  route?: string[];
  rewards?: string[];
  skip?: string[];
  important?: string[];
  after?: string[];
  boss_tips?: string[];
  xp_notes?: string[];
  crafting_tips?: string[];
  overlay_speedrun?: string[];
  [key: string]: unknown;
}

export interface GuideEntry {
  id: string;
  act: number | 'interlude';
  /** Optional opt-in; required for new 1.0 Act 5–6 guide entries. */
  campaignProfiles?: CampaignProfile[];
  /** Profile-specific route text, without changing stable identity or area IDs. */
  campaignOverrides?: Partial<Record<CampaignProfile, Partial<Pick<GuideEntry,
    'checklist' | 'priority' | 'rewards' | 'skip' | 'important' | 'after' | 'boss_tips' | 'xp_notes' | 'crafting_tips' | 'details' | 'next_zone_ru' | 'recommended_level' | 'recommended_level_label' | 'is_good_xp_zone'>>>>;
  /** Optional authored coordinates (0–100) for a schematic route map. */
  routeMapPosition?: [number, number];
  zone_en: string;
  zone_ru: string;
  recommended_level: number | null;
  recommended_level_label: string;
  is_good_xp_zone: boolean;
  priority: string[];
  rewards: string[];
  skip: string[];
  important: string[];
  after: string[];
  boss_tips?: string[];
  xp_notes?: string[];
  crafting_tips?: string[];
  details?: GuideDetails | string[] | null;
  next_zone_ru: string;
  keywords_done: string[];
  checklist?: ChecklistItemDefinition[];
  aliases?: string[];
  aliases_en?: string[];
  zone_aliases?: string[];
  area_ids?: string[];
  areaIds?: string[];
  campaign_bonus_ids?: string[];
  campaignBonusIds?: string[];
}

export interface ChecklistItemProgress {
  state: ChecklistItemState;
  timestamp: string;
  detectedBy: ChecklistDetectedBy;
  originalText: string;
}

export interface GuideZoneProgress {
  itemStates: Record<string, ChecklistItemProgress>;
  likelyDoneKeywords: string[];
  lastVisitedAt: string | null;
}

export type SettingsWindowResizeEdge = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export interface SettingsWindowBoundsPatch {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  edge?: SettingsWindowResizeEdge;
  deltaX?: number;
  deltaY?: number;
}

export interface OverlayBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LevelReminder {
  id: string;
  level: number;
  type: string;
  title: string;
  items: string[];
}

export interface PowerSpike {
  id: string;
  level: number;
  title: string;
  items: string[];
}

export interface GuideGlobalReminders {
  vendor_checkpoints: LevelReminder[];
}

export interface GuideDataFile {
  zones: GuideEntry[];
  global_reminders?: GuideGlobalReminders;
}

export type CampaignBonusCategory =
  | 'passive'
  | 'weapon_set_passive'
  | 'resistance'
  | 'spirit'
  | 'life'
  | 'mana'
  | 'choice'
  | 'utility'
  | 'item';

export type CampaignBonusRewardType =
  | 'passive_points'
  | 'weapon_set_passive_points'
  | 'cold_resistance'
  | 'fire_resistance'
  | 'lightning_resistance'
  | 'all_elemental_resistance'
  | 'charm_slots'
  | 'strength'
  | 'dexterity'
  | 'intelligence'
  | 'all_attributes'
  | 'spirit'
  | 'flat_life'
  | 'increased_life'
  | 'increased_mana'
  | 'choice'
  | 'utility'
  | 'item';

export interface CampaignBonusReward {
  type: CampaignBonusRewardType;
  value: number;
}

export interface CampaignBonusEventRule {
  all: string[];
  any?: string[];
  none?: string[];
  zoneIds?: string[];
  sceneNames?: string[];
}

export interface CampaignBonusDefinition {
  id: string;
  act: ZoneAct;
  /** Explicit campaign membership for release-only bonuses (especially Act 5). */
  campaignProfiles?: CampaignProfile[];
  /** Historical reward provisionally listed in release Acts 5–6; no release log mapping yet. */
  releaseActs56Preview?: boolean;
  zoneId?: string;
  zone_ru: string;
  title: string;
  category: CampaignBonusCategory;
  source: string;
  details: string[];
  reward: CampaignBonusReward;
  /** Optional data-driven choices, with globally unique bonus IDs across profiles. */
  choices?: { value: string; ru: string; en: string; reward?: CampaignBonusReward }[];
  /** Guaranteed effects independent of the chosen variant. */
  sharedRewards?: CampaignBonusReward[];
  eventRules: CampaignBonusEventRule[];
  needsVerification?: boolean;
}

export interface CampaignBonusProgress {
  state: 'done';
  timestamp: string;
  detectedBy: 'log' | 'manual' | 'context' | 'unknown';
  logLine?: string;
  selectedChoice?: string;
}

export interface CampaignBonusesDataFile {
  summaryTargets: Record<string, number>;
  bonuses: CampaignBonusDefinition[];
}

export interface LevelRemindersState {
  shown: string[];
  dismissed: string[];
  activeLevelReminderId: string | null;
}

export type RunTimerStatus =
  | 'not_started'
  | 'armed'
  | 'running'
  | 'paused'
  | 'finished';

export interface RunTimerActSplit {
  act: number;
  elapsedMs: number;
  timestamp: number;
}

export type RunTimerPauseReason =
  | null
  | 'manual';

export interface RunTimerState {
  runId?: string;
  startedAct?: number;
  recoveryUncertain?: true;
  activityCheckpoint?: { at: number; elapsedMs: number; zoneElapsedMs: number };
  zoneEnteredElapsedMs?: number;
  zoneHistoryIncomplete?: true;
  timedZone?: { zoneId: string; zone_ru: string; act: ZoneAct };

  /** Absent in legacy saves; manual finish is never a full-run record. */
  finishReason?: 'manual' | 'endgame_t15';
  /** A profile switch occurred after starting; retained for diagnostics, not PB comparisons. */
  mixedCampaignProfiles?: true;
  status: RunTimerStatus;
  elapsedMs: number;
  startedAt: number | null;
  resumedAt: number | null;
  pausedAt: number | null;
  finishedAt: number | null;
  lastZoneEnteredAt: number | null;
  currentZoneElapsedMs: number;
  currentZoneStartedAt: number | null;
  pauseReason: RunTimerPauseReason;
  pauseCount: number;
  actSplits: RunTimerActSplit[];
}

export interface TownVisitEntry {
  townName: string;
  enteredAt: number;
  leftAt: number | null;
  elapsedMs: number;
}

export interface TownTimerState {
  isInTown: boolean;
  currentTownName: string | null;
  townEnteredAt: number | null;
  currentTownElapsedMs: number;
  totalTownElapsedMs: number;
  townVisits: TownVisitEntry[];
}

export type ZoneAct = number | 'interlude';

export interface VisitedZoneEntry {
  zoneId: string;
  zone_ru: string;
  act: ZoneAct;
  firstEnteredAt: number;
  lastEnteredAt: number;
  visitCount: number;
}

export type RunTimerAutoStartMode =
  | 'scheduled_time'
  | 'manual';

export interface RunTimerSettings {
  autoStartMode: RunTimerAutoStartMode;
  leagueStartAt: number | null;
  leagueStartTimeLabel: string | null;
  targetRunTimeMs: number | null;
  autoStart: boolean;
  showCountdownBeforeStart: boolean;
  showZoneTimer: boolean;
  showActTimer: boolean;
}

export interface MainOverlaySettings {
  showOverlaySkip: boolean;
  showOverlayCriticalImportant: boolean;
  showOverlayBossTip: boolean;
  showOverlayVendorReminder: boolean;
  showOverlayXpStatus: boolean;
  showOverlayPowerSpike: boolean;
  overlayMode: OverlayMode;
  overlayTimerOnlyMode: boolean;
}


export interface HotkeySettings {
  toggleTimerPause: string;
  openCompanion: string;
  toggleOverlayMode: string;
}

export interface ZoneTimeEntry {
  runElapsedAtEntryMs?: number;
  zoneId: string;
  zone_ru: string;
  act: ZoneAct;
  elapsedMs: number;
  enteredAt: number;
  leftAt: number;
}

export interface BestRunSummary {
  totalElapsedMs: number;
  finishedAt: number;
  actSplits: RunTimerActSplit[];
}

export interface RunSummary {
  totalElapsedMs: number;
  finishedAt: number;
  actSplits: RunTimerActSplit[];
  missedRequiredRewards: string[];
  skippedRequiredItems: string[];
  unfinishedChecklistItems: string[];
  pauseCount: number;
  longestZones: ZoneTimeEntry[];
  townTimeTotalMs: number;
  isNewPb: boolean;
}


export interface SavedRunHistoryEntry {
  campaignProfile: CampaignProfile;
  id: string;
  label: string;
  savedAt: number;
  totalElapsedMs: number;
  currentAct: ZoneAct | null;
  status: RunTimerStatus;
  actSplits: RunTimerActSplit[];
  longestZones: ZoneTimeEntry[];
  zoneTimeHistory: ZoneTimeEntry[];
  runTimer: RunTimerState;
  /** Optional full campaign state for runs archived before starting a new character. */
  progress?: RunProgressSnapshot;
  recoveryProgress?: RunProgressSnapshot;
  zoneHistoryIncomplete?: true;
}

export type RunProgressSnapshot = Pick<AppConfig, 'lastZoneName' | 'currentLevel' | 'zoneProgress' | 'visitedZones' | 'campaignBonusProgress' | 'levelRemindersState'>;

export interface AppConfig {
  configSchemaVersion: number;
  campaignProfile: CampaignProfile;
  appLanguage: AppLanguage;
  gameNamesLanguage?: GameNamesLanguage;
  logFilePath: string | null;
  logFileSelectionMode: 'auto' | 'manual' | null;
  lastZoneName: string | null;
  ignoreExistingLogOnNextStart: boolean;
  currentLevel: number | null;
  overlayBounds: OverlayBounds | null;
  overlayCompactBounds: OverlayBounds | null;
  overlayTimerOnlyBounds: OverlayBounds | null;
  overlayOpacity: number;
  overlayMovementLocked: boolean;
  realtimePriorityEnabled: boolean;
  discordPresence: DiscordPresenceSettings;
  overlayScale: OverlayScale;
  overlayTextSize: OverlayTextSize;
  overlayDensity: OverlayDensity;
  visualFxIntensity: VisualFxIntensity;
  overlayEffectsEnabled: boolean;
  overlayActColorsEnabled: boolean;
  theme: AppTheme;
  themePreferencePrompted: boolean;
  setupWizardCompleted: boolean;
  overlayDebugLayoutEnabled: boolean;
  overlayVisibleSections: OverlayVisibleSections;
  overlayLayoutOrder: OverlayLayoutSection[];
  overlaySavedLayouts: OverlayLayoutPreset[];
  mainOverlaySettings: MainOverlaySettings;
  devPanelEnabled: boolean;
  hotkeys: HotkeySettings;
  companionBounds: OverlayBounds | null;
  companionAlwaysOnTop: boolean;
  zoneProgress: Record<string, GuideZoneProgress>;
  visitedZones: VisitedZoneEntry[];
  zoneTimeHistory: ZoneTimeEntry[];
  bestRun: BestRunSummary | null;
  bestRunsByProfile: Partial<Record<CampaignProfile, BestRunSummary>>;
  lastRunSummary: RunSummary | null;
  runHistory: SavedRunHistoryEntry[];
  levelRemindersState: LevelRemindersState;
  runTimer: RunTimerState;
  townTimer: TownTimerState;
  runTimerSettings: RunTimerSettings;
  campaignBonusProgress: Record<string, CampaignBonusProgress>;
}

export type ZoneSource = 'log' | 'simulation' | 'config' | null;
export type ZoneMatcherReason = 'zone_ru' | 'zone_en' | 'alias' | 'internal_area' | 'none';
export type SceneKind = 'gameplay' | 'town' | 'login' | 'inactive' | 'unknown';

export interface CurrentZoneState {
  areaId?: string;
  /** Area level from the matched generation log; absent when not observed. */
  areaLevel?: number | null;
  rawZoneName: string | null;
  guide: GuideEntry | null;
  sceneKind: SceneKind;
  actHint: ZoneAct | null;
}

export type LogWatcherStatus = 'idle' | 'ready' | 'missing' | 'error';

export interface LogWatcherRuntimeState {
  watchedLogPath: string | null;
  currentOffset: number;
  lastFileSize: number | null;
  lastAppendedLine: string | null;
  lastMatchedZone: string | null;
  lastUpdateTimestamp: string | null;
  lastReadAt: string | null;
  lastActivityAt: string | null;
  lastLiveZoneAt: string | null;
  lastMatchedAt: string | null;
  lastMatcherReason: ZoneMatcherReason;
}

export interface EndgameT15CompletionNotice {
  completedAt: string;
  totalElapsedMs: number;
  savedLabel: string;
}

export interface RuntimeState {
  discordPresenceStatus?: DiscordPresenceStatus;
  timerNowMs: number;
  guideLoadedAt: string | null;
  lastLogLine: string | null;
  lastRawZoneName: string | null;
  lastMatchedZoneEn: string | null;
  lastMatchedZoneRu: string | null;
  lastMatchedGuideId: string | null;
  lastZoneSource: ZoneSource;
  logWatcherStatus: LogWatcherStatus;
  logWatcherMessage: string;
  logFileExists: boolean;
  logFileSize: number | null;
  watchedLogPath: string | null;
  currentLogOffset: number;
  lastAppendedLine: string | null;
  watcherLastMatchedZone: string | null;
  lastWatcherUpdateAt: string | null;
  lastReadAt: string | null;
  lastActivityAt: string | null;
  lastLiveZoneAt: string | null;
  lastMatchedAt: string | null;
  lastMatcherReason: ZoneMatcherReason;
  lastCharacter?: { name: string; profession: string; level: number; time: string } | null;
  lastLevelUpDetectedAt: string | null;
  lastLogLineAt: string | null;
  lastValidGameplayZoneAt: string | null;
  lastGameplayGuideId: string | null;
  lastGameplayZoneRu: string | null;
  lastGameplayAct: number | null;
  lastSceneSource: string | null;
  lastSceneSourceAt: string | null;
  overlayMode: OverlayMode;
  missedWarningZoneRu: string | null;
  missedWarningItems: string[];
  endgameT15CompletionNotice: EndgameT15CompletionNotice | null;
}

export interface AppSnapshot {
  config: AppConfig;
  currentZone: CurrentZoneState;
  currentGuideEntry: GuideEntry | null;
  currentZoneProgress: GuideZoneProgress | null;
  currentChecklist: ChecklistViewItem[];
  guideEntries: GuideEntry[];
  vendorCheckpoints: LevelReminder[];
  powerSpikes: PowerSpike[];
  campaignBonuses: CampaignBonusDefinition[];
  activeLevelReminder: LevelReminder | null;
  runtime: RuntimeState;
}

export type OverlayConfig = Pick<AppConfig,
  'campaignProfile' | 'appLanguage' | 'gameNamesLanguage' | 'logFilePath' | 'currentLevel'
  | 'overlayOpacity' | 'overlayMovementLocked' | 'overlayScale' | 'overlayTextSize'
  | 'overlayDensity' | 'visualFxIntensity' | 'overlayEffectsEnabled' | 'overlayActColorsEnabled' | 'theme'
  | 'setupWizardCompleted' | 'overlayDebugLayoutEnabled' | 'overlayVisibleSections' | 'overlayLayoutOrder'
  | 'mainOverlaySettings' | 'hotkeys' | 'lastRunSummary' | 'runHistory' | 'bestRunsByProfile'
  | 'runTimer' | 'runTimerSettings' | 'campaignBonusProgress'
>;

export type OverlaySnapshot = Omit<
  AppSnapshot,
  'currentZoneProgress' | 'currentChecklist' | 'guideEntries' | 'activeLevelReminder' | 'config'
> & { config: OverlayConfig };

export interface UiPreferencesSnapshot {
  config: Pick<AppConfig, 'appLanguage' | 'theme' | 'visualFxIntensity'>;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseUrl: string;
  downloadUrl: string;
  body: string;
  publishedAt?: string;
  assetName?: string;
}

export interface UpdateCheckResult {
  status: 'available' | 'none' | 'error';
  currentVersion: string;
  latestVersion?: string;
  update?: UpdateInfo;
  message?: string;
}


export interface AutoUpdateProgress {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

export interface AutoUpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not_available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  releaseDate?: string;
  downloadProgress?: AutoUpdateProgress;
  /** Verified GitHub release for manual installation when native updates fail. */
  manualUpdateInfo?: UpdateInfo;
  errorMessage?: string;
}

export interface SettingsPatch {
  campaignProfile?: CampaignProfile;
  appLanguage?: AppLanguage;
  gameNamesLanguage?: GameNamesLanguage;
  overlayOpacity?: number;
  overlayMovementLocked?: boolean;
  realtimePriorityEnabled?: boolean;
  discordPresence?: Partial<DiscordPresenceSettings>;
  overlayScale?: OverlayScale;
  overlayTextSize?: OverlayTextSize;
  overlayDensity?: OverlayDensity;
  visualFxIntensity?: VisualFxIntensity;
  overlayEffectsEnabled?: boolean;
  overlayActColorsEnabled?: boolean;
  theme?: AppTheme;
  themePreferencePrompted?: boolean;
  setupWizardCompleted?: boolean;
  overlayDebugLayoutEnabled?: boolean;
  overlayVisibleSections?: Partial<OverlayVisibleSections>;
  overlayLayoutOrder?: OverlayLayoutSection[];
  overlaySavedLayouts?: OverlayLayoutPreset[];
  mainOverlaySettings?: Partial<MainOverlaySettings>;
  devPanelEnabled?: boolean;
  hotkeys?: Partial<HotkeySettings>;
  companionAlwaysOnTop?: boolean;
  runTimerSettings?: Partial<RunTimerSettings>;
}


export interface TimerVisualTickPayload {
  now: number;
}

export type TimerDiagnosticsEvent =
  | 'timer-diagnostics-enabled'
  | 'timer-visual-diagnostics-ready'
  | 'timer-arm'
  | 'timer-start'
  | 'timer-pause'
  | 'timer-resume'
  | 'timer-reset'
  | 'timer-finish'
  | 'timer-act-change'
  | 'timer-zone-change'
  | 'timer-tick-delay'
  | 'timer-display-jump'
  | 'timer-visual-update-delay'
  | 'timer-visual-display-jump'
  | 'timer-visual-elapsed-backwards'
  | 'timer-unexpected-state'
  | 'timer-renderer-mount'
  | 'timer-renderer-unmount'
  | 'overlay-render-scheduler-ready'
  | 'overlay-render-commit-delay'
  | 'overlay-render-frequency'
  | 'overlay-direct-composition-compat-enabled';

export interface TimerDiagnosticsPayload {
  event: TimerDiagnosticsEvent;
  source: string;
  overlayMode?: OverlayMode | string | null;
  zoneName?: string | null;
  act?: ZoneAct | null;
  isRunning?: boolean | null;
  isPaused?: boolean | null;
  totalElapsedMs?: number | null;
  actElapsedMs?: number | null;
  expectedTickMs?: number | null;
  actualTickMs?: number | null;
  tickDelayMs?: number | null;
  lastRenderedElapsedMs?: number | null;
  currentElapsedMs?: number | null;
  displayDeltaMs?: number | null;
  wallClockDeltaMs?: number | null;
  previousDisplayedText?: string | null;
  nextDisplayedText?: string | null;
  previousDisplayedElapsedMs?: number | null;
  nextDisplayedElapsedMs?: number | null;
  timerStatus?: RunTimerStatus | 'unknown' | null;
  previousStatus?: RunTimerStatus | 'unknown' | null;
  nextStatus?: RunTimerStatus | 'unknown' | null;
  note?: string | null;
  component?: string | null;
  renderSource?: string | null;
  renderReason?: string | null;
  renderDelayMs?: number | null;
  snapshotAgeMs?: number | null;
  snapshotReceivedCount?: number | null;
  snapshotCommitCount?: number | null;
  renderCommitCount?: number | null;
  rendererVisualTickCount?: number | null;
  lastSnapshotReceivedAtMs?: number | null;
  lastSnapshotCommittedAtMs?: number | null;
  lastRenderCommittedAtMs?: number | null;
  documentHidden?: boolean | null;
  visibilityState?: DocumentVisibilityState | 'unknown' | null;
}

export interface ElectronApi {
  onCompanionVisibilityChanged: (callback: (visible: boolean) => void) => () => void;
  measurePerformance: () => Promise<PerformanceReport>;
  getSnapshot: () => Promise<AppSnapshot>;
  getOverlaySnapshot: () => Promise<OverlaySnapshot>;
  getUiPreferencesSnapshot: () => Promise<UiPreferencesSnapshot>;
  getAppVersion: () => Promise<string>;
  getDebugBundleLogTail: () => Promise<string[]>;
  exportDebugBundle: (text: string) => Promise<boolean>;
  getRunShareData: (runId: string | null) => Promise<import('./run-share').RunShareData | null>;
  exportRunShareCard: (png: string, action: 'copy' | 'save') => Promise<boolean>;
  getCachedUpdateCheckResult: () => Promise<UpdateCheckResult | null>;
  getStartupUpdateInfo: () => Promise<UpdateInfo | null>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  getAutoUpdateState: () => Promise<AutoUpdateState>;
  checkAutoUpdate: () => Promise<AutoUpdateState>;
  downloadAutoUpdate: () => Promise<AutoUpdateState>;
  installAutoUpdate: () => Promise<boolean>;
  chooseLogFile: () => Promise<string | null>;
  autoDetectLogFile: () => Promise<string | null>;
  updateSettings: (patch: SettingsPatch) => Promise<AppSnapshot>;
  simulateZone: (zoneSelector: string) => Promise<AppSnapshot>;
  reloadGuide: () => Promise<AppSnapshot>;
  resetProgress: () => Promise<AppSnapshot>;
  resetLevelReminders: () => Promise<AppSnapshot>;
  setCampaignBonusDone: (bonusId: string, done: boolean) => Promise<AppSnapshot>;
  setCampaignBonusChoice: (bonusId: string, choice: string) => Promise<AppSnapshot>;
  resetCampaignBonuses: () => Promise<AppSnapshot>;
  dismissActiveLevelReminder: () => Promise<AppSnapshot>;
  appendDevLogLine: (line: string) => Promise<AppSnapshot>;
  armRunTimer: () => Promise<AppSnapshot>;
  startRunTimer: () => Promise<AppSnapshot>;
  pauseRunTimer: () => Promise<AppSnapshot>;
  resumeRunTimer: () => Promise<AppSnapshot>;
  resetRunTimer: (request: { mode: 'save' | 'discard'; startedAt: number | null; runId?: string; status: RunTimerStatus }) => Promise<AppSnapshot>;
  saveCurrentRunToHistory: (label?: string) => Promise<AppSnapshot>;
  restoreSavedRun: (runId: string) => Promise<AppSnapshot>;
  deleteSavedRun: (runId: string) => Promise<AppSnapshot>;
  finishRunTimer: () => Promise<AppSnapshot>;
  getRunTimerState: () => Promise<RunTimerState>;
  isTimerDiagnosticsEnabled: () => Promise<boolean>;
  sendTimerDiagnostics: (payload: TimerDiagnosticsPayload) => Promise<boolean>;
  getOverlayBounds: () => Promise<OverlayBounds | null>;
  resizeOverlay: (width: number, height?: number) => Promise<boolean>;
  moveSettingsWindow: (x: number, y: number) => Promise<boolean>;
  resizeSettingsWindow: (bounds: SettingsWindowBoundsPatch) => Promise<boolean>;
  resizeOverlayHeight: (height: number, options?: { force?: boolean; allowBelowMinimum?: boolean }) => Promise<boolean>;
  setOverlayAutoResizeSuspended: (suspended: boolean) => Promise<boolean>;
  setOverlayDragActive: (active: boolean) => Promise<boolean>;
  setOverlayPosition: (x: number, y: number) => Promise<boolean>;
  setOverlayMode: (mode: OverlayMode) => Promise<AppSnapshot>;
  toggleOverlayMode: () => Promise<AppSnapshot>;
  closeOverlay: () => Promise<boolean>;
  openCompanionPanel: () => Promise<AppSnapshot>;
  requestRunResetConfirmation: () => Promise<AppSnapshot>;
  toggleCompanionPanel: () => Promise<AppSnapshot>;
  openSettings: () => Promise<AppSnapshot>;
  toggleSettings: () => Promise<AppSnapshot>;
  openInfo: () => Promise<AppSnapshot>;
  openCommunity: () => Promise<AppSnapshot>;
  openSupport: () => Promise<AppSnapshot>;
  openReportIssue: () => Promise<AppSnapshot>;
  openUpdateDownload: (url: string) => Promise<boolean>;
  openReleasePage: (url: string) => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;
  getNewRunConfirmation: () => Promise<NewRunConfirmationDetails | null>;
  resolveNewRunConfirmation: (accept: boolean) => Promise<boolean>;
  cancelCloseConfirm: () => Promise<boolean>;
  confirmCloseAndSave: () => Promise<boolean>;
  onAutoUpdateChanged: (callback: (state: AutoUpdateState) => void) => () => void;
  onRunTimerChanged: (callback: (runTimer: RunTimerState) => void) => () => void;
  onRunResetConfirmationRequested: (callback: () => void) => () => void;
  onTimerVisualTick: (callback: (payload: TimerVisualTickPayload) => void) => () => void;
  onStateChanged: (callback: (snapshot: AppSnapshot | OverlaySnapshot) => void) => () => void;
  onUiPreferencesChanged: (callback: (snapshot: UiPreferencesSnapshot) => void) => () => void;
}
