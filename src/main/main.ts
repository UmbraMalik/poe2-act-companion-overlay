import { DiscordPresenceService } from './services/discord-presence-service';
import { buildDiscordActivity } from '../shared/discord-presence';
import { performanceMonitor } from './performance-monitor';
import { bindWindowsCompatibility } from './windows-compatibility';
import { DEFAULT_TOWN_TIMER } from '../shared/defaults';
import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  Tray
} from 'electron';

import { ConfigStore } from './services/config-store';
import { characterHistory } from './services/character-history';
import { showConfigRecoveryNotice, startApplicationSafely } from './config-recovery-ui';
import { GuideService } from './services/guide-service';
import { ZoneMatchExtractor } from './services/zone-match-extractor';
import { LogWatcher } from './services/log-watcher';
import type { ExtractedZoneMatch } from './services/guide-service';
import { NewRunDetector } from './new-run-detector';
import { showNewRunConfirmationWindow } from './new-run-confirmation-window';
import { diagnosticWarn } from './diagnostic-logger';
import { isLogActivityRecent } from '../shared/log-activity';
import { AutoUpdateService } from './services/auto-update-service';
import { TimerDiagnosticsLog } from './timer-diagnostics-log';
import { translate } from '../i18n/translations';
import { DIRECT_COMPOSITION_COMPAT_ENABLED, configureElectronStartup } from './electron-startup';
import campaignBonusesData from '../data/campaign-bonuses.json';
import type {
  AppConfig,
  AppSnapshot,
  GuideEntry,
  CampaignBonusDefinition,
  CurrentZoneState,
  OverlayBounds,
  OverlayMode,
  OverlayDensity,
  OverlayScale,
  SavedRunHistoryEntry,
  RunTimerState,
  ZoneTimeEntry,
  NewRunConfirmationDetails,
  UpdateCheckResult,
  UpdateInfo,
} from '../shared/types';

import { DEFAULT_LOG_STATUS_MESSAGE } from './app-environment';
export { inferActHintFromInternalAreaId } from './app-environment';

