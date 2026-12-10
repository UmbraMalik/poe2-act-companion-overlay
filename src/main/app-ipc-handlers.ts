import { buildRunShareData, isSharePngDataUrl, MAX_SHARE_PNG_BYTES, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT } from '../shared/run-share';
import { isCampaignBonusInProfile } from '../shared/campaign-profile';
import { getCampaignBonusChoiceOptions, isCampaignBonusChoice } from '../shared/campaign-bonus-choice';
import { appendFile, writeFile } from 'node:fs/promises';
import {
  app,
  clipboard,
  ClipboardItem,
  nativeImage,
  BrowserWindow,
  dialog,
  ipcMain as electronIpcMain,
  screen,
  shell
} from 'electron';
import type { IpcMainInvokeEvent, OpenDialogOptions, SaveDialogOptions } from 'electron';

import {
  areOverlayBoundsEqual,
  recoverReachableWindowBounds,
  shouldIgnoreOverlayAutoHeight
} from './overlay-window-bounds';
import { isTimerDiagnosticsEnabled } from './timer-diagnostics-log';
import { COLLAPSED_OVERLAY_MINIMUM_HEIGHT } from '../shared/overlay-layout';
import type { CampaignBonusDefinition, OverlayMode, SettingsPatch, SettingsWindowBoundsPatch, TimerDiagnosticsPayload } from '../shared/types';
import {
  resolveSettingsWindowResizeBounds,
  SETTINGS_WINDOW_MINIMUM_SIZE,
  UTILITY_WINDOW_MINIMUM_SIZES
} from '../shared/settings-window-resize';
import {
  DEV_SAMPLE_ZONE_LINE,
  clampOpacity,
  isDev,
  isSafeExternalUrl
} from './app-environment';
import { readRedactedDebugLogTail } from './debug-bundle';
import { normalizeDebugBundleExportText } from '../shared/debug-bundle';

import { performanceMonitor } from './performance-monitor';
import { capturePerformance } from './performance-capture';
import { isAuthorizedIpc } from './ipc-security';

