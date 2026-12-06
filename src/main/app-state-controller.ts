import { performanceMonitor } from './performance-monitor';
import { isCampaignBonusInProfile } from '../shared/campaign-profile';
import { buildChecklistDefinition, buildChecklistViewItems } from '../shared/checklist';
import type { ChecklistItemProgress, RuntimeState, GuideEntry, AppConfig, GuideZoneProgress } from '../shared/types';
import { BROADCAST_THROTTLE_MS } from './app-environment';


export function runClearMissedWarning(runtime: RuntimeState) {
        runtime.missedWarningZoneRu = null;
        runtime.missedWarningItems = [];
    }

export function runSyncRuntimeZoneFields(runtime: RuntimeState, rawZoneName: string | null, guide: GuideEntry | null) {
        runtime.lastRawZoneName = rawZoneName;
        runtime.lastMatchedZoneEn = guide?.zone_en ?? null;
        runtime.lastMatchedZoneRu = guide?.zone_ru ?? null;
        runtime.lastMatchedGuideId = guide?.id ?? null;
    }

export function runUpdateZoneProgress(this: any, guide: any) {
        if (!guide) {
            return;
        }
        const currentProgress = this.getZoneProgress(guide.id);
        this.config = this.configStore.update({
            zoneProgress: {
                ...this.config.zoneProgress,
                [guide.id]: {
                    ...currentProgress,
                    lastVisitedAt: new Date().toISOString()
                }
            }
        });
    }

export function runGetZoneProgress(config: Pick<AppConfig, 'zoneProgress'>, zoneId: string): GuideZoneProgress {
        return (config.zoneProgress[zoneId] ?? {
            itemStates: {},
            likelyDoneKeywords: [],
            lastVisitedAt: null
        });
    }

export function runMergeLikelyDoneKeywords(this: any, guide: any, matchedKeywords: any) {
        const currentProgress = this.getZoneProgress(guide.id);
        const mergedKeywords = [
            ...new Set([
                ...currentProgress.likelyDoneKeywords,
                ...matchedKeywords
            ])
        ];
        const hasChanges = mergedKeywords.length !== currentProgress.likelyDoneKeywords.length ||
            mergedKeywords.some((keyword: any, index: any) => keyword !== currentProgress.likelyDoneKeywords[index]);
        if (!hasChanges) {
            return false;
        }
        this.config = this.configStore.update({
            zoneProgress: {
                ...this.config.zoneProgress,
                [guide.id]: {
                    ...currentProgress,
                    likelyDoneKeywords: mergedKeywords,
                    lastVisitedAt: currentProgress.lastVisitedAt ?? new Date().toISOString()
                }
            }
        });
        this.broadcastState();
        return true;
    }

export function runMarkCurrentChecklistItemDone(this: any) {
        const guide = this.currentZone.guide;
        if (!guide) {
            return false;
        }
        const currentProgress = this.getZoneProgress(guide.id);
        const item = buildChecklistDefinition(guide).find((entry) => (
            entry.autoCompleteMode === 'manual' &&
            currentProgress.itemStates[entry.id]?.state !== 'done'
        ));
        if (!item) {
            return false;
        }
        this.config = this.configStore.update({
            zoneProgress: {
                ...this.config.zoneProgress,
                [guide.id]: {
                    ...currentProgress,
                    itemStates: {
                        ...currentProgress.itemStates,
                        [item.id]: {
                            state: 'done',
                            timestamp: new Date().toISOString(),
                            detectedBy: 'manual',
                            originalText: item.text
                        }
                    },
                    lastVisitedAt: currentProgress.lastVisitedAt ?? new Date().toISOString()
                }
            }
        });
        this.broadcastState();
        return true;
    }