import {
  runGetUpdateWindowOwner as runGetUpdateWindowOwnerMethod,
  runBroadcastAutoUpdateState as runBroadcastAutoUpdateStateMethod,
  runScheduleStartupUpdateCheck as runScheduleStartupUpdateCheckMethod,
  runRunStartupUpdateCheck as runRunStartupUpdateCheckMethod,
  runCheckForUpdates as runCheckForUpdatesMethod,
  runOpenUpdateWindow as runOpenUpdateWindowMethod,
  runInstallAutoUpdate as runInstallAutoUpdateMethod
} from './app-update-controller';
import {
  runSettleCloseConfirm as runSettleCloseConfirmMethod,
  runShowCustomQuitConfirmation as runShowCustomQuitConfirmationMethod,
  runShowNativeQuitConfirmation as runShowNativeQuitConfirmationMethod,
  runBuildManualPausedRunTimer as runBuildManualPausedRunTimerMethod,
  runPauseRunTimerForQuit as runPauseRunTimerForQuitMethod,
  runConfirmQuitWhileRunTimerIsRunning as runConfirmQuitWhileRunTimerIsRunningMethod,
  runRequestCloseOverlayWindow as runRequestCloseOverlayWindowMethod,
  runQuitApplicationFromOverlayClose as runQuitApplicationFromOverlayCloseMethod,
  runCloseOverlayWindow as runCloseOverlayWindowMethod
} from './app-close-confirmation';
import {
  runRegisterIpc as runRegisterIpcMethod
} from './app-ipc-handlers';
import {
  runLogOverlayBoundsEvent as runLogOverlayBoundsEventMethod,
  runGetOverlayBoundsSourceHint as runGetOverlayBoundsSourceHintMethod,
  runSetOverlayBoundsSourceHint as runSetOverlayBoundsSourceHintMethod,
  runApplyOverlayWindowBounds as runApplyOverlayWindowBoundsMethod,
  runHandleOverlayWindowBoundsEvent as runHandleOverlayWindowBoundsEventMethod,
  runGetOverlayMinimumSize as runGetOverlayMinimumSizeMethod,
  runGetOverlayMaximumOffscreenX as runGetOverlayMaximumOffscreenXMethod,
  runGetOverlayMinimumVisibleWidth as runGetOverlayMinimumVisibleWidthMethod,
  runGetOverlayMinimumVisibleHeight as runGetOverlayMinimumVisibleHeightMethod,
  runGetOverlayScaledDefaultBounds as runGetOverlayScaledDefaultBoundsMethod,
  runGetOverlayVirtualWorkArea as runGetOverlayVirtualWorkAreaMethod,
  runNormalizeOverlayBoundsForMode as runNormalizeOverlayBoundsForModeMethod,
  runIsBoundsVisible as runIsBoundsVisibleMethod,
  runGetFullOverlayFallbackBounds as runGetFullOverlayFallbackBoundsMethod,
  runGetTimerOnlyOverlayFallbackBounds as runGetTimerOnlyOverlayFallbackBoundsMethod,
  runGetCompactOverlayFallbackBounds as runGetCompactOverlayFallbackBoundsMethod,
  runGetSavedOverlayBoundsForState as runGetSavedOverlayBoundsForStateMethod,
  runGetFallbackOverlayBoundsForState as runGetFallbackOverlayBoundsForStateMethod,
  runGetOverlayBoundsForMode as runGetOverlayBoundsForModeMethod,
  runGetCompanionBounds as runGetCompanionBoundsMethod,
  runPersistOverlayBoundsForState as runPersistOverlayBoundsForStateMethod,
  runPersistOverlayBoundsForCurrentState as runPersistOverlayBoundsForCurrentStateMethod,
  runPersistOverlayBoundsImmediately as runPersistOverlayBoundsImmediatelyMethod,
  runPersistOverlayBounds as runPersistOverlayBoundsMethod,
  runPersistCompanionBoundsImmediately as runPersistCompanionBoundsImmediatelyMethod,
  runPersistCompanionBounds as runPersistCompanionBoundsMethod
} from './app-overlay-bounds-controller';
import {
  runCreateOverlayWindow as runCreateOverlayWindowMethod,
  runGetConfiguredHotkeys as runGetConfiguredHotkeysMethod,
  runRegisterGlobalHotkeys as runRegisterGlobalHotkeysMethod,
  runGetLocalInputAccelerator as runGetLocalInputAcceleratorMethod,
  runAttachManualHotkeys as runAttachManualHotkeysMethod,
  runToggleSettingsWindow as runToggleSettingsWindowMethod,
  runOpenSettingsWindow as runOpenSettingsWindowMethod,
  runToggleCompanionWindow as runToggleCompanionWindowMethod,
  runOpenCompanionWindow as runOpenCompanionWindowMethod,
  runOpenInfoWindow as runOpenInfoWindowMethod,
  runOpenCommunityWindow as runOpenCommunityWindowMethod,
  runOpenSupportWindow as runOpenSupportWindowMethod,
  runOpenReportIssueWindow as runOpenReportIssueWindowMethod,
  runCreateTray as runCreateTrayMethod,
  runGetHotkeyTrayLabel as runGetHotkeyTrayLabelMethod,
  runRefreshTrayMenu as runRefreshTrayMenuMethod,
  runAppendDevSampleLine as runAppendDevSampleLineMethod,
  runShowOverlayInactive as runShowOverlayInactiveMethod,
  runShowOverlay as runShowOverlayMethod,
  runSetOverlayMode as runSetOverlayModeMethod,
  runToggleOverlayMode as runToggleOverlayModeMethod,
  runLoadWindowPage as runLoadWindowPageMethod,
  runGetStartupOverlayMode as runGetStartupOverlayModeMethod
} from './app-window-controller';
import {
  runApplyIncomingLogLine,
  runLoadGuide as runLoadGuideMethod,
  runRestoreLastZoneFromConfig as runRestoreLastZoneFromConfigMethod,
  runRebindCurrentZoneAfterGuideReload as runRebindCurrentZoneAfterGuideReloadMethod,
  runEnsureLogFile as runEnsureLogFileMethod,
  runFindAutoLogFile as runFindAutoLogFileMethod,
  runIsReadable as runIsReadableMethod,
  runClearLogFileInfoRefreshTimer as runClearLogFileInfoRefreshTimerMethod,
  runScheduleLogFileInfoRefresh as runScheduleLogFileInfoRefreshMethod,
  runRefreshLogFileInfo as runRefreshLogFileInfoMethod,
  runStartLogWatcher as runStartLogWatcherMethod,
  runSetCurrentZone as runSetCurrentZoneMethod,
  runHandleZoneLeave as runHandleZoneLeaveMethod,
  runSetSceneWithoutGuide as runSetSceneWithoutGuideMethod,
  runSetTownScene as runSetTownSceneMethod,
  runRecordVisitedZone as runRecordVisitedZoneMethod,
  runOpenTownVisit as runOpenTownVisitMethod,
  runCloseTownVisit as runCloseTownVisitMethod,
  runHandleRunTimerAfterTownEntered as runHandleRunTimerAfterTownEnteredMethod,
  runRecordZoneTimeEntry as runRecordZoneTimeEntryMethod,
  runCollectVisitedGuides as runCollectVisitedGuidesMethod,
  runBuildRunSummary as runBuildRunSummaryMethod,
  runGetActiveLevelReminder as runGetActiveLevelReminderMethod,
  runNormalizeSceneSource as runNormalizeSceneSourceMethod,
  runGetZoneMatchActHint as runGetZoneMatchActHintMethod,
  runGetFallbackActHintForScene as runGetFallbackActHintForSceneMethod,
  runIsUnknownOrNullScene as runIsUnknownOrNullSceneMethod,
  runIsActLabelScene as runIsActLabelSceneMethod,
  runIsLoginLikeScene as runIsLoginLikeSceneMethod,
  runIsTownScene as runIsTownSceneMethod,
  runIsTownSceneWithGuide as runIsTownSceneWithGuideMethod,
  runIsValidGameplaySceneSource as runIsValidGameplaySceneSourceMethod,
  runGetIgnoredZoneEventReason as runGetIgnoredZoneEventReasonMethod,
  runLogZoneEventDecision as runLogZoneEventDecisionMethod,
  runExtractZoneMatchFromLogLine as runExtractZoneMatchFromLogLineMethod
} from './app-guide-log-controller';
import {
  runGetRunTimerDisplayElapsedMs as runGetRunTimerDisplayElapsedMsMethod,
  runGetCurrentZoneElapsedMs as runGetCurrentZoneElapsedMsMethod,
  runGetCurrentTownElapsedMs as runGetCurrentTownElapsedMsMethod,
  runGetTotalTownElapsedMs as runGetTotalTownElapsedMsMethod,
  runGetCurrentTimerAct as runGetCurrentTimerActMethod,
  runGetCurrentActElapsedForDiagnostics as runGetCurrentActElapsedForDiagnosticsMethod,
  runBuildTimerDiagnosticsRecord as runBuildTimerDiagnosticsRecordMethod,
  runLogTimerDiagnostics as runLogTimerDiagnosticsMethod,
  runProcessRunTimerActivityFromLogLine as runProcessRunTimerActivityFromLogLineMethod,
  runIsEndgameT15CompletionLogLine as runIsEndgameT15CompletionLogLineMethod,
  runCompleteEndgameT15Run as runCompleteEndgameT15RunMethod,
  runClearRunTimerStartTimer as runClearRunTimerStartTimerMethod,
  runPersistRunTimer as runPersistRunTimerMethod,
  runScheduleRunTimerAutoStart as runScheduleRunTimerAutoStartMethod,
  runReconcileRunTimerState as runReconcileRunTimerStateMethod,
  runArmRunTimer as runArmRunTimerMethod,
  runStartRunTimerFromAnchor as runStartRunTimerFromAnchorMethod,
  runStartRunTimerNow as runStartRunTimerNowMethod,
  runPauseRunTimer as runPauseRunTimerMethod,
  runResumeRunTimer as runResumeRunTimerMethod,
  runResetRunTimer as runResetRunTimerMethod,
  runRestoreSavedRun as runRestoreSavedRunMethod,
  runFinishRunTimer as runFinishRunTimerMethod,
  runFinalizeCurrentActSplit as runFinalizeCurrentActSplitMethod,
  runTryRecordActSplitByAct as runTryRecordActSplitByActMethod,
  runRecordActTransitionByHint as runRecordActTransitionByHintMethod,
  runTryRecordActSplit as runTryRecordActSplitMethod,
  runHandleRunTimerAfterZoneEntered as runHandleRunTimerAfterZoneEnteredMethod,
  runProcessLevelUpFromLogLine as runProcessLevelUpFromLogLineMethod,
  runRecoverInterruptedTimer, runCheckpointRunActivity,
  runStartTimerVisualHeartbeat as runStartTimerVisualHeartbeatMethod,
  runStopTimerVisualHeartbeat as runStopTimerVisualHeartbeatMethod,
  runEmitRunTimerState as runEmitRunTimerStateMethod
} from './app-timer-controller';
import {
  runNormalizeCampaignBonusSceneName as runNormalizeCampaignBonusSceneNameMethod,
  runGetCampaignBonusContextGuideIds as runGetCampaignBonusContextGuideIdsMethod,
  runCampaignBonusRuleMatches as runCampaignBonusRuleMatchesMethod,
  runSetCampaignBonusDone as runSetCampaignBonusDoneMethod,
  runCampaignBonusMatchesChecklistItem as runCampaignBonusMatchesChecklistItemMethod,
  runSyncCampaignBonusWithChecklist as runSyncCampaignBonusWithChecklistMethod,
  runCampaignBonusTextIncludesAny as runCampaignBonusTextIncludesAnyMethod,
  runCampaignBonusTextIncludesAll as runCampaignBonusTextIncludesAllMethod,
  runCampaignBonusRewardMatchesParsedReward as runCampaignBonusRewardMatchesParsedRewardMethod,
  runGetCampaignBonusRewardFallbackScore as runGetCampaignBonusRewardFallbackScoreMethod,
  runGetCampaignBonusRewardFallbackMinScore as runGetCampaignBonusRewardFallbackMinScoreMethod,
  runFindCampaignBonusFromParsedReward as runFindCampaignBonusFromParsedRewardMethod,
  runGetCampaignBonusLogLineDedupeKey as runGetCampaignBonusLogLineDedupeKeyMethod,
  runRememberCampaignBonusLogLineKey as runRememberCampaignBonusLogLineKeyMethod,
  runApplyCampaignBonusMatchesFromLogLine as runApplyCampaignBonusMatchesFromLogLineMethod
} from './app-campaign-bonus-controller';
import {
  runClearMissedWarning as runClearMissedWarningMethod,
  runSyncRuntimeZoneFields as runSyncRuntimeZoneFieldsMethod,
  runUpdateZoneProgress as runUpdateZoneProgressMethod,
  runGetZoneProgress as runGetZoneProgressMethod,
  runMergeLikelyDoneKeywords as runMergeLikelyDoneKeywordsMethod,
  runSetLogStatus as runSetLogStatusMethod,
  runGetSnapshot as runGetSnapshotMethod,
  runGetOverlaySnapshot as runGetOverlaySnapshotMethod,
  runGetUiPreferencesSnapshot as runGetUiPreferencesSnapshotMethod,
  runClearBroadcastTimer as runClearBroadcastTimerMethod,
  runFlushBroadcastState as runFlushBroadcastStateMethod,
  runBroadcastState as runBroadcastStateMethod
} from './app-state-controller';
import {
  runApplyRealtimePrioritySetting as runApplyRealtimePrioritySettingMethod,
  runClearPerformancePriorityTimers as runClearPerformancePriorityTimersMethod,
  runScheduleRealtimePriorityApply as runScheduleRealtimePriorityApplyMethod
} from './app-performance-priority';