const MAX_DEV_LOG_LINE_LENGTH = 4000;
const MAX_TIMER_DIAGNOSTICS_SOURCE_LENGTH = 160;
const MAX_TIMER_DIAGNOSTICS_STRING_LENGTH = 1000;
const TIMER_DIAGNOSTICS_EVENTS = new Set<TimerDiagnosticsPayload['event']>([
    'timer-diagnostics-enabled',
    'timer-visual-diagnostics-ready',
    'timer-arm',
    'timer-start',
    'timer-pause',
    'timer-resume',
    'timer-reset',
    'timer-finish',
    'timer-act-change',
    'timer-zone-change',
    'timer-tick-delay',
    'timer-display-jump',
    'timer-visual-update-delay',
    'timer-visual-display-jump',
    'timer-visual-elapsed-backwards',
    'timer-unexpected-state',
    'timer-renderer-mount',
    'timer-renderer-unmount',
    'overlay-render-scheduler-ready',
    'overlay-render-commit-delay',
    'overlay-render-frequency',
    'overlay-direct-composition-compat-enabled'
]);
const TIMER_DIAGNOSTICS_STRING_FIELDS = [
    'overlayMode',
    'zoneName',
    'previousDisplayedText',
    'nextDisplayedText',
    'timerStatus',
    'previousStatus',
    'nextStatus',
    'note',
    'component',
    'renderSource',
    'renderReason',
    'visibilityState'
] as const;
const TIMER_DIAGNOSTICS_NUMBER_FIELDS = [
    'totalElapsedMs',
    'actElapsedMs',
    'expectedTickMs',
    'actualTickMs',
    'tickDelayMs',
    'lastRenderedElapsedMs',
    'currentElapsedMs',
    'displayDeltaMs',
    'wallClockDeltaMs',
    'previousDisplayedElapsedMs',
    'nextDisplayedElapsedMs',
    'renderDelayMs',
    'snapshotAgeMs',
    'snapshotReceivedCount',
    'snapshotCommitCount',
    'renderCommitCount',
    'rendererVisualTickCount',
    'lastSnapshotReceivedAtMs',
    'lastSnapshotCommittedAtMs',
    'lastRenderCommittedAtMs'
] as const;
const TIMER_DIAGNOSTICS_BOOLEAN_FIELDS = [
    'isRunning',
    'isPaused',
    'documentHidden'
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeTimerDiagnosticsString(value: unknown, maxLength: number): string | null {
    return typeof value === 'string'
        ? value.slice(0, maxLength)
        : null;
}

function normalizeTimerDiagnosticsPayload(value: unknown): TimerDiagnosticsPayload | null {
    if (!isRecord(value)) {
        return null;
    }

    const event = value.event;
    const source = normalizeTimerDiagnosticsString(value.source, MAX_TIMER_DIAGNOSTICS_SOURCE_LENGTH);
    if (typeof event !== 'string' || !TIMER_DIAGNOSTICS_EVENTS.has(event as TimerDiagnosticsPayload['event']) || source === null) {
        return null;
    }

    const payload: Record<string, unknown> & Pick<TimerDiagnosticsPayload, 'event' | 'source'> = {
        event: event as TimerDiagnosticsPayload['event'],
        source
    };

    for (const field of TIMER_DIAGNOSTICS_STRING_FIELDS) {
        const fieldValue = value[field];
        if (fieldValue === undefined) {
            continue;
        }
        if (fieldValue === null) {
            payload[field] = null;
            continue;
        }
        const normalizedValue = normalizeTimerDiagnosticsString(fieldValue, MAX_TIMER_DIAGNOSTICS_STRING_LENGTH);
        if (normalizedValue === null) {
            return null;
        }
        payload[field] = normalizedValue;
    }

    for (const field of TIMER_DIAGNOSTICS_NUMBER_FIELDS) {
        const fieldValue = value[field];
        if (fieldValue === undefined) {
            continue;
        }
        if (fieldValue === null) {
            payload[field] = null;
            continue;
        }
        if (typeof fieldValue !== 'number' || !Number.isFinite(fieldValue)) {
            return null;
        }
        payload[field] = fieldValue;
    }

    for (const field of TIMER_DIAGNOSTICS_BOOLEAN_FIELDS) {
        const fieldValue = value[field];
        if (fieldValue === undefined) {
            continue;
        }
        if (fieldValue === null || typeof fieldValue === 'boolean') {
            payload[field] = fieldValue;
            continue;
        }
        return null;
    }

    const act = value.act;
    if (act !== undefined) {
        if (act === null || act === 'interlude' || (typeof act === 'number' && Number.isFinite(act))) {
            payload.act = act;
        }
        else {
            return null;
        }
    }

    return payload as TimerDiagnosticsPayload;
}

function normalizeSettingsPatchInput(value: unknown): SettingsPatch {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? value as SettingsPatch
        : {};
}

function isOverlayMode(value: unknown): value is OverlayMode {
    return value === 'full' || value === 'timer_only';
}

function normalizeOverlayModeSettingsPatch(patch: SettingsPatch): SettingsPatch {
    const overlayMode = patch.mainOverlaySettings?.overlayMode;
    if (!patch.mainOverlaySettings || overlayMode === undefined || isOverlayMode(overlayMode)) {
        return patch;
    }

    const { overlayMode: _invalidOverlayMode, ...mainOverlaySettings } = patch.mainOverlaySettings;
    return {
        ...patch,
        mainOverlaySettings
    };
}

function finiteRoundedNumber(value: unknown, fallback: number): number {
  const numberValue = Number(value);

  return Number.isFinite(numberValue)
    ? Math.round(numberValue)
    : fallback;
}

function normalizeDevLogLine(value: unknown): string | null {
    if (typeof value !== 'string') {
        return null;
    }

    return value.slice(0, MAX_DEV_LOG_LINE_LENGTH).trim() || DEV_SAMPLE_ZONE_LINE;
}

export function runRegisterIpc(this: any) {
        const ipcMain = {
            handle: (channel: string, handler: (event: IpcMainInvokeEvent, ...args: any[]) => unknown) => {
                electronIpcMain.handle(channel, (event, ...args) => {
                    if (!isAuthorizedIpc(channel, event, this)) throw new Error('IPC request denied');
                    if (channel !== 'app:measure-performance') performanceMonitor.noteInvoke();
                    return handler(event, ...args);
                });
            }
        };
        ipcMain.handle('app:get-snapshot', async () => this.getSnapshot());
        ipcMain.handle('app:get-overlay-snapshot', async () => this.getOverlaySnapshot());
        ipcMain.handle('app:get-ui-preferences-snapshot', async () => this.getUiPreferencesSnapshot());
        ipcMain.handle('app:get-version', async () => app.getVersion());
        ipcMain.handle('app:measure-performance', async () => capturePerformance(this));
        ipcMain.handle('app:get-run-share-data', async (_event, runId: unknown) => {
            if (runId !== null && (typeof runId !== 'string' || runId.length > 160)) return null;
            return buildRunShareData(this.config, this.campaignBonuses, runId);
        });
        ipcMain.handle('app:export-run-share-card', async (event, png: unknown, action: unknown) => {
            if (event.sender === this.settingsWindow?.webContents && !isDev) return false;
            if ((action !== 'copy' && action !== 'save') || !isSharePngDataUrl(png)) return false;
            const bytes = Buffer.from(png.slice('data:image/png;base64,'.length), 'base64');
            if (bytes.length < 24 || bytes.length > MAX_SHARE_PNG_BYTES || bytes.toString('ascii', 12, 16) !== 'IHDR' ||
                bytes.readUInt32BE(16) !== SHARE_CARD_WIDTH || bytes.readUInt32BE(20) !== SHARE_CARD_HEIGHT) return false;
            const image = nativeImage.createFromBuffer(bytes);
            const size = image.getSize();
            if (image.isEmpty() || size.width !== SHARE_CARD_WIDTH || size.height !== SHARE_CARD_HEIGHT) return false;
            if (action === 'copy') {
                await clipboard.write([new ClipboardItem({
                    'image/png': new Blob([new Uint8Array(image.toPNG())], { type: 'image/png' }),
                })]);
                return true;
            }
            const owner = BrowserWindow.fromWebContents(event.sender);
            const options: SaveDialogOptions = { defaultPath: 'poe2act-run-result.png', filters: [{ name: 'PNG', extensions: ['png'] }] };
            const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options);
            if (result.canceled || !result.filePath) return false;
            await writeFile(result.filePath, image.toPNG());
            return true;
        });
        ipcMain.handle('app:get-debug-bundle-log-tail', async () =>
            readRedactedDebugLogTail(this.config.logFilePath ?? this.runtime.watchedLogPath)
        );
        ipcMain.handle('app:export-debug-bundle', async (_event: any, rawText: any) => {
            const text = normalizeDebugBundleExportText(rawText);
            if (!text) {
                return false;
            }

            const owner = [
                this.reportWindow,
                this.settingsWindow,
                this.companionWindow,
                this.overlayWindow
            ].find((win: any) => Boolean(win && !win.isDestroyed()));
            const dialogOptions: SaveDialogOptions = {
                title: 'Export debug bundle',
                defaultPath: `poe2act-debug-bundle-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`,
                filters: [
                    { name: 'Text', extensions: ['txt'] },
                    { name: this.t('main.allFilesFilter'), extensions: ['*'] }
                ]
            };
            const result = owner
                ? await dialog.showSaveDialog(owner, dialogOptions)
                : await dialog.showSaveDialog(dialogOptions);
            if (result.canceled || !result.filePath) {
                return false;
            }

            await writeFile(result.filePath, `${text}\n`, 'utf8');
            return true;
        });
        ipcMain.handle('app:get-cached-update-check-result', async () => this.cachedUpdateCheckResult);
        ipcMain.handle('app:get-startup-update-info', async () => this.startupUpdateInfo);
        ipcMain.handle('app:check-for-updates', async () => this.checkForUpdates(true));
        ipcMain.handle('app:auto-update-get-state', async () => this.autoUpdateService.getState());
        ipcMain.handle('app:auto-update-check', async () => this.autoUpdateService.checkForUpdates());
        ipcMain.handle('app:auto-update-download', async () => this.autoUpdateService.downloadUpdate());
        ipcMain.handle('app:auto-update-install', async () => this.installAutoUpdate());
        ipcMain.handle('timer:get-state', async () => this.config.runTimer);
        ipcMain.handle('app:get-overlay-bounds', async () => {
            const targetWindow = this.overlayWindow;
            if (!targetWindow || targetWindow.isDestroyed()) {
                return null;
            }
            return targetWindow.getBounds();
        });
        ipcMain.handle('close-confirm:new-run-details', async () => this.newRunConfirmationDetails);
        ipcMain.handle('close-confirm:new-run-resolve', async (_event: any, accept: unknown) => {
            if (typeof accept !== 'boolean' || !this.resolveNewRunConfirmResult || !this.pendingNewRun) return false;
            this.resolveNewRunConfirmResult(accept ? 0 : 1);
            return true;
        });
        ipcMain.handle('close-confirm:stay', async () => {
            this.settleCloseConfirm('stay');
            return true;
        });
        ipcMain.handle('close-confirm:close-and-save', async () => {
            this.settleCloseConfirm('close_and_save');
            return true;
        });
        ipcMain.handle('app:choose-log-file', async () => {
            const owner = this.settingsWindow ?? this.overlayWindow;
            const dialogOptions: OpenDialogOptions = {
                title: this.t('main.chooseLogFileTitle'),
                properties: ['openFile'],
                filters: [
                    { name: this.t('main.logFileFilter'), extensions: ['txt'] },
                    { name: this.t('main.allFilesFilter'), extensions: ['*'] }
                ]
            };
            const result = owner
                ? await dialog.showOpenDialog(owner, dialogOptions)
                : await dialog.showOpenDialog(dialogOptions);
            if (result.canceled || result.filePaths.length === 0) {
                return null;
            }
            const selectedPath = result.filePaths[0] ?? null;
            if (selectedPath) {
                this.config = this.configStore.update({
                    logFilePath: selectedPath,
                    logFileSelectionMode: 'manual'
                });
                await this.startLogWatcher(selectedPath);
                this.broadcastState();
            }
            return selectedPath;
        });
        ipcMain.handle('app:auto-detect-log-file', async () => {
            const previousPath = this.config.logFilePath;
            const previousMode = this.config.logFileSelectionMode;
            const selectedPath = await this.findAutoLogFile();
            if (!selectedPath) return null;
            // Do not overwrite a manual selection made while discovery was running.
            if (this.config.logFilePath !== previousPath || this.config.logFileSelectionMode !== previousMode) return null;
            this.config = this.configStore.update({
                logFilePath: selectedPath,
                logFileSelectionMode: 'auto'
            });
            if (this.runtime.watchedLogPath !== selectedPath) {
                await this.startLogWatcher(selectedPath, this.config.ignoreExistingLogOnNextStart);
            }
            this.broadcastState();
            return selectedPath;
        });
        ipcMain.handle('app:update-settings', async (_event: any, patch: any) => {
            patch = normalizeSettingsPatchInput(patch);
            const allowedKeys = _event.sender === this.overlayWindow?.webContents
                ? ['appLanguage', 'theme', 'themePreferencePrompted', 'setupWizardCompleted', 'overlayDensity', 'overlayMovementLocked']
                : _event.sender === this.companionWindow?.webContents
                    ? ['theme', 'themePreferencePrompted']
                    : null;
            if (allowedKeys) patch = Object.fromEntries(Object.entries(patch).filter(([key]) => allowedKeys.includes(key)));
            patch = normalizeOverlayModeSettingsPatch(patch);
            const previousOverlayMode = this.overlayMode;
            const previousOverlayDensity = this.config.overlayDensity;
            const previousOverlayScale = this.config.overlayScale;
            const previousRealtimePriorityEnabled = this.config.realtimePriorityEnabled;
            const nextOverlayMode = patch.mainOverlaySettings?.overlayMode ?? previousOverlayMode;
            const nextOverlayDensity = patch.overlayDensity ?? previousOverlayDensity;
            const nextOverlayScale = patch.overlayScale ?? previousOverlayScale;
            const overlayLayoutChanged = nextOverlayMode !== previousOverlayMode || nextOverlayDensity !== previousOverlayDensity;
            const overlayConstraintsChanged = overlayLayoutChanged || nextOverlayScale !== previousOverlayScale;
            const previousOverlayBounds = overlayConstraintsChanged && this.overlayWindow && !this.overlayWindow.isDestroyed()
                ? this.overlayWindow.getBounds()
                : null;
            if (overlayLayoutChanged && previousOverlayBounds) {
                if (this.overlayBoundsTimer) {
                    clearTimeout(this.overlayBoundsTimer);
                    this.overlayBoundsTimer = null;
                }
                this.persistOverlayBoundsForState(previousOverlayMode, previousOverlayDensity, previousOverlayBounds);
            }
            this.config = this.configStore.updateSettings({
                ...patch,
                ...(patch.overlayOpacity !== undefined
                    ? { overlayOpacity: clampOpacity(patch.overlayOpacity) }
                    : {})
            });
            if (patch.overlayOpacity !== undefined) {
                this.overlayWindow?.setOpacity(this.config.overlayOpacity);
            }
            if (patch.companionAlwaysOnTop !== undefined) {
                this.companionWindow?.setAlwaysOnTop(this.config.companionAlwaysOnTop);
            }
            if (patch.runTimerSettings !== undefined) {
                this.reconcileRunTimerState();
            }
            if (patch.realtimePriorityEnabled !== undefined &&
                this.config.realtimePriorityEnabled !== previousRealtimePriorityEnabled) {
                this.scheduleRealtimePriorityApply(this.config.realtimePriorityEnabled);
            }
            if (patch.hotkeys !== undefined) {
                this.registerGlobalHotkeys();
            }
            if (patch.mainOverlaySettings?.overlayMode) {
                this.overlayMode = patch.mainOverlaySettings.overlayMode;
                this.runtime.overlayMode = this.overlayMode;
            }
            if (overlayConstraintsChanged && this.overlayWindow && !this.overlayWindow.isDestroyed()) {
                const minimumSize = this.getOverlayMinimumSize(this.overlayMode, this.config.overlayDensity, this.config.overlayScale);
                const currentPositionBounds = previousOverlayBounds ?? this.overlayWindow.getBounds();
                const targetModeBounds = this.getOverlayBoundsForMode(this.overlayMode, this.config.overlayDensity);
                const nextBounds = this.normalizeOverlayBoundsForMode({
                    ...targetModeBounds,
                    x: currentPositionBounds.x,
                    y: currentPositionBounds.y
                }, this.overlayMode, this.config.overlayDensity);
                this.applyOverlayWindowBounds('modeSwitch', nextBounds, { minimumSize });
            }
            this.refreshTrayMenu();
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:simulate-zone', async (_event: any, zoneSelector: any) => {
            if (!isDev) throw new Error('Zone simulation is available only in development mode.');
            const explicitGuide = this.guideService.findById(zoneSelector);
            const guide = explicitGuide ??
                this.guideService.findByZoneName(zoneSelector);
            if (guide) {
                this.setCurrentZone(guide.zone_ru, 'simulation', guide, guide.act, {
                    preserveExplicitGuide: Boolean(explicitGuide)
                });
            }
            return this.getSnapshot();
        });
        ipcMain.handle('app:reload-guide', async () => {
            this.loadGuide();
            this.rebindCurrentZoneAfterGuideReload();
            await this.logWatcher.seekToEnd();
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:reset-progress', async () => {
            this.resetNewRunDetection();
            this.resetLocalProgress();
            return this.getSnapshot();
        });
        ipcMain.handle('app:reset-level-reminders', async () => {
            this.config = this.configStore.update({
                levelRemindersState: {
                    shown: [],
                    dismissed: [],
                    activeLevelReminderId: null
                }
            });
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:set-campaign-bonus-done', async (_event: any, bonusId: any, done: any) => {
            if (typeof bonusId !== 'string' || typeof done !== 'boolean' ||
                !this.campaignBonuses.some((bonus: CampaignBonusDefinition) => bonus.id === bonusId && isCampaignBonusInProfile(bonus, this.config.campaignProfile))) {
                throw new Error('Invalid permanent bonus mark');
            }
            this.setCampaignBonusDone(bonusId, done ? 'manual' : null, null);
            return this.getSnapshot();
        });
        ipcMain.handle('app:set-campaign-bonus-choice', async (_event: any, bonusId: any, choice: any) => {
            if (typeof bonusId !== 'string' || !getCampaignBonusChoiceOptions(bonusId).length ||
                (choice !== '' && !isCampaignBonusChoice(bonusId, choice)) ||
                !this.campaignBonuses.some((bonus: CampaignBonusDefinition) => bonus.id === bonusId && isCampaignBonusInProfile(bonus, this.config.campaignProfile))) {
                throw new Error('Invalid permanent bonus choice');
            }
            const existing = this.config.campaignBonusProgress[bonusId];
            if (!existing) {
                throw new Error('Mark the permanent bonus as completed before selecting a boon');
            }
            const next = { ...existing };
            if (choice === '') delete next.selectedChoice;
            else next.selectedChoice = choice;
            this.config = this.configStore.update({
                campaignBonusProgress: {
                    ...this.config.campaignBonusProgress,
                    [bonusId]: next
                }
            });
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:reset-campaign-bonuses', async () => {
            this.config = this.configStore.update({
                campaignBonusProgress: {}
            });
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:dismiss-active-level-reminder', async () => {
            const state = this.config.levelRemindersState ?? {
                shown: [],
                dismissed: [],
                activeLevelReminderId: null
            };
            const activeId = state.activeLevelReminderId;
            this.config = this.configStore.update({
                levelRemindersState: {
                    shown: state.shown ?? [],
                    dismissed: activeId
                        ? Array.from(new Set([...(state.dismissed ?? []), activeId]))
                        : state.dismissed ?? [],
                    activeLevelReminderId: null
                }
            });
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:append-dev-log-line', async (_event: any, rawLine: any) => {
            if (!isDev && !this.config.devPanelEnabled) {
                return this.getSnapshot();
            }
            const line = normalizeDevLogLine(rawLine);
            if (line === null) {
                return this.getSnapshot();
            }
            const targetPath = this.config.logFilePath ?? this.runtime.watchedLogPath;
            if (!targetPath) {
                return this.getSnapshot();
            }
            const payload = line.endsWith('\n') ? line : `${line}\r\n`;
            await appendFile(targetPath, payload, 'utf8');
            await this.refreshLogFileInfo(targetPath);
            await this.logWatcher.checkNow();
            this.broadcastState();
            return this.getSnapshot();
        });
        ipcMain.handle('app:arm-run-timer', async () => {
            this.armRunTimer();
            return this.getSnapshot();
        });
        ipcMain.handle('app:start-run-timer', async () => {
            this.startRunTimerNow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:pause-run-timer', async () => {
            this.pauseRunTimer();
            return this.getSnapshot();
        });
        ipcMain.handle('app:resume-run-timer', async () => {
            this.resumeRunTimer();
            return this.getSnapshot();
        });
        ipcMain.handle('app:reset-run-timer', async (_event, request: unknown) => {
            this.resetNewRunDetection();
            const timer = this.config.runTimer;
            if (!isRecord(request) || (request.mode !== 'save' && request.mode !== 'discard') ||
                request.startedAt !== timer.startedAt || request.runId !== timer.runId || request.status !== timer.status) {
                throw new Error('The active run changed. Reopen the reset confirmation.');
            }
            this.resetRunTimer(request.mode === 'save');
            return this.getSnapshot();
        });
        ipcMain.handle('app:save-current-run', async (_event: any, label: any) => {
            this.saveCurrentRunToHistory(typeof label === 'string' ? label : null);
            return this.getSnapshot();
        });
        ipcMain.handle('app:restore-saved-run', async (_event: any, runId: any) => {
            if (typeof runId !== 'string' || !this.config.runHistory.some((entry: { id: string }) => entry.id === runId)) throw new Error('Saved run not found');
            this.restoreSavedRun(runId);
            return this.getSnapshot();
        });
        ipcMain.handle('app:delete-saved-run', async (_event: any, runId: any) => {
            if (typeof runId !== 'string' || !this.config.runHistory.some((entry: { id: string }) => entry.id === runId)) throw new Error('Saved run not found');
            this.deleteSavedRun(runId);
            return this.getSnapshot();
        });
        ipcMain.handle('app:finish-run-timer', async () => {
            this.finishRunTimer();
            return this.getSnapshot();
        });
        ipcMain.handle('app:timer-diagnostics', async (_event: any, payload: any) => {
            if (!isTimerDiagnosticsEnabled()) {
                return false;
            }
            const normalizedPayload = normalizeTimerDiagnosticsPayload(payload);
            if (!normalizedPayload) {
                return false;
            }
            return await this.timerDiagnosticsLog.write(this.buildTimerDiagnosticsRecord(normalizedPayload));
        });
        ipcMain.handle('app:resize-overlay', async (_event: any, width: any, height: any) => {
            const targetWindow = this.overlayWindow;
            if (!targetWindow || targetWindow.isDestroyed()) {
                return false;
            }
            const currentBounds = targetWindow.getBounds();
            const nextBounds = this.normalizeOverlayBoundsForMode({
                x: currentBounds.x,
                y: currentBounds.y,
                width: Math.round(Number(width) || currentBounds.width),
                height: Math.round(Number(height) || currentBounds.height)
            }, this.overlayMode, this.config.overlayDensity);
            if (areOverlayBoundsEqual(currentBounds, nextBounds)) {
                return false;
            }
            this.applyOverlayWindowBounds('manualResize', nextBounds);
            const changed = this.persistOverlayBoundsForCurrentState(targetWindow.getBounds());
            if (changed) {
                this.broadcastState();
            }
            return true;
        });
        // Only the settings renderer may move its own window. Never resize or move the HUD here.
        ipcMain.handle('app:move-settings-window', async (event: IpcMainInvokeEvent, x: unknown, y: unknown) => {
            const target = this.settingsWindow;
            if (!target || target.isDestroyed() || target.webContents !== event.sender ||
                typeof x !== 'number' || typeof y !== 'number' ||
                !Number.isFinite(x) || !Number.isFinite(y) ||
                Math.abs(x) > 0x7fffffff || Math.abs(y) > 0x7fffffff) return false;
            const current = target.getBounds();
            const next = recoverReachableWindowBounds(
                { ...current, x: Math.round(x), y: Math.round(y) },
                screen.getAllDisplays().map(display => display.workArea), 160, 32
            );
            if (next.x === current.x && next.y === current.y) return false;
            target.setPosition(next.x, next.y, false);
            return true;
        });
        ipcMain.handle('app:resize-settings-window', async (event: any, requestedBounds: SettingsWindowBoundsPatch) => {
            const utilityWindows = [
                this.settingsWindow,
                this.infoWindow,
                this.communityWindow,
                this.supportWindow,
                this.reportWindow
            ].filter((window: any) => Boolean(window && !window.isDestroyed()));
            const targetWindow = event?.sender
                ? utilityWindows.find((window: any) => window.webContents === event.sender) ?? null
                : this.settingsWindow;
            if (!targetWindow || targetWindow.isDestroyed()) {
                return false;
            }
            const currentBounds = targetWindow.getBounds();
            const minimumSize = targetWindow === this.settingsWindow
                ? UTILITY_WINDOW_MINIMUM_SIZES.settings
                : targetWindow === this.infoWindow
                    ? UTILITY_WINDOW_MINIMUM_SIZES.info
                    : targetWindow === this.communityWindow
                        ? UTILITY_WINDOW_MINIMUM_SIZES.community
                        : targetWindow === this.supportWindow
                            ? UTILITY_WINDOW_MINIMUM_SIZES.support
                            : targetWindow === this.reportWindow
                                ? UTILITY_WINDOW_MINIMUM_SIZES.report
                                : SETTINGS_WINDOW_MINIMUM_SIZE;
            const display = screen.getDisplayMatching(currentBounds);
            const nextBounds = resolveSettingsWindowResizeBounds({
                currentBounds,
                requestedBounds,
                workArea: display.workArea,
                minimumSize
            });
            if (
                nextBounds.x === currentBounds.x &&
                nextBounds.y === currentBounds.y &&
                nextBounds.width === currentBounds.width &&
                nextBounds.height === currentBounds.height
            ) {
                return false;
            }

            // Transparent frameless windows can occasionally retain a stale native minimum
            // after growing. Reassert the real minimum before a shrink so Windows accepts it.
            targetWindow.setResizable(true);
            targetWindow.setMinimumSize(minimumSize.width, minimumSize.height);
            targetWindow.setBounds(nextBounds, false);

            let appliedBounds = targetWindow.getBounds();
            const sizeMismatch = appliedBounds.width !== nextBounds.width || appliedBounds.height !== nextBounds.height;
            const positionMismatch = appliedBounds.x !== nextBounds.x || appliedBounds.y !== nextBounds.y;

            if (sizeMismatch) {
                targetWindow.setSize(nextBounds.width, nextBounds.height, false);
            }
            if (positionMismatch) {
                targetWindow.setPosition(nextBounds.x, nextBounds.y, false);
            }

            appliedBounds = targetWindow.getBounds();
            return (
                appliedBounds.x !== currentBounds.x ||
                appliedBounds.y !== currentBounds.y ||
                appliedBounds.width !== currentBounds.width ||
                appliedBounds.height !== currentBounds.height
            );
        });
        ipcMain.handle('app:set-overlay-auto-resize-suspended', async (_event: any, suspended: any) => {
            this.overlayAutoResizeSuspendedUntil = suspended
                ? Date.now() + 2500
                : Math.max(this.overlayAutoResizeSuspendedUntil, Date.now() + 500);
            return true;
        });
        ipcMain.handle('app:set-overlay-drag-active', async (_event: any, active: any) => {
            const dragActive = Boolean(active);
            this.overlayDragInProgress = dragActive;
            if (dragActive && this.overlayWindow && !this.overlayWindow.isDestroyed()) {
                this.overlayDragBounds = this.overlayWindow.getBounds();
                this.lastOverlayKnownBounds = this.overlayDragBounds;
                this.overlayAutoResizeSuspendedUntil = Math.max(this.overlayAutoResizeSuspendedUntil, Date.now() + 1500);
                this.logOverlayBoundsEvent('info', {
                    phase: 'drag-state',
                    source: 'dragMove',
                    active: true,
                    bounds: this.overlayDragBounds
                });
                return true;
            }
            const finalBounds = this.overlayWindow && !this.overlayWindow.isDestroyed()
                ? this.overlayWindow.getBounds()
                : this.overlayDragBounds;
            this.overlayDragBounds = null;
            this.overlayAutoResizeSuspendedUntil = Math.max(this.overlayAutoResizeSuspendedUntil, Date.now() + 500);
            this.logOverlayBoundsEvent('info', {
                phase: 'drag-state',
                source: 'dragMove',
                active: false,
                bounds: finalBounds ?? null
            });
            if (finalBounds) {
                this.lastOverlayKnownBounds = finalBounds;
            }
            return true;
        });
        ipcMain.handle('app:resize-overlay-height', async (_event: any, height: any, options: any = {}) => {
            const targetWindow = this.overlayWindow;
            if (!targetWindow || targetWindow.isDestroyed()) {
                return false;
            }
            const forceAutoHeight = Boolean(options?.force);
            const allowBelowMinimum = Boolean(options?.allowBelowMinimum);
            const currentBounds = targetWindow.getBounds();
            const requestedHeight = Math.round(Number(height) || currentBounds.height);
            const ignoreBecauseDragIsActive = this.overlayDragInProgress;
            const ignoreBecauseSuspended = !forceAutoHeight && shouldIgnoreOverlayAutoHeight({
                dragInProgress: false,
                suspendedUntil: this.overlayAutoResizeSuspendedUntil
            });
            if (ignoreBecauseDragIsActive || ignoreBecauseSuspended) {
                this.logOverlayBoundsEvent('info', {
                    phase: 'auto-height-ignored',
                    source: 'autoHeight',
                    reason: ignoreBecauseDragIsActive ? 'dragActive' : 'suspended',
                    requestedHeight,
                    bounds: targetWindow.getBounds()
                });
                return false;
            }
            let nextBounds = this.normalizeOverlayBoundsForMode({
                ...currentBounds,
                height: requestedHeight
            }, this.overlayMode, this.config.overlayDensity);
            const minimumSize = this.getOverlayMinimumSize(this.overlayMode, this.config.overlayDensity, this.config.overlayScale);
            const isCollapsedHeight = allowBelowMinimum && this.overlayMode !== 'timer_only' && requestedHeight < minimumSize.height;
            const nativeMinimumSize = {
                width: minimumSize.width,
                height: isCollapsedHeight ? COLLAPSED_OVERLAY_MINIMUM_HEIGHT : minimumSize.height
            };
            if (isCollapsedHeight) {
                const display = screen.getDisplayMatching(currentBounds);
                const virtualArea = this.getOverlayVirtualWorkArea();
                const collapsedHeight = Math.min(
                    Math.max(COLLAPSED_OVERLAY_MINIMUM_HEIGHT, requestedHeight),
                    Math.max(COLLAPSED_OVERLAY_MINIMUM_HEIGHT, display.workArea.height - 16)
                );
                const minVisibleHeight = this.getOverlayMinimumVisibleHeight(collapsedHeight);
                const minY = virtualArea.y;
                const maxY = virtualArea.y + virtualArea.height - minVisibleHeight;
                nextBounds = {
                    ...nextBounds,
                    y: Math.min(Math.max(currentBounds.y, minY), Math.max(minY, maxY)),
                    height: collapsedHeight
                };
            }
            // The IPC's requested rectangle alone is not enough: a stale native
            // minHeight can clamp setBounds to the expanded window's height.
            // Lower it before collapse and restore the normal limit on expansion.
            const [nativeMinWidth, nativeMinHeight] = targetWindow.getMinimumSize();
            const minimumChanged = nativeMinWidth !== nativeMinimumSize.width || nativeMinHeight !== nativeMinimumSize.height;
            if (areOverlayBoundsEqual(currentBounds, nextBounds) && !minimumChanged) {
                return false;
            }
            this.applyOverlayWindowBounds('autoHeight', nextBounds, minimumChanged ? { minimumSize: nativeMinimumSize } : {});
            const appliedBounds = targetWindow.getBounds();
            if (areOverlayBoundsEqual(currentBounds, appliedBounds)) {
                return false;
            }
            const changed = this.persistOverlayBoundsForCurrentState(appliedBounds);
            if (changed) {
                this.broadcastState();
            }
            return true;
        });
        ipcMain.handle('app:set-overlay-position', async (_event: any, x: any, y: any) => {
            this.overlayAutoResizeSuspendedUntil = Math.max(this.overlayAutoResizeSuspendedUntil, Date.now() + 800);
            const targetWindow = this.overlayWindow;
            if (!targetWindow || targetWindow.isDestroyed()) {
                return false;
            }
            const currentBounds = targetWindow.getBounds();
            const nextX = finiteRoundedNumber(x, currentBounds.x);
            const nextY = finiteRoundedNumber(y, currentBounds.y);
            if (nextX === currentBounds.x && nextY === currentBounds.y) {
                return true;
            }
            this.applyOverlayWindowBounds('dragMove', {
                ...currentBounds,
                x: nextX,
                y: nextY
            });
            return true;
        });
        ipcMain.handle('app:set-overlay-mode', async (_event: any, mode: any) => {
            if (!isOverlayMode(mode)) {
                return this.getSnapshot();
            }
            this.setOverlayMode(mode);
            return this.getSnapshot();
        });
        ipcMain.handle('app:toggle-overlay-mode', async () => {
            this.toggleOverlayMode();
            return this.getSnapshot();
        });
        ipcMain.handle('app:close-overlay', async () => this.requestCloseOverlayWindow());
        ipcMain.handle('app:open-companion-panel', async () => {
            this.openCompanionWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:request-run-reset-confirmation', async () => {
            this.openCompanionWindow();
            const sendResetRequest = () => {
                if (!this.companionWindow || this.companionWindow.isDestroyed()) {
                    return;
                }
                this.companionWindow.show();
                this.companionWindow.focus();
                this.companionWindow.webContents.send('app:request-run-reset-confirmation');
                performanceMonitor.noteSend();
            };
            if (this.companionWindow?.webContents.isLoading()) {
                this.companionWindow.webContents.once('did-finish-load', () => {
                    setTimeout(sendResetRequest, 50);
                });
            }
            else {
                setTimeout(sendResetRequest, 50);
            }
            return this.getSnapshot();
        });
        ipcMain.handle('app:toggle-companion-panel', async () => {
            this.toggleCompanionWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:open-settings', async () => {
            this.openSettingsWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:toggle-settings', async () => {
            this.toggleSettingsWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:open-info', async () => {
            this.openInfoWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:open-community', async () => {
            this.openCommunityWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:open-support', async () => {
            this.openSupportWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:open-report-issue', async () => {
            this.openReportIssueWindow();
            return this.getSnapshot();
        });
        ipcMain.handle('app:open-update-download', async (_event: any, url: any) => {
            if (!isSafeExternalUrl(url)) {
                return false;
            }
            await shell.openExternal(url);
            return true;
        });
        ipcMain.handle('app:open-release-page', async (_event: any, url: any) => {
            if (!isSafeExternalUrl(url)) {
                return false;
            }
            await shell.openExternal(url);
            return true;
        });
        ipcMain.handle('app:open-external', async (_event: any, url: any) => {
            if (!isSafeExternalUrl(url)) {
                return false;
            }
            await shell.openExternal(url);
            return true;
        });
    }