export function runUndoLastChecklistMark(this: any) {
        const guide = this.currentZone.guide;
        if (!guide) {
            return false;
        }
        const currentProgress = this.getZoneProgress(guide.id);
        const manualItemIds = new Set(
            buildChecklistDefinition(guide)
                .filter((item) => item.autoCompleteMode === 'manual')
                .map((item) => item.id)
        );
        const latestManualEntry = Object.entries(
            currentProgress.itemStates as Record<string, ChecklistItemProgress>
        )
            .filter(([itemId, progress]) => (
                manualItemIds.has(itemId) &&
                progress.state === 'done' &&
                progress.detectedBy === 'manual'
            ))
            .sort((left, right) => (
                right[1].timestamp.localeCompare(left[1].timestamp)
            ))[0];
        if (!latestManualEntry) {
            return false;
        }
        const nextItemStates = { ...currentProgress.itemStates };
        delete nextItemStates[latestManualEntry[0]];
        this.config = this.configStore.update({
            zoneProgress: {
                ...this.config.zoneProgress,
                [guide.id]: {
                    ...currentProgress,
                    itemStates: nextItemStates
                }
            }
        });
        this.broadcastState();
        return true;
    }

export function runSetLogStatus(this: any, status: any, message: any) {
        this.runtime.logWatcherStatus = status;
        this.runtime.logWatcherMessage = message;
        this.scheduleLogFileInfoRefresh();
        this.broadcastState();
    }

// Archived progress is used only by main-process restoreSavedRun. Neither
// renderer needs checklist snapshots of every historical character.
function getRendererRunHistory(config: AppConfig): AppConfig['runHistory'] {
    return config.runHistory.map(({ progress: _archivedProgress, ...entry }) => entry);
}

export function runGetSnapshot(this: any) {
        const currentGuideEntry = this.currentZone.guide;
        const currentZoneProgress = currentGuideEntry
            ? this.getZoneProgress(currentGuideEntry.id)
            : null;
        return {
            config: { ...this.config, runHistory: getRendererRunHistory(this.config) },
            currentZone: this.currentZone,
            currentGuideEntry,
            currentZoneProgress,
            currentChecklist: buildChecklistViewItems(currentGuideEntry, currentZoneProgress ?? undefined),
            guideEntries: this.guideService.getAll(),
            vendorCheckpoints: this.guideService.getVendorCheckpoints(),
            powerSpikes: this.guideService.getPowerSpikes(),
            campaignBonuses: this.campaignBonuses.filter((bonus: any) => isCampaignBonusInProfile(bonus, this.config.campaignProfile)),
            activeLevelReminder: this.getActiveLevelReminder(),
            runtime: {
                ...this.runtime,
                timerNowMs: Date.now()
            }
        };
    }

export function runGetOverlaySnapshot(this: any): import('../shared/types').OverlaySnapshot {
        const currentGuideEntry = this.currentZone.guide;
        const config: import('../shared/types').AppConfig = this.config;
        return {
            config: {
                campaignProfile: config.campaignProfile,
                appLanguage: config.appLanguage,
                gameNamesLanguage: config.gameNamesLanguage,
                logFilePath: config.logFilePath,
                currentLevel: config.currentLevel,
                overlayOpacity: config.overlayOpacity,
                overlayMovementLocked: config.overlayMovementLocked,
                overlayScale: config.overlayScale,
                overlayTextSize: config.overlayTextSize,
                overlayDensity: config.overlayDensity,
                visualFxIntensity: config.visualFxIntensity,
                overlayEffectsEnabled: config.overlayEffectsEnabled,
                overlayActColorsEnabled: config.overlayActColorsEnabled,
                theme: config.theme,
                setupWizardCompleted: config.setupWizardCompleted,
                overlayDebugLayoutEnabled: config.overlayDebugLayoutEnabled,
                overlayVisibleSections: config.overlayVisibleSections,
                overlayLayoutOrder: config.overlayLayoutOrder,
                mainOverlaySettings: config.mainOverlaySettings,
                hotkeys: config.hotkeys,
                lastRunSummary: config.lastRunSummary,
                runHistory: getRendererRunHistory(config),
                bestRunsByProfile: config.bestRunsByProfile,
                runTimer: config.runTimer,
                runTimerSettings: config.runTimerSettings,
                campaignBonusProgress: config.campaignBonusProgress
            },
            currentZone: this.currentZone,
            currentGuideEntry,
            vendorCheckpoints: this.guideService.getVendorCheckpoints(),
            powerSpikes: this.guideService.getPowerSpikes(),
            campaignBonuses: this.campaignBonuses.filter((bonus: any) => isCampaignBonusInProfile(bonus, this.config.campaignProfile)),
            runtime: {
                ...this.runtime,
                timerNowMs: Date.now()
            }
        };
    }