configureElectronStartup();
export class PoeOverlayApp {
    private configStore: ConfigStore;
    private readonly discordPresence = new DiscordPresenceService(
        () => buildDiscordActivity(this.config, this.currentZone, this.runtime.lastZoneSource, this.campaignBonuses),
        (status) => {
            this.runtime.discordPresenceStatus = status;
            if (!this.isQuitting) runBroadcastStateMethod.call(this);
        }
    );
    private guideService: GuideService;
    readonly zoneMatchExtractor: ZoneMatchExtractor;
    private campaignBonuses: CampaignBonusDefinition[];
    private logWatcher: LogWatcher;
    private readonly newRunDetector = new NewRunDetector();
    private timerClockSample: { wall: number; monotonic: number } | null = null;
    private logEventTime: number | null = null;
    private pendingNewRun: {
        abort: AbortController;
        timer: ReturnType<typeof setTimeout>;
        lines: Array<{ line: string; source: 'append' | 'bootstrap'; match: ExtractedZoneMatch | null; observedAt: number }>;
        chars: number;
    } | null = null;
    private overlayWindow: BrowserWindow | null;
    private settingsWindow: BrowserWindow | null;
    private companionWindow: BrowserWindow | null;
    private infoWindow: BrowserWindow | null;
    private communityWindow: BrowserWindow | null;
    private supportWindow: BrowserWindow | null;
    private reportWindow: BrowserWindow | null;
    private closeConfirmWindow: BrowserWindow | null;
    private newRunConfirmWindow: BrowserWindow | null = null;
    private newRunConfirmationDetails: NewRunConfirmationDetails | null = null;
    private resolveNewRunConfirmResult: ((response: number) => void) | null = null;
    private updateWindow: BrowserWindow | null;
    private tray: Tray | null;
    private processedCampaignRewardLogLineKeys: Set<string>;
    private processedCampaignRewardLogLineOrder: string[];
    private cachedUpdateCheckResult: UpdateCheckResult | null;
    private startupUpdateInfo: UpdateInfo | null;
    private autoUpdateService: AutoUpdateService;
    private timerDiagnosticsLog: TimerDiagnosticsLog;
    private config: AppConfig;
    private overlayMode: OverlayMode;
    private currentZone: CurrentZoneState;
    private runtime: AppSnapshot['runtime'];
    private isQuitting: boolean;
    private isClosingOverlayWindow: boolean;
    private isQuittingConfirmed: boolean;
    private isQuitConfirmationInFlight: boolean;
    private isOverlayCloseConfirmationInFlight: boolean;
    private pendingCloseConfirmResult: Promise<any> | any | null;
    private resolveCloseConfirmResult: ((value: any) => void) | null;
    private logWatcherRequestId = 0;
    private logInfoRefreshTimer: ReturnType<typeof setTimeout> | null;
    private checklistHistory: Array<{ zoneId: string; itemId: string }>;
    private broadcastTimer: ReturnType<typeof setTimeout> | null;
    private pendingSnapshot: AppSnapshot | null;
    private overlayBoundsTimer: ReturnType<typeof setTimeout> | null;
    private disposeWindowsCompatibility: (() => void) | null = null;
    private overlayAutoResizeSuspendedUntil: number;
    private overlayDragInProgress: boolean;
    private overlayDragBounds: OverlayBounds | null;
    private lastOverlayKnownBounds: OverlayBounds | null;
    private overlayBoundsSourceHint: { source: string; applyMode: string; expiresAt: number } | null;
    private companionBoundsTimer: ReturnType<typeof setTimeout> | null;
    private runTimerStartTimer: ReturnType<typeof setTimeout> | null;
    private timerVisualHeartbeat: ReturnType<typeof setInterval> | null;
    private lastTimerVisualHeartbeatSentAtMs: number | null;
    private updateCheckTimer: ReturnType<typeof setTimeout> | null;
    private isAutoUpdateCheckInFlight: boolean;
    private globalHotkeysRegistered: boolean;
    private registeredGlobalHotkeys: Set<string>;
    private performancePriorityTimers: ReturnType<typeof setTimeout>[];
    constructor() {
        if (process.platform === 'linux') {
            app.on('second-instance', (_event, argv) => {
                if (argv.includes('--toggle-overlay') && this.overlayWindow?.isVisible()) {
                    this.overlayWindow.hide();
                } else {
                    this.showOverlay();
                }
            });
        }
        this.configStore = new ConfigStore(join(app.getPath('userData'), 'config.json'));
        this.guideService = new GuideService();
        this.zoneMatchExtractor = new ZoneMatchExtractor(this.guideService);
        this.campaignBonuses = campaignBonusesData.bonuses as CampaignBonusDefinition[];
        this.logWatcher = new LogWatcher(this.guideService, {
            onLine: (line, source, zoneMatch, observedAt) => {
                this.runtime.lastLogLineAt = new Date().toISOString();
                this.runtime.lastLogLine = line;
                const measurement = performanceMonitor.beginLog();
                try { this.handleIncomingLogLine(line, source, zoneMatch, observedAt); }
                finally { performanceMonitor.endLog(measurement); }
            },
            onAppendLine: (line: any) => {
                this.runtime.lastAppendedLine = line;
            },
            onZoneDetected: (zoneMatch: any) => {
                this.runtime.lastMatcherReason = zoneMatch.matcherReason;
                this.runtime.lastMatchedAt = new Date().toISOString();
            },
            onStatusChange: (status: any, message: any) => {
                this.setLogStatus(status, message);
            },
            onRuntimeStateChange: (state: any) => {
                const shouldBroadcast = this.runtime.watchedLogPath !== state.watchedLogPath ||
                    this.runtime.logFileExists !== state.fileExists ||
                    this.runtime.watcherLastMatchedZone !== state.lastMatchedZone ||
                    Boolean(this.runtime.lastLiveZoneAt) !== Boolean(state.lastLiveZoneAt) ||
                    (this.runtime.lastActivityAt !== state.lastActivityAt &&
                        Math.floor(Date.parse(this.runtime.lastActivityAt ?? '') / 15000) !== Math.floor(Date.parse(state.lastActivityAt ?? '') / 15000)) ||
                    isLogActivityRecent(this.runtime.lastActivityAt, Date.parse(this.runtime.lastWatcherUpdateAt ?? '')) !==
                        isLogActivityRecent(state.lastActivityAt);
                this.runtime.watchedLogPath = state.watchedLogPath;
                this.runtime.currentLogOffset = state.currentOffset;
                this.runtime.logFileExists = state.fileExists;
                this.runtime.logFileSize = state.lastFileSize;
                this.runtime.lastAppendedLine = state.lastAppendedLine;
                this.runtime.watcherLastMatchedZone = state.lastMatchedZone;
                this.runtime.lastWatcherUpdateAt = state.lastUpdateTimestamp;
                this.runtime.lastReadAt = state.lastReadAt;
                this.runtime.lastActivityAt = state.lastActivityAt;
                this.runtime.lastLiveZoneAt = state.lastLiveZoneAt;
                this.runtime.lastMatchedAt = state.lastMatchedAt;
                this.runtime.lastMatcherReason = state.lastMatcherReason;
                if (shouldBroadcast) {
                    this.broadcastState();
                }
            }
        });
        this.overlayWindow = null;
        this.settingsWindow = null;
        this.companionWindow = null;
        this.infoWindow = null;
        this.communityWindow = null;
        this.supportWindow = null;
        this.reportWindow = null;
        this.closeConfirmWindow = null;
        this.updateWindow = null;
        this.tray = null;
        this.processedCampaignRewardLogLineKeys = new Set();
        this.processedCampaignRewardLogLineOrder = [];
        this.cachedUpdateCheckResult = null;
        this.startupUpdateInfo = null;
        this.autoUpdateService = new AutoUpdateService();
        this.autoUpdateService.onStateChanged((state: any) => this.broadcastAutoUpdateState(state));
        this.timerDiagnosticsLog = new TimerDiagnosticsLog();
        this.config = this.configStore.load();
        runRecoverInterruptedTimer.call(this);
        this.overlayMode = 'full';
        this.currentZone = {
            rawZoneName: null,
            guide: null,
            sceneKind: 'unknown',
            actHint: null
        };
        this.runtime = {
            timerNowMs: Date.now(),
            guideLoadedAt: null,
            lastLogLine: null,
            lastRawZoneName: null,
            lastMatchedZoneEn: null,
            lastMatchedZoneRu: null,
            lastMatchedGuideId: null,
            lastZoneSource: null,
            logWatcherStatus: 'idle',
            logWatcherMessage: DEFAULT_LOG_STATUS_MESSAGE,
            logFileExists: false,
            logFileSize: null,
            watchedLogPath: null,
            currentLogOffset: 0,
            lastAppendedLine: null,
            watcherLastMatchedZone: null,
            lastWatcherUpdateAt: null,
            lastReadAt: null,
            lastActivityAt: null,
            lastLiveZoneAt: null,
            lastMatchedAt: null,
            lastMatcherReason: 'none',
            lastLevelUpDetectedAt: null,
            lastLogLineAt: null,
            lastValidGameplayZoneAt: null,
            lastGameplayGuideId: null,
            lastGameplayZoneRu: null,
            lastGameplayAct: null,
            lastSceneSource: null,
            lastSceneSourceAt: null,
            overlayMode: 'full',
            missedWarningZoneRu: null,
            missedWarningItems: [],
            endgameT15CompletionNotice: null
        };
        this.isQuitting = false;
        this.isClosingOverlayWindow = false;
        this.isQuittingConfirmed = false;
        this.isQuitConfirmationInFlight = false;
        this.isOverlayCloseConfirmationInFlight = false;
        this.pendingCloseConfirmResult = null;
        this.resolveCloseConfirmResult = null;
        this.logInfoRefreshTimer = null;
        this.checklistHistory = [];
        this.broadcastTimer = null;
        this.pendingSnapshot = null;
        this.overlayBoundsTimer = null;
        this.overlayAutoResizeSuspendedUntil = 0;
        this.overlayDragInProgress = false;
        this.overlayDragBounds = null;
        this.lastOverlayKnownBounds = null;
        this.overlayBoundsSourceHint = null;
        this.companionBoundsTimer = null;
        this.runTimerStartTimer = null;
        this.timerVisualHeartbeat = null;
        this.lastTimerVisualHeartbeatSentAtMs = null;
        this.updateCheckTimer = null;
        this.isAutoUpdateCheckInFlight = false;
        this.globalHotkeysRegistered = false;
        this.registeredGlobalHotkeys = new Set();
        this.performancePriorityTimers = [];
    }
    async bootstrap() {
        await showConfigRecoveryNotice(this.configStore, this.getCurrentLanguage());
        this.overlayMode = this.getStartupOverlayMode();
        this.runtime.overlayMode = this.overlayMode;
        this.loadGuide();
        this.restoreLastZoneFromConfig();
        this.reconcileRunTimerState();
        await this.ensureLogFile();
        if (this.config.logFilePath && process.platform === 'linux') {
            const last = await characterHistory(this.config.logFilePath);
            if (last && (this.config.currentLevel === last.level || this.config.currentLevel === null)) {
                this.runtime.lastCharacter = last;
                if (this.config.currentLevel === null) {
                    this.config = this.configStore.update({ currentLevel: last.level });
                }
            }
        }
        this.registerGlobalHotkeys();
        this.registerIpc();
        this.logTimerDiagnostics('timer-diagnostics-enabled', {
            source: 'main',
            note: 'env-flag-detected-at-bootstrap'
        });
        if (DIRECT_COMPOSITION_COMPAT_ENABLED) {
            this.logTimerDiagnostics('overlay-direct-composition-compat-enabled', {
                source: 'main.command-line',
                note: 'Windows compatibility mode: Chromium DirectComposition disabled for smoother inactive overlay rendering over games'
            });
        }
        this.createOverlayWindow();
        this.scheduleRealtimePriorityApply(this.config.realtimePriorityEnabled);
        this.startTimerVisualHeartbeat();
        this.createTray();
        this.bindAppEvents();
        this.scheduleStartupUpdateCheck();
        if (!this.config.logFilePath) {
            this.openSettingsWindow();
        }
        else {
            await this.startLogWatcher(this.config.logFilePath, this.config.ignoreExistingLogOnNextStart);
        }
        this.broadcastState();
    }
    bindAppEvents() {
        this.disposeWindowsCompatibility?.();
        this.disposeWindowsCompatibility = bindWindowsCompatibility(this);
        app.on('before-quit', (event: any) => {
            if (this.isQuittingConfirmed) {
                this.prepareForQuit();
                return;
            }
            if (this.isQuitConfirmationInFlight) {
                event.preventDefault();
                this.closeConfirmWindow?.show();
                this.closeConfirmWindow?.focus();
                return;
            }
            if (this.config.runTimer.status !== 'running') {
                this.isQuittingConfirmed = true;
                this.prepareForQuit();
                return;
            }
            event.preventDefault();
            void this.confirmQuitWhileRunTimerIsRunning();
        });
        app.on('window-all-closed', () => {
            // Keep the tray app alive when the overlay window itself is closed.
            // Explicit app.quit() still works through the tray/menu and goes through before-quit above.
        });
    }
    prepareForQuit() {
        if (this.isQuitting) {
            return;
        }
        this.isQuitting = true;
        this.discordPresence.stop();
        this.disposeWindowsCompatibility?.();
        this.disposeWindowsCompatibility = null;
        this.resetNewRunDetection();
        this.stopTimerVisualHeartbeat();
        this.clearPerformancePriorityTimers();
        if (this.closeConfirmWindow && !this.closeConfirmWindow.isDestroyed()) {
            this.closeConfirmWindow.destroy();
        }
        this.closeConfirmWindow = null;
        if (this.communityWindow && !this.communityWindow.isDestroyed()) {
            this.communityWindow.destroy();
        }
        this.communityWindow = null;
        if (this.supportWindow && !this.supportWindow.isDestroyed()) {
            this.supportWindow.destroy();
        }
        this.supportWindow = null;
        if (this.reportWindow && !this.reportWindow.isDestroyed()) {
            this.reportWindow.destroy();
        }
        this.reportWindow = null;
        if (this.updateWindow && !this.updateWindow.isDestroyed()) {
            this.updateWindow.destroy();
        }
        this.updateWindow = null;
        this.pendingCloseConfirmResult = null;
        this.resolveCloseConfirmResult = null;
        if (this.updateCheckTimer) {
            clearTimeout(this.updateCheckTimer);
            this.updateCheckTimer = null;
        }
        this.clearLogFileInfoRefreshTimer();
        this.clearBroadcastTimer();
        this.persistOverlayBoundsImmediately();
        this.persistCompanionBoundsImmediately();
        if (this.overlayBoundsTimer) {
            clearTimeout(this.overlayBoundsTimer);
            this.overlayBoundsTimer = null;
        }
        if (this.companionBoundsTimer) {
            clearTimeout(this.companionBoundsTimer);
            this.companionBoundsTimer = null;
        }
        this.clearRunTimerStartTimer();
        globalShortcut.unregisterAll();
        this.registeredGlobalHotkeys.clear();
        this.globalHotkeysRegistered = false;
        this.logWatcher.stop();
    }
    private applyIncomingLogLine(line: string, source: 'append' | 'bootstrap', match: ExtractedZoneMatch | null, observedAt: number) {
        runApplyIncomingLogLine.call(this, line, source, match, observedAt);
    }
    cancelPendingNewRun(): void {
        const pending = this.pendingNewRun;
        if (!pending) return;
        this.pendingNewRun = null;
        clearTimeout(pending.timer);
        pending.abort.abort();
        for (const item of pending.lines) this.applyIncomingLogLine(item.line, item.source, item.match, item.observedAt);
    }
    showNewRunConfirmation(details: NewRunConfirmationDetails, signal: AbortSignal) {
        return showNewRunConfirmationWindow.call(this, details, signal);
    }
    resetNewRunDetection(): void {
        this.cancelPendingNewRun();
        this.newRunDetector.reset();
    }
    handleIncomingLogLine(line: string, source: 'append' | 'bootstrap', match: ExtractedZoneMatch | null, observedAt = Date.now()): void {
        if (this.pendingNewRun) {
            const pending = this.pendingNewRun;
            pending.lines.push({ line, source, match, observedAt });
            pending.chars += line.length;
            // Fail closed (keep the current run) rather than dropping log events.
            if (source !== 'append' || pending.lines.length >= 2048 || pending.chars >= 1_000_000) this.cancelPendingNewRun();
            return;
        }
        const now = observedAt;
        const candidate = this.newRunDetector.observe(line, source, match, now);
        const archive = candidate ? this.buildSavedRunHistoryEntry(null, now, true) : null;
        if (!archive || this.isQuitting) {
            this.applyIncomingLogLine(line, source, match, observedAt);
            return;
        }
        const abort = new AbortController();
        const pending = {
            abort, timer: setTimeout(() => this.cancelPendingNewRun(), 60_000),
            lines: [{ line, source, match, observedAt }], chars: line.length
        };
        this.pendingNewRun = pending;
        const oldTimerState = JSON.stringify(this.config.runTimer);
        const oldProfile = this.config.campaignProfile;
        const ru = this.getCurrentLanguage() === 'ru';
        void this.showNewRunConfirmation({
            language: this.getCurrentLanguage(), theme: this.config.theme, elapsedMs: archive.totalElapsedMs
        }, abort.signal).then(({ response }: { response: number }) => {
            if (this.pendingNewRun !== pending) return;
            if (response !== 0 || this.isQuitting || JSON.stringify(this.config.runTimer) !== oldTimerState || this.config.campaignProfile !== oldProfile) {
                this.cancelPendingNewRun();
                return;
            }
            this.pendingNewRun = null;
            clearTimeout(pending.timer);
            // Persist history and cleared progress in ONE config-store write.
            // The old snapshot is captured before the new Riverbank is applied.
            try {
                this.config = this.configStore.resetProgress(this.buildSavedRunHistoryEntry(null, now, true) ?? archive);
            } catch (error) {
                diagnosticWarn('new-run', 'Could not archive and reset run', { error: String(error) });
                for (const item of pending.lines) this.applyIncomingLogLine(item.line, item.source, item.match, item.observedAt);
                void this.showMessageBoxSafe({ type: 'error', message: ru ? 'Не удалось сохранить забег. Прогресс не сброшен.' : 'Could not save the run. Progress was not reset.' }).catch(() => {});
                return;
            }
            this.resetLocalProgressRuntime();
            const first = pending.lines.shift();
            if (first) this.applyIncomingLogLine(first.line, first.source, first.match, first.observedAt);
            this.startRunTimerFromAnchor(now, 'main.new-run-confirmed');
            for (const item of pending.lines) this.applyIncomingLogLine(item.line, item.source, item.match, item.observedAt);
        }).catch((error: unknown) => {
            diagnosticWarn('new-run', 'New run dialog failed', { error: String(error) });
            if (this.pendingNewRun === pending) this.cancelPendingNewRun();
        });
    }
    resetLocalProgress(archivedRun?: SavedRunHistoryEntry): void {
        // Manual reset archives any existing progress in the same transaction.
        const archive = archivedRun ?? this.buildSavedRunHistoryEntry(null, Date.now(), true) ?? undefined;
        this.config = this.configStore.resetProgress(archive, Boolean(archivedRun));
        this.resetLocalProgressRuntime();
    }
    private resetLocalProgressRuntime(): void {
        this.clearRunTimerStartTimer();
        this.checklistHistory.length = 0;
        this.processedCampaignRewardLogLineKeys.clear();
        this.processedCampaignRewardLogLineOrder.length = 0;
        this.currentZone = { rawZoneName: null, guide: null, sceneKind: 'unknown', actHint: null };
        this.runtime.lastRawZoneName = null;
        this.runtime.lastMatchedZoneEn = null;
        this.runtime.lastMatchedZoneRu = null;
        this.runtime.lastMatchedGuideId = null;
        this.runtime.lastGameplayGuideId = null;
        this.runtime.lastGameplayZoneRu = null;
        this.runtime.lastGameplayAct = null;
        this.runtime.lastValidGameplayZoneAt = null;
        this.runtime.lastZoneSource = null;
        this.runtime.lastCharacter = null;
        this.runtime.lastLevelUpDetectedAt = null;
        this.runtime.missedWarningZoneRu = null;
        this.runtime.missedWarningItems = [];
        this.runtime.endgameT15CompletionNotice = null;
        this.emitRunTimerState();
        this.refreshTrayMenu();
        this.broadcastState();
    }
    getQuitDialogOwnerWindow() {
        const focusedWindow = BrowserWindow.getFocusedWindow();
        if (focusedWindow && !focusedWindow.isDestroyed()) {
            return focusedWindow;
        }
        return [this.overlayWindow, this.settingsWindow, this.companionWindow, this.infoWindow, this.communityWindow, this.supportWindow, this.reportWindow].find((win: any) => Boolean(win && !win.isDestroyed() && win.isVisible()));
    }
    async showMessageBoxSafe(options: any) {
        const owner = this.getQuitDialogOwnerWindow();
        return owner ? dialog.showMessageBox(owner, options) : dialog.showMessageBox(options);
    }
    getCurrentLanguage() {
        return this.config?.appLanguage === 'en' ? 'en' : 'ru';
    }
    t(key: string, params?: Record<string, string | number | null | undefined>) {
        return translate(this.getCurrentLanguage(), key, params);
    }
    getUpdateWindowOwner() {
        return runGetUpdateWindowOwnerMethod.apply(this, arguments as any);
    }
    broadcastAutoUpdateState(state: any) {
        return runBroadcastAutoUpdateStateMethod.apply(this, arguments as any);
    }

    scheduleStartupUpdateCheck() {
        return runScheduleStartupUpdateCheckMethod.apply(this, arguments as any);
    }
    async runStartupUpdateCheck() {
        return runRunStartupUpdateCheckMethod.apply(this, arguments as any);
    }
    async checkForUpdates(showErrors: any = true) {
        return runCheckForUpdatesMethod.apply(this, arguments as any);
    }
    openUpdateWindow(updateInfo: any = null) {
        return runOpenUpdateWindowMethod.apply(this, arguments as any);
    }
    settleCloseConfirm(result: any) {
        return runSettleCloseConfirmMethod.apply(this, arguments as any);
    }
    async showCustomQuitConfirmation() {
        return runShowCustomQuitConfirmationMethod.apply(this, arguments as any);
    }
    async showNativeQuitConfirmation() {
        return runShowNativeQuitConfirmationMethod.apply(this, arguments as any);
    }
    buildManualPausedRunTimer(now: any) {
        return runBuildManualPausedRunTimerMethod.apply(this, arguments as any);
    }
    pauseRunTimerForQuit(now: any = Date.now()) {
        return runPauseRunTimerForQuitMethod.apply(this, arguments as any);
    }
    async confirmQuitWhileRunTimerIsRunning() {
        return runConfirmQuitWhileRunTimerIsRunningMethod.apply(this, arguments as any);
    }
    async installAutoUpdate() {
        return runInstallAutoUpdateMethod.apply(this, arguments as any);
    }