export function runGetUiPreferencesSnapshot(this: any) {
        return {
            config: {
                appLanguage: this.config.appLanguage,
                theme: this.config.theme,
                visualFxIntensity: this.config.overlayEffectsEnabled ? this.config.visualFxIntensity : 'off'
            }
        };
    }

export function runClearBroadcastTimer(this: any) {
        if (this.broadcastTimer) {
            clearTimeout(this.broadcastTimer);
            this.broadcastTimer = null;
        }
    }

export function runFlushBroadcastState(this: any) {
        this.broadcastTimer = null;
        const targetWindows = [
            this.overlayWindow,
            this.settingsWindow,
            this.companionWindow,
            this.infoWindow,
            this.communityWindow,
            this.supportWindow
        ].filter((win) => (
            win &&
            !win.isDestroyed() &&
            win.isVisible() &&
            !win.webContents.isDestroyed() &&
            !win.webContents.isLoading()
        ));
        if (targetWindows.length === 0) {
            this.pendingSnapshot = null;
            return;
        }
        const overlayTargets = targetWindows.filter((win) => win === this.overlayWindow);
        const uiPreferencesTargets = targetWindows.filter((win) => (
            win === this.infoWindow ||
            win === this.communityWindow ||
            win === this.supportWindow
        ));
        const appTargets = targetWindows.filter((win) => (
            win !== this.overlayWindow &&
            win !== this.infoWindow &&
            win !== this.communityWindow &&
            win !== this.supportWindow
        ));
        const pendingSnapshot = this.pendingSnapshot;
        this.pendingSnapshot = null;
        if (overlayTargets.length > 0) {
            const overlaySnapshot = this.getOverlaySnapshot();
            performanceMonitor.noteSnapshot('overlay', overlaySnapshot);
            for (const win of overlayTargets) {
                win.webContents.send('app:state-changed', overlaySnapshot);
                performanceMonitor.noteSend();
            }
        }
        if (uiPreferencesTargets.length > 0) {
            const uiPreferencesSnapshot = this.getUiPreferencesSnapshot();
            performanceMonitor.noteSnapshot('preferences', uiPreferencesSnapshot);
            for (const win of uiPreferencesTargets) {
                win.webContents.send('app:ui-preferences-changed', uiPreferencesSnapshot);
                performanceMonitor.noteSend();
            }
        }
        if (appTargets.length > 0) {
            const snapshot = pendingSnapshot ?? this.getSnapshot();
            performanceMonitor.noteSnapshot('full', snapshot);
            for (const win of appTargets) {
                win.webContents.send('app:state-changed', snapshot);
                performanceMonitor.noteSend();
            }
        }
    }

export function runBroadcastState(this: any) {
        // Build snapshots lazily in flushBroadcastState(). Creating a full snapshot is
        // relatively expensive (guide lists, checklist view, bonuses). During combat
        // and area loading the log watcher can request several broadcasts in a short
        // burst; doing getSnapshot() for each request was enough to make the overlay
        // feel frozen. The flush always reads the latest app state, so no data is lost.
        this.pendingSnapshot = null;
        if (this.broadcastTimer) {
            return;
        }
        this.broadcastTimer = setTimeout(() => {
            this.flushBroadcastState();
        }, BROADCAST_THROTTLE_MS);
    }