    registerIpc() {
        return runRegisterIpcMethod.apply(this, arguments as any);
    }
    applyRealtimePrioritySetting(enabled: any = this.config.realtimePriorityEnabled) {
        return runApplyRealtimePrioritySettingMethod.apply(this, arguments as any);
    }
    scheduleRealtimePriorityApply(enabled: any = this.config.realtimePriorityEnabled) {
        return runScheduleRealtimePriorityApplyMethod.apply(this, arguments as any);
    }
    clearPerformancePriorityTimers() {
        return runClearPerformancePriorityTimersMethod.apply(this, arguments as any);
    }
    logOverlayBoundsEvent(level: 'warn' | 'info', payload: unknown) {
        return runLogOverlayBoundsEventMethod(level, payload);
    }
    getOverlayBoundsSourceHint() {
        return runGetOverlayBoundsSourceHintMethod.apply(this, arguments as any);
    }
    setOverlayBoundsSourceHint(source: any, applyMode: any) {
        return runSetOverlayBoundsSourceHintMethod.apply(this, arguments as any);
    }
    applyOverlayWindowBounds(source: any, requestedBounds: any, options: any = {}) {
        return runApplyOverlayWindowBoundsMethod.apply(this, arguments as any);
    }
    handleOverlayWindowBoundsEvent(eventName: any) {
        return runHandleOverlayWindowBoundsEventMethod.apply(this, arguments as any);
    }
    createOverlayWindow() {
        return runCreateOverlayWindowMethod.apply(this, arguments as any);
    }
    getConfiguredHotkeys() {
        return runGetConfiguredHotkeysMethod.apply(this, arguments as any);
    }
    registerGlobalHotkeys() {
        return runRegisterGlobalHotkeysMethod.apply(this, arguments as any);
    }
    getLocalInputAccelerator(input: any) {
        return runGetLocalInputAcceleratorMethod.apply(this, arguments as any);
    }
    attachManualHotkeys(window: any) {
        return runAttachManualHotkeysMethod.apply(this, arguments as any);
    }
    toggleSettingsWindow() {
        return runToggleSettingsWindowMethod.apply(this, arguments as any);
    }
    openSettingsWindow() {
        return runOpenSettingsWindowMethod.apply(this, arguments as any);
    }
    toggleCompanionWindow() {
        return runToggleCompanionWindowMethod.apply(this, arguments as any);
    }
    openCompanionWindow() {
        return runOpenCompanionWindowMethod.apply(this, arguments as any);
    }
    openInfoWindow() {
        return runOpenInfoWindowMethod.apply(this, arguments as any);
    }
    openCommunityWindow() {
        return runOpenCommunityWindowMethod.apply(this, arguments as any);
    }
    openSupportWindow() {
        return runOpenSupportWindowMethod.apply(this, arguments as any);
    }
    openReportIssueWindow() {
        return runOpenReportIssueWindowMethod.apply(this, arguments as any);
    }
    createTray() {
        return runCreateTrayMethod.apply(this, arguments as any);
    }
    getHotkeyTrayLabel() {
        return runGetHotkeyTrayLabelMethod.apply(this, arguments as any);
    }
    refreshTrayMenu() {
        return runRefreshTrayMenuMethod.apply(this, arguments as any);
    }
    async appendDevSampleLine() {
        return runAppendDevSampleLineMethod.apply(this, arguments as any);
    }
    async requestCloseOverlayWindow() {
        return runRequestCloseOverlayWindowMethod.apply(this, arguments as any);
    }
    quitApplicationFromOverlayClose() {
        return runQuitApplicationFromOverlayCloseMethod.apply(this, arguments as any);
    }
    closeOverlayWindow() {
        return runCloseOverlayWindowMethod.apply(this, arguments as any);
    }
    showOverlayInactive() {
        return runShowOverlayInactiveMethod.apply(this, arguments as any);
    }
    showOverlay() {
        return runShowOverlayMethod.apply(this, arguments as any);
    }
    setOverlayMode(mode: any) {
        return runSetOverlayModeMethod.apply(this, arguments as any);
    }
    toggleOverlayMode() {
        return runToggleOverlayModeMethod.apply(this, arguments as any);
    }
    async loadWindowPage(window: any, page: any) {
        return runLoadWindowPageMethod.apply(this, arguments as any);
    }
    getStartupOverlayMode() {
        return runGetStartupOverlayModeMethod.apply(this, arguments as any);
    }
    getOverlayMinimumSize(mode: OverlayMode, density: OverlayDensity = this.config.overlayDensity, scale: OverlayScale = this.config.overlayScale) {
        return runGetOverlayMinimumSizeMethod(mode, density, scale);
    }
    getOverlayMaximumOffscreenX(width: number) {
        return runGetOverlayMaximumOffscreenXMethod(width);
    }
    getOverlayMinimumVisibleWidth(width: number) {
        return runGetOverlayMinimumVisibleWidthMethod(width);
    }
    getOverlayMinimumVisibleHeight(height: number) {
        return runGetOverlayMinimumVisibleHeightMethod(height);
    }
    getOverlayScaledDefaultBounds(mode: any, density: any = this.config.overlayDensity) {
        return runGetOverlayScaledDefaultBoundsMethod.apply(this, arguments as any);
    }
    getOverlayVirtualWorkArea() {
        return runGetOverlayVirtualWorkAreaMethod();
    }
    normalizeOverlayBoundsForMode(bounds: any, mode: any, density: any = this.config.overlayDensity) {
        return runNormalizeOverlayBoundsForModeMethod.apply(this, arguments as any);
    }
    isBoundsVisible(bounds: any) {
        return runIsBoundsVisibleMethod.apply(this, arguments as any);
    }
    getFullOverlayFallbackBounds() {
        return runGetFullOverlayFallbackBoundsMethod.apply(this, arguments as any);
    }
    getTimerOnlyOverlayFallbackBounds() {
        return runGetTimerOnlyOverlayFallbackBoundsMethod.apply(this, arguments as any);
    }
    getCompactOverlayFallbackBounds() {
        return runGetCompactOverlayFallbackBoundsMethod.apply(this, arguments as any);
    }
    getSavedOverlayBoundsForState(mode: any, density: any = this.config.overlayDensity) {
        return runGetSavedOverlayBoundsForStateMethod.apply(this, arguments as any);
    }
    getFallbackOverlayBoundsForState(mode: any, density: any = this.config.overlayDensity) {
        return runGetFallbackOverlayBoundsForStateMethod.apply(this, arguments as any);
    }
    getOverlayBoundsForMode(mode: any, density: any = this.config.overlayDensity) {
        return runGetOverlayBoundsForModeMethod.apply(this, arguments as any);
    }
    getCompanionBounds() {
        return runGetCompanionBoundsMethod.apply(this, arguments as any);
    }
    persistOverlayBoundsForState(mode: any, density: any, bounds: any) {
        return runPersistOverlayBoundsForStateMethod.apply(this, arguments as any);
    }
    persistOverlayBoundsForCurrentState(bounds: any) {
        return runPersistOverlayBoundsForCurrentStateMethod.apply(this, arguments as any);
    }
    persistOverlayBoundsImmediately() {
        return runPersistOverlayBoundsImmediatelyMethod.apply(this, arguments as any);
    }
    persistOverlayBounds() {
        return runPersistOverlayBoundsMethod.apply(this, arguments as any);
    }
    persistCompanionBoundsImmediately() {
        return runPersistCompanionBoundsImmediatelyMethod.apply(this, arguments as any);
    }
    persistCompanionBounds() {
        return runPersistCompanionBoundsMethod.apply(this, arguments as any);
    }
    loadGuide() {
        return runLoadGuideMethod.apply(this, arguments as any);
    }
    restoreLastZoneFromConfig() {
        return runRestoreLastZoneFromConfigMethod.apply(this, arguments as any);
    }
    rebindCurrentZoneAfterGuideReload() {
        return runRebindCurrentZoneAfterGuideReloadMethod.apply(this, arguments as any);
    }
    async ensureLogFile() {
        return runEnsureLogFileMethod.apply(this, arguments as any);
    }
    async findAutoLogFile() {
        return runFindAutoLogFileMethod.apply(this, arguments as any);
    }
    async isReadable(filePath: any) {
        return runIsReadableMethod.apply(this, arguments as any);
    }
    clearLogFileInfoRefreshTimer() {
        return runClearLogFileInfoRefreshTimerMethod.apply(this, arguments as any);
    }
    scheduleLogFileInfoRefresh() {
        return runScheduleLogFileInfoRefreshMethod.apply(this, arguments as any);
    }
    async refreshLogFileInfo(filePath: any = this.config.logFilePath) {
        return runRefreshLogFileInfoMethod.apply(this, arguments as any);
    }
    async startLogWatcher(filePath: any, skipBootstrap: any = false) {
        return runStartLogWatcherMethod.apply(this, arguments as any);
    }
    setCurrentZone(
        rawZoneName: any,
        source: any,
        guide: any = this.guideService.findByZoneName(rawZoneName),
        actHint: any = null,
        options: { preserveExplicitGuide?: boolean; areaLevel?: number | null } = {}
    ) {
        return runSetCurrentZoneMethod.apply(this, arguments as any);
    }
    handleZoneLeave(_previousGuide: any) {
        return runHandleZoneLeaveMethod.apply(this, arguments as any);
    }
    getRunTimerDisplayElapsedMs(now: any = Date.now()) {
        return runGetRunTimerDisplayElapsedMsMethod.apply(this, arguments as any);
    }
    getCurrentZoneElapsedMs(now: any = Date.now()) {
        return runGetCurrentZoneElapsedMsMethod.apply(this, arguments as any);
    }
    getCurrentTownElapsedMs(_now: any = Date.now()) {
        return runGetCurrentTownElapsedMsMethod.apply(this, arguments as any);
    }
    getTotalTownElapsedMs(_now: any = Date.now()) {
        return runGetTotalTownElapsedMsMethod.apply(this, arguments as any);
    }
    getCurrentTimerAct() {
        return runGetCurrentTimerActMethod.apply(this, arguments as any);
    }
    getCurrentActElapsedForDiagnostics(now: any = Date.now(), currentAct: any = this.getCurrentTimerAct()) {
        return runGetCurrentActElapsedForDiagnosticsMethod.apply(this, arguments as any);
    }
    buildTimerDiagnosticsRecord(payload: any) {
        return runBuildTimerDiagnosticsRecordMethod.apply(this, arguments as any);
    }
    logTimerDiagnostics(event: any, payload: any = {}) {
        return runLogTimerDiagnosticsMethod.apply(this, arguments as any);
    }
    setSceneWithoutGuide(rawZoneName: any, source: any, sceneKind: any, actHint: any = null, areaId?: string | null, confirmedTraversal = false) {
        return runSetSceneWithoutGuideMethod.apply(this, arguments as any);
    }
    isEndgameT15CompletionLogLine(line: any) {
        return runIsEndgameT15CompletionLogLineMethod.apply(this, arguments as any);
    }
    completeEndgameT15Run(line: any) {
        return runCompleteEndgameT15RunMethod.apply(this, arguments as any);
    }
    setTownScene(rawZoneName: any, source: any, _explicitActHint: number | null = null, _matchedGuide?: GuideEntry | null) {
        return runSetTownSceneMethod.apply(this, arguments as any);
    }
    recordVisitedZone(guide: any, enteredAt: any) {
        return runRecordVisitedZoneMethod.apply(this, arguments as any);
    }
    openTownVisit(_townName: any, _now: any) {
        return runOpenTownVisitMethod.apply(this, arguments as any);
    }
    closeTownVisit(_now: any) {
        return runCloseTownVisitMethod.apply(this, arguments as any);
    }
    handleRunTimerAfterTownEntered(_now: any) {
        return runHandleRunTimerAfterTownEnteredMethod.apply(this, arguments as any);
    }
    recordZoneTimeEntry(guide: any, now: any, persist = true) {
        return runRecordZoneTimeEntryMethod.apply(this, arguments as any);
    }
    collectVisitedGuides() {
        return runCollectVisitedGuidesMethod.apply(this, arguments as any);
    }
    buildRunSummary(runTimer: any, totalElapsedMs: any, finishedAt: any, zoneTimeHistory?: ZoneTimeEntry[]) {
        return runBuildRunSummaryMethod.apply(this, arguments as any);
    }
    getActiveLevelReminder() {
        return runGetActiveLevelReminderMethod.apply(this, arguments as any);
    }
    normalizeSceneSource(rawSceneSource: any) {
        return runNormalizeSceneSourceMethod.apply(this, arguments as any);
    }
    getZoneMatchActHint(zoneMatch: any) {
        return runGetZoneMatchActHintMethod.apply(this, arguments as any);
    }
    getFallbackActHintForScene(sceneKind: any, explicitActHint: any = null) {
        return runGetFallbackActHintForSceneMethod.apply(this, arguments as any);
    }
    isUnknownOrNullScene(rawSceneSource: any) {
        return runIsUnknownOrNullSceneMethod.apply(this, arguments as any);
    }
    isActLabelScene(rawSceneSource: any) {
        return runIsActLabelSceneMethod.apply(this, arguments as any);
    }
    isLoginLikeScene(rawSceneSource: any) {
        return runIsLoginLikeSceneMethod.apply(this, arguments as any);
    }
    isTownScene(rawSceneSource: any) {
        return runIsTownSceneMethod.apply(this, arguments as any);
    }
    isTownSceneWithGuide(rawSceneSource: any, guide: any) {
        return runIsTownSceneWithGuideMethod.apply(this, arguments as any);
    }
    isValidGameplaySceneSource(rawSceneSource: any, guide: any = rawSceneSource ? this.guideService.findByZoneName(rawSceneSource) : null) {
        return runIsValidGameplaySceneSourceMethod.apply(this, arguments as any);
    }
    getIgnoredZoneEventReason(zoneMatch: any) {
        return runGetIgnoredZoneEventReasonMethod.apply(this, arguments as any);
    }
    logZoneEventDecision(zoneMatch: any, action: any, reason: any = null) {
        return runLogZoneEventDecisionMethod.apply(this, arguments as any);
    }
    extractZoneMatchFromLogLine(line: any) {
        return runExtractZoneMatchFromLogLineMethod.apply(this, arguments as any);
    }
    processRunTimerActivityFromLogLine(line: any, source: any, zoneMatch?: import('./services/guide-service').ExtractedZoneMatch | null) {
        return runProcessRunTimerActivityFromLogLineMethod.apply(this, arguments as any);
    }
    clearRunTimerStartTimer() {
        return runClearRunTimerStartTimerMethod.apply(this, arguments as any);
    }
    persistRunTimer(nextRunTimer: any, diagnosticsPayload: any = null) {
        return runPersistRunTimerMethod.apply(this, arguments as any);
    }
    scheduleRunTimerAutoStart() {
        return runScheduleRunTimerAutoStartMethod.apply(this, arguments as any);
    }
    reconcileRunTimerState() {
        return runReconcileRunTimerStateMethod.apply(this, arguments as any);
    }
    armRunTimer(shouldBroadcast: any = true) {
        return runArmRunTimerMethod.apply(this, arguments as any);
    }
    startRunTimerFromAnchor(startedAt: any, source: any = 'main.start-run-timer') {
        return runStartRunTimerFromAnchorMethod.apply(this, arguments as any);
    }
    startRunTimerNow() {
        return runStartRunTimerNowMethod.apply(this, arguments as any);
    }
    pauseRunTimer() {
        return runPauseRunTimerMethod.apply(this, arguments as any);
    }
    resumeRunTimer() {
        return runResumeRunTimerMethod.apply(this, arguments as any);
    }
    resetRunTimer(save = false) {
        return runResetRunTimerMethod.call(this, save);
    }
    private buildSavedRunHistoryEntry(label: string | null = null, now = Date.now(), includeProgress = false,
        runTimer: RunTimerState = this.config.runTimer, zoneTimeHistory: ZoneTimeEntry[] = this.config.zoneTimeHistory): SavedRunHistoryEntry | null {
        const safeLabel = typeof label === 'string' && label.trim().length > 0
            ? label.trim().slice(0, 80)
            : null;
        const totalElapsedMs = runTimer.status === 'finished' ? runTimer.elapsedMs : this.getRunTimerDisplayElapsedMs(now);
        const hasAnyRunData = totalElapsedMs > 0 || runTimer.actSplits.length > 0 || zoneTimeHistory.length > 0;
        const hasLocalProgress = includeProgress && ((this.config.currentLevel ?? 0) > 1 ||
            this.config.visitedZones.some(zone => zone.zoneId !== 'a0_riverbank_miller') ||
            Object.keys(this.config.campaignBonusProgress).length > 0 ||
            Object.values(this.config.zoneProgress).some(zone => Object.keys(zone.itemStates).length > 0));
        if (!hasAnyRunData && !hasLocalProgress) {
            return null;
        }

        const currentAct = this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        const longestZones = [...zoneTimeHistory]
            .sort((left: any, right: any) => right.elapsedMs - left.elapsedMs)
            .slice(0, 5);
        const runLabelLocale = this.config.appLanguage === 'en' ? 'en-US' : 'ru-RU';
        const defaultRunLabel = `${this.t('companion.savedRunFallback')} · ${new Date(now).toLocaleString(runLabelLocale)}`;
        const entry: SavedRunHistoryEntry = {
            campaignProfile: this.config.campaignProfile,
            id: `run-${now}-${Math.random().toString(36).slice(2, 8)}`,
            label: safeLabel ?? defaultRunLabel,
            savedAt: now,
            totalElapsedMs,
            currentAct,
            status: runTimer.status,
            actSplits: [...runTimer.actSplits],
            longestZones,
            zoneTimeHistory: [...zoneTimeHistory],
            ...(runTimer.zoneHistoryIncomplete ? { zoneHistoryIncomplete: true as const } : {}),
            ...(includeProgress ? { progress: {
                // Do not restore an old known guide when the last scene was an
                // uncharted area. Preserve its raw name and the saved act hint.
                lastZoneName: (this.currentZone.sceneKind === 'gameplay' || this.currentZone.sceneKind === 'unknown' || this.currentZone.sceneKind === 'town') && !this.runtime.lastGameplayGuideId
                    ? (this.currentZone.rawZoneName ?? this.config.lastZoneName)
                    : (this.runtime.lastGameplayZoneRu ?? this.config.lastZoneName),
                currentLevel: this.config.currentLevel,
                zoneProgress: this.config.zoneProgress,
                visitedZones: this.config.visitedZones,
                campaignBonusProgress: this.config.campaignBonusProgress,
                levelRemindersState: this.config.levelRemindersState
            } } : {}),
            runTimer: {
                ...runTimer,
                status: runTimer.status === 'running' ? 'paused' : runTimer.status,
                elapsedMs: totalElapsedMs,
                resumedAt: null,
                pausedAt: runTimer.status === 'finished' ? runTimer.pausedAt : now,
                currentZoneElapsedMs: runTimer.status === 'finished' ? runTimer.currentZoneElapsedMs : this.getCurrentZoneElapsedMs(now),
                lastZoneEnteredAt: null,
                pauseReason: runTimer.status === 'running' ? 'manual' : runTimer.pauseReason
            }
        };

        const sameSession = (item: SavedRunHistoryEntry) =>
            item.campaignProfile === entry.campaignProfile &&
            item.runTimer.startedAt === runTimer.startedAt &&
            (!item.runTimer.runId || !runTimer.runId || item.runTimer.runId === runTimer.runId);
        if (runTimer.status === 'finished' && runTimer.finishedAt !== null) {
            const finished = this.config.runHistory.find(item => sameSession(item) &&
                item.runTimer.status === 'finished' && item.runTimer.finishedAt === runTimer.finishedAt &&
                item.runTimer.finishReason === runTimer.finishReason && item.totalElapsedMs === totalElapsedMs);
            if (finished) {
                const previousProgress = finished.recoveryProgress ?? finished.progress;
                const progressed = entry.progress && JSON.stringify(entry.progress) !== JSON.stringify(previousProgress);
                if (!progressed && !safeLabel) return finished;
                return { ...finished, ...(safeLabel ? { label: safeLabel } : {}),
                    ...(progressed ? { recoveryProgress: entry.progress } : {}) };
            }
        } else {
            const matching = this.config.runHistory.find(item => sameSession(item) && item.status === entry.status &&
                item.totalElapsedMs === totalElapsedMs && item.runTimer.pauseCount === runTimer.pauseCount &&
                item.runTimer.currentZoneElapsedMs === entry.runTimer.currentZoneElapsedMs &&
                JSON.stringify([item.currentAct, item.actSplits, item.zoneTimeHistory, item.progress]) ===
                JSON.stringify([entry.currentAct, entry.actSplits, entry.zoneTimeHistory, entry.progress]));
            if (matching) return safeLabel ? { ...matching, label: safeLabel } : matching;
        }
        return entry;
    }
    saveCurrentRunToHistory(label: string | null = null) {
        const entry = this.buildSavedRunHistoryEntry(label, Date.now(), true);
        if (!entry) return;
        this.config = this.configStore.update({
            runHistory: [entry, ...this.config.runHistory.filter((item: SavedRunHistoryEntry) => item.id !== entry.id)]
        });
        this.broadcastState();
    }
    restoreSavedRun(runId: string) {
        return runRestoreSavedRunMethod.call(this, runId);
    }
    deleteSavedRun(runId: string) {
        this.config = this.configStore.update({
            runHistory: this.config.runHistory.filter((item: SavedRunHistoryEntry) => item.id !== runId)
        });
        this.broadcastState();
    }
    finishRunTimer(reason?: RunTimerState['finishReason'], at?: number) {
        return runFinishRunTimerMethod.call(this, reason, at);
    }
    finalizeCurrentActSplit(runTimer: any, now: any) {
        return runFinalizeCurrentActSplitMethod.apply(this, arguments as any);
    }
    tryRecordActSplitByAct(previousAct: any, nextAct: any, now: any) {
        return runTryRecordActSplitByActMethod.apply(this, arguments as any);
    }
    recordActTransitionByHint(previousAct: any, nextAct: any, now: any) {
        return runRecordActTransitionByHintMethod.apply(this, arguments as any);
    }
    tryRecordActSplit(previousGuide: any, nextGuide: any, now: any) {
        return runTryRecordActSplitMethod.apply(this, arguments as any);
    }
    handleRunTimerAfterZoneEntered(previousGuide: any, nextGuide: any, now: any) {
        return runHandleRunTimerAfterZoneEnteredMethod.apply(this, arguments as any);
    }
    processLevelUpFromLogLine(line: any, source: any) {
        return runProcessLevelUpFromLogLineMethod.apply(this, arguments as any);
    }
    normalizeCampaignBonusSceneName(value: any) {
        return runNormalizeCampaignBonusSceneNameMethod.apply(this, arguments as any);
    }
    getCampaignBonusContextGuideIds() {
        return runGetCampaignBonusContextGuideIdsMethod.apply(this, arguments as any);
    }
    campaignBonusRuleMatches(rule: any, line: any) {
        return runCampaignBonusRuleMatchesMethod.apply(this, arguments as any);
    }
    setCampaignBonusDone(bonusId: any, detectedBy: any, line: any = null) {
        return runSetCampaignBonusDoneMethod.apply(this, arguments as any);
    }
    campaignBonusMatchesChecklistItem(bonus: any, item: any, normalizedLine: any) {
        return runCampaignBonusMatchesChecklistItemMethod.apply(this, arguments as any);
    }
    syncCampaignBonusWithChecklist(bonus: any, detectedBy: any, line: any) {
        return runSyncCampaignBonusWithChecklistMethod.apply(this, arguments as any);
    }
    campaignBonusTextIncludesAny(bonus: any, keywords: any) {
        return runCampaignBonusTextIncludesAnyMethod.apply(this, arguments as any);
    }
    campaignBonusTextIncludesAll(bonus: any, keywords: any) {
        return runCampaignBonusTextIncludesAllMethod.apply(this, arguments as any);
    }
    campaignBonusRewardMatchesParsedReward(bonus: any, reward: any) {
        return runCampaignBonusRewardMatchesParsedRewardMethod.apply(this, arguments as any);
    }
    getCampaignBonusRewardFallbackScore(bonus: any) {
        return runGetCampaignBonusRewardFallbackScoreMethod.apply(this, arguments as any);
    }
    getCampaignBonusRewardFallbackMinScore(parsedReward: any) {
        return runGetCampaignBonusRewardFallbackMinScoreMethod.apply(this, arguments as any);
    }
    findCampaignBonusFromParsedReward(line: any, parsedReward: any) {
        return runFindCampaignBonusFromParsedRewardMethod.apply(this, arguments as any);
    }
    getCampaignBonusLogLineDedupeKey(line: any, parsedReward: any) {
        return runGetCampaignBonusLogLineDedupeKeyMethod.apply(this, arguments as any);
    }
    rememberCampaignBonusLogLineKey(key: any) {
        return runRememberCampaignBonusLogLineKeyMethod.apply(this, arguments as any);
    }
    applyCampaignBonusMatchesFromLogLine(line: any, source: any) {
        return runApplyCampaignBonusMatchesFromLogLineMethod.apply(this, arguments as any);
    }
    clearMissedWarning() {
        return runClearMissedWarningMethod(this.runtime);
    }
    syncRuntimeZoneFields(rawZoneName: string | null, guide: GuideEntry | null) {
        return runSyncRuntimeZoneFieldsMethod(this.runtime, rawZoneName, guide);
    }
    updateZoneProgress(guide: any) {
        return runUpdateZoneProgressMethod.apply(this, arguments as any);
    }
    getZoneProgress(zoneId: string) {
        return runGetZoneProgressMethod(this.config, zoneId);
    }
    mergeLikelyDoneKeywords(guide: any, matchedKeywords: any) {
        return runMergeLikelyDoneKeywordsMethod.apply(this, arguments as any);
    }
    setLogStatus(status: any, message: any) {
        return runSetLogStatusMethod.apply(this, arguments as any);
    }
    checkpointRunActivity(wall = Date.now(), monotonic = performance.now()): void {
        runCheckpointRunActivity.call(this, wall, monotonic);
    }
    startTimerVisualHeartbeat() {
        return runStartTimerVisualHeartbeatMethod.apply(this, arguments as any);
    }
    stopTimerVisualHeartbeat() {
        return runStopTimerVisualHeartbeatMethod.apply(this, arguments as any);
    }
    emitRunTimerState() {
        return runEmitRunTimerStateMethod.apply(this, arguments as any);
    }
    getSnapshot() {
        return runGetSnapshotMethod.apply(this, arguments as any);
    }
    getOverlaySnapshot() {
        return runGetOverlaySnapshotMethod.apply(this, arguments as any);
    }
    getUiPreferencesSnapshot() {
        return runGetUiPreferencesSnapshotMethod.apply(this, arguments as any);
    }
    clearBroadcastTimer() {
        return runClearBroadcastTimerMethod.apply(this, arguments as any);
    }
    flushBroadcastState() {
        return runFlushBroadcastStateMethod.apply(this, arguments as any);
    }
    broadcastState() {
        // Regression tests and standalone Node tools must never connect to the real Discord client.
        if (process.versions.electron && !this.isQuitting) {
            this.discordPresence.setEnabled(this.config.discordPresence.enabled);
        }
        return runBroadcastStateMethod.apply(this, arguments as any);
    }
}
const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
    app.quit();
}
else {
    app.whenReady().then(() => startApplicationSafely(() => new PoeOverlayApp()));
}
