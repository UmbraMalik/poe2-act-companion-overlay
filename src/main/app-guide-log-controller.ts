import { access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { discoverGameLog } from './services/log-discovery';
import { app } from 'electron';
import { getEndgameT15Act, isGuideInCampaign } from '../shared/campaign-profile';
import type { ZoneMatchExtractor } from './services/zone-match-extractor';
import type { ExtractedZoneMatch } from './services/guide-service';
import {
  inferActHintFromInternalAreaId as inferActHintFromInternalAreaIdFromScene,
  resolveTownActContext,
  isActLabelScene,
  isLoginLikeScene,
  isTownSceneWithGuide,
  isUnknownOrNullScene,
  isValidGameplaySceneSource,
  normalizeSceneText
} from './scene-classifier';
import { diagnosticInfo } from './diagnostic-logger';
import type { AppConfig, GuideEntry, ZoneTimeEntry } from '../shared/types';
import { buildChecklistDefinition } from '../shared/checklist';
type ZoneMatchExtractionContext = {
    zoneMatchExtractor: ZoneMatchExtractor;
};

type ContextualGuideApp = {
    config: Pick<AppConfig, 'campaignProfile'>;
};

type SetCurrentZoneOptions = Readonly<{
    preserveExplicitGuide?: boolean;
    areaLevel?: number | null;
    areaId?: string | null;
}>;

export function resolveContextualGuide(
    app: ContextualGuideApp,
    guide: GuideEntry | null
): GuideEntry | null {
    if (guide && !isGuideInCampaign(guide, app.config.campaignProfile)) {
        return null;
    }
    return guide;
}


export function runLoadGuide(this: any) {
        try {
            this.guideService.setCampaignProfile(this.config.campaignProfile);
            this.guideService.load();
            this.guideService.setContextResolver(({ guide }: { guide: GuideEntry | null }) => (
                resolveContextualGuide(this, guide)
            ));
            this.runtime.guideLoadedAt = this.guideService.getLoadedAt();
        }
        catch (error) {
            const message = error instanceof Error && error.message
                ? `${this.t('main.guideLoadError')}: ${error.message}`
                : this.t('main.guideLoadError');
            this.setLogStatus('error', message);
        }
    }

export function runRestoreLastZoneFromConfig(this: any) {
        if (!this.config.lastZoneName) {
            return;
        }
        const matchedGuide = this.guideService.matchByZoneName(this.config.lastZoneName).guide;
        const guide = resolveContextualGuide(this, matchedGuide);
        this.currentZone = {
            rawZoneName: this.config.lastZoneName,
            guide,
            sceneKind: this.isTownSceneWithGuide(this.config.lastZoneName, guide)
                ? 'town'
                : guide
                    ? 'gameplay'
                    : 'unknown',
            actHint: guide?.act ?? this.currentZone.actHint ?? null
        };
        this.syncRuntimeZoneFields(this.config.lastZoneName, this.currentZone.guide);
        this.runtime.lastZoneSource = 'config';
    }

export function runRebindCurrentZoneAfterGuideReload(this: any) {
        this.guideService.setCampaignProfile(this.config.campaignProfile);
        const currentGuideId = this.currentZone.guide?.id ?? this.runtime.lastMatchedGuideId;
        const candidate = resolveContextualGuide(
            this,
            this.guideService.findById(currentGuideId) ??
                this.guideService.findByZoneName(this.currentZone.rawZoneName)
        );
        // Do not rebind an unresolved release area to a name from a different act.
        const reboundGuide = typeof this.currentZone.actHint === 'number' && candidate?.act !== this.currentZone.actHint
            ? null : candidate;
        this.currentZone = {
            rawZoneName: this.currentZone.rawZoneName,
            guide: reboundGuide,
            areaLevel: reboundGuide?.id === this.currentZone.guide?.id ? this.currentZone.areaLevel ?? null : null,
            sceneKind: this.currentZone.sceneKind === 'town' || this.currentZone.sceneKind === 'login'
                ? this.currentZone.sceneKind
                : reboundGuide
                    ? 'gameplay'
                    : this.currentZone.sceneKind,
            actHint: reboundGuide?.act ?? this.currentZone.actHint
        };
        this.syncRuntimeZoneFields(this.currentZone.rawZoneName, this.currentZone.guide);
    }

export async function runEnsureLogFile(this: any) {
        if (this.config.logFilePath && this.config.logFileSelectionMode !== 'auto') {
            await this.refreshLogFileInfo(this.config.logFilePath);
            return;
        }
        const previousPath = this.config.logFilePath;
        const previousMode = this.config.logFileSelectionMode;
        const discoveredPath = await this.findAutoLogFile();
        if (this.config.logFilePath !== previousPath || this.config.logFileSelectionMode !== previousMode) return;
        if (discoveredPath) {
            this.config = this.configStore.update({
                logFilePath: discoveredPath,
                logFileSelectionMode: 'auto'
            });
            await this.refreshLogFileInfo(discoveredPath);
            return;
        }
        this.config = this.configStore.update({
            logFilePath: this.config.logFileSelectionMode === 'manual' ? this.config.logFilePath : null,
            logFileSelectionMode: this.config.logFileSelectionMode === 'manual'
                ? 'manual'
                : null
        });
        await this.refreshLogFileInfo(this.config.logFilePath);
        if (!this.config.logFilePath) {
            this.setLogStatus('missing', this.t('system.logWatcher.missingManual'));
        }
    }

export async function runFindAutoLogFile(this: any) {
        return discoverGameLog(app.getPath('documents'), this.config.logFilePath);
    }

export async function runIsReadable(this: any, filePath: any) {
        try {
            await access(filePath, constants.R_OK);
            return true;
        }
        catch {
            return false;
        }
    }

export function runClearLogFileInfoRefreshTimer(this: any) {
        if (this.logInfoRefreshTimer) {
            clearTimeout(this.logInfoRefreshTimer);
            this.logInfoRefreshTimer = null;
        }
    }

export function runScheduleLogFileInfoRefresh(this: any) {
        if (this.isQuitting) {
            return;
        }
        this.clearLogFileInfoRefreshTimer();
        this.logInfoRefreshTimer = setTimeout(() => {
            this.logInfoRefreshTimer = null;
            void this.refreshLogFileInfo();
        }, 250);
    }

export async function runRefreshLogFileInfo(this: any, filePath: any = this.config.logFilePath) {
        const nextPath = filePath ?? null;
        let nextExists = false;
        let nextSize = null;
        if (nextPath) {
            try {
                const fileStat = await stat(nextPath);
                if (fileStat.isFile()) {
                    nextExists = true;
                    nextSize = fileStat.size;
                }
            }
            catch {
                nextExists = false;
                nextSize = null;
            }
        }
        if (nextPath !== this.config.logFilePath) return;
        const hasChanges = this.runtime.logFileExists !== nextExists ||
            this.runtime.logFileSize !== nextSize;
        this.runtime.logFileExists = nextExists;
        this.runtime.logFileSize = nextSize;
        if (hasChanges) {
            this.broadcastState();
        }
    }

export async function runStartLogWatcher(this: any, filePath: any, skipBootstrap: any = false) {
        const requestId = ++this.logWatcherRequestId;
        await this.refreshLogFileInfo(filePath);
        if (requestId !== this.logWatcherRequestId || filePath !== this.config.logFilePath || this.isQuitting) return;
        this.resetNewRunDetection();
        this.zoneMatchExtractor.reset();
        this.currentZone = { ...this.currentZone, areaLevel: null };
        await this.logWatcher.start(filePath, { skipBootstrap });
        if (requestId !== this.logWatcherRequestId || filePath !== this.config.logFilePath || this.isQuitting) return;
        if (skipBootstrap && this.config.ignoreExistingLogOnNextStart) {
            this.config = this.configStore.update({
                ignoreExistingLogOnNextStart: false
            });
        }
        this.scheduleLogFileInfoRefresh();
        this.broadcastState();
    }

export function runSetCurrentZone(
    this: any,
    rawZoneName: any,
    source: any,
    guide: any = this.guideService.findByZoneName(rawZoneName),
    actHint: any = null,
    options: SetCurrentZoneOptions = {}
) {
        if (guide && !isGuideInCampaign(guide, this.config.campaignProfile)) guide = null;
        if (!options.preserveExplicitGuide) {
            guide = resolveContextualGuide(this, guide);
        }
        if (!guide) {
            this.setSceneWithoutGuide(rawZoneName, source, 'gameplay', actHint, options.areaId, true);
            return;
        }
        const now = this.logEventTime ?? Date.now();
        const previousGuide = this.currentZone.guide;
        const previousActHint = this.currentZone.actHint ?? this.runtime.lastGameplayAct;
        const previousGuideId = previousGuide?.id ?? null;
        const nextGuideId = guide.id;
        const sceneChanged = this.currentZone.sceneKind !== 'gameplay' ||
            previousGuideId !== nextGuideId;
        if (previousGuide && previousGuideId !== nextGuideId) {
            this.handleZoneLeave(previousGuide);
        }
        else if (!previousGuide) {
            this.clearMissedWarning();
        }
        this.currentZone = {
            rawZoneName,
            guide,
            ...(options.areaId ? { areaId: options.areaId } : {}),
            areaLevel: source === 'log' ? options.areaLevel ?? null : null,
            sceneKind: 'gameplay',
            actHint: guide.act
        };
        this.runtime.lastGameplayGuideId = guide.id;
        this.runtime.lastGameplayZoneRu = guide.zone_ru;
        this.runtime.lastGameplayAct = guide.act;
        this.runtime.lastValidGameplayZoneAt = new Date().toISOString();
        this.syncRuntimeZoneFields(rawZoneName, guide);
        this.runtime.lastZoneSource = source;
        this.updateZoneProgress(guide);
        this.config = this.configStore.update({
            lastZoneName: guide.zone_ru
        });
        if (sceneChanged) {
            this.recordVisitedZone(guide, now);
            if (!previousGuide) this.recordActTransitionByHint(previousActHint, guide.act, now);
            this.handleRunTimerAfterZoneEntered(previousGuide, guide, now);
        }
        this.broadcastState();
    }

export function runHandleZoneLeave(this: any, _previousGuide: any) {
        // Do not mark missed rewards anymore. The overlay is a guide/reminder,
        // not a pass/fail checklist.
        this.clearMissedWarning();
    }

export function runSetSceneWithoutGuide(this: any, rawZoneName: any, source: any, sceneKind: any, actHint: any = null, areaId?: string | null, confirmedTraversal = false) {
        const now = this.logEventTime ?? Date.now();
        const previousActHint = this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        const nextActHint = this.getFallbackActHintForScene(sceneKind, actHint);
        const previousRawZoneName = this.currentZone.rawZoneName;
        const previousGuide = this.currentZone.guide;
        const areaChanged = rawZoneName !== previousRawZoneName || this.currentZone.areaId !== (areaId ?? undefined);
        const unknownArea = areaId && rawZoneName && typeof nextActHint === 'number'
            ? { id: 'area:' + areaId.toLowerCase(), zone_ru: rawZoneName, act: nextActHint }
            : null;
        this.currentZone = {
            rawZoneName,
            ...(areaId ? { areaId } : {}),
            guide: sceneKind === 'gameplay' || sceneKind === 'unknown' ? null : this.currentZone.guide,
            sceneKind,
            actHint: nextActHint
        };
        if (sceneKind === 'gameplay' || sceneKind === 'unknown' || sceneKind === 'login') {
            // Keep the act hint for the timer, but not the reward-zone identity.
            this.runtime.lastGameplayGuideId = null;
        }
        if ((sceneKind === 'gameplay' || sceneKind === 'unknown') && typeof nextActHint === 'number') {
            this.runtime.lastGameplayAct = nextActHint;
            this.runtime.lastValidGameplayZoneAt = new Date(now).toISOString();
            this.recordActTransitionByHint(previousActHint, nextActHint, now);
        }
        if (confirmedTraversal && areaChanged && (sceneKind === 'gameplay' || sceneKind === 'unknown')) {
            this.handleRunTimerAfterZoneEntered(previousGuide, unknownArea, now);
            if (unknownArea) this.recordVisitedZone(unknownArea, now);
        }
        this.syncRuntimeZoneFields(rawZoneName, this.currentZone.guide);
        this.runtime.lastZoneSource = source;
        this.config = this.configStore.update({
            lastZoneName: rawZoneName
        });
        const runTimer = this.config.runTimer;
        if ((sceneKind === 'gameplay' || sceneKind === 'unknown' || sceneKind === 'town') &&
            previousRawZoneName !== rawZoneName &&
            (runTimer.status === 'running' ||
                runTimer.status === 'paused' ||
                runTimer.status === 'finished' ||
                runTimer.lastZoneEnteredAt !== null ||
                runTimer.currentZoneElapsedMs !== 0)) {
            this.logTimerDiagnostics('timer-zone-change', {
                source: `main.scene-${sceneKind}`,
                zoneName: rawZoneName ?? null,
                act: nextActHint,
                note: `zone-source:${source ?? 'unknown'}`
            });
        }
        this.broadcastState();
    }

export function runSetTownScene(this: any, rawZoneName: any, source: any, explicitActHint: number | null = null, matchedGuide?: GuideEntry | null) {
        const now = this.logEventTime ?? Date.now();
        const previousActHint = this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        const sceneChanged = this.currentZone.rawZoneName !== rawZoneName ||
            this.currentZone.sceneKind !== 'town';
        const previousGuideId = this.currentZone.guide?.id;
        const candidate = resolveContextualGuide(
            this,
            matchedGuide ?? (rawZoneName ? this.guideService.findByZoneName(rawZoneName) : null)
        );
        const { guide: matchedTownGuide, actHint: townActHint } = resolveTownActContext(
            rawZoneName, candidate, explicitActHint, this.config.campaignProfile
        );
        const shouldClearGuide = townActHint === getEndgameT15Act(this.config.campaignProfile) ||
            this.normalizeSceneSource(rawZoneName) === 'clearfell encampment' ||
            (townActHint !== null && this.currentZone.guide?.act !== townActHint);
        const nextTownGuide = matchedTownGuide ??
            (shouldClearGuide ? null : this.currentZone.guide);
        const nextActHint = townActHint ?? nextTownGuide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        // Town/hub scenes are part of the run. Do not pause timers and do not
        // start separate town tracking.
        this.currentZone = {
            rawZoneName,
            guide: nextTownGuide,
            sceneKind: 'town',
            actHint: nextActHint
        };
        if (typeof townActHint === 'number') {
            if (previousActHint !== townActHint) this.runtime.lastGameplayGuideId = null;
            this.runtime.lastGameplayAct = townActHint;
            this.recordActTransitionByHint(previousActHint, townActHint, now);
            if (sceneChanged && previousActHint !== townActHint) {
                this.handleRunTimerAfterZoneEntered(null, null, now);
            }
        }
        this.syncRuntimeZoneFields(rawZoneName, this.currentZone.guide);
        this.runtime.lastZoneSource = source;
        this.updateZoneProgress(this.currentZone.guide);
        // A confirmed campaign hub counts as a visited route area, not as a
        // completed quest or a timed gameplay zone. Never count the retained
        // gameplay guide when a town has no matching guide of its own.
        if (source === 'log' && matchedTownGuide &&
            (sceneChanged || previousGuideId !== matchedTownGuide.id ||
                !this.config.visitedZones.some((entry: AppConfig['visitedZones'][number]) => entry.zoneId === matchedTownGuide.id))) {
            this.recordVisitedZone(matchedTownGuide, now);
        }
        this.config = this.configStore.update({
            lastZoneName: rawZoneName
        });
        const runTimer = this.config.runTimer;
        if (sceneChanged) {
            if (runTimer.status === 'running' || runTimer.status === 'paused' || runTimer.status === 'finished') {
                this.logTimerDiagnostics('timer-zone-change', {
                    source: 'main.zone-town',
                    zoneName: rawZoneName ?? null,
                    act: this.currentZone.actHint,
                    note: nextTownGuide?.id ?? 'town-without-guide'
                });
            }
        }
        this.broadcastState();
    }

export function runRecordVisitedZone(this: any, guide: any, enteredAt: any) {
        const existing = this.config.visitedZones.find((entry: any) => entry.zoneId === guide.id);
        const nextVisitedZones = existing
            ? this.config.visitedZones.map((entry: any) => entry.zoneId === guide.id
                ? {
                    ...entry,
                    lastEnteredAt: enteredAt,
                    visitCount: entry.visitCount + 1
                }
                : entry)
            : [
                ...this.config.visitedZones,
                {
                    zoneId: guide.id,
                    zone_ru: guide.zone_ru,
                    act: guide.act,
                    firstEnteredAt: enteredAt,
                    lastEnteredAt: enteredAt,
                    visitCount: 1
                }
            ];
        this.config = this.configStore.update({
            visitedZones: nextVisitedZones
        });
    }

export function runOpenTownVisit(this: any, _townName: any, _now: any) {
        // Town timer removed: towns are not tracked separately.
    }

export function runCloseTownVisit(this: any, _now: any) {
        // Town timer removed: nothing to close.
    }

export function runHandleRunTimerAfterTownEntered(this: any, _now: any) {
        // Towns no longer close or pause the active gameplay zone timer.
        // We keep only the global run timer and act splits in the UI.
    }

export function runRecordZoneTimeEntry(this: any, guide: any, now: any, persist = true): ZoneTimeEntry[] | undefined {
        const runTimer = this.config.runTimer;
        if (runTimer.status !== 'running' && runTimer.status !== 'paused') return;
        const enteredAt = runTimer.currentZoneStartedAt ?? runTimer.lastZoneEnteredAt ??
            (runTimer.pausedAt !== null
                ? Math.max(0, runTimer.pausedAt - runTimer.currentZoneElapsedMs)
                : null);
        const zone = runTimer.timedZone ?? (guide && { zoneId: guide.id, zone_ru: guide.zone_ru, act: guide.act });
        if (!zone || enteredAt === null) {
            return;
        }
        const elapsedMs = runTimer.status === 'running'
            ? this.getCurrentZoneElapsedMs(now)
            : runTimer.currentZoneElapsedMs;
        if (elapsedMs <= 0) {
            return;
        }
        const nextEntry = {
            ...zone,
            ...(runTimer.zoneEnteredElapsedMs !== undefined ? { runElapsedAtEntryMs: runTimer.zoneEnteredElapsedMs } : {}),
            elapsedMs,
            enteredAt,
            leftAt: now
        };
        const previousEntry = this.config.zoneTimeHistory[this.config.zoneTimeHistory.length - 1];
        if (previousEntry &&
            previousEntry.zoneId === nextEntry.zoneId &&
            previousEntry.enteredAt === nextEntry.enteredAt) {
            return;
        }
        const zoneTimeHistory = [...this.config.zoneTimeHistory, nextEntry];
        if (persist) {
            this.config = this.configStore.update({ zoneTimeHistory });
        }
        return zoneTimeHistory;
    }

export function runCollectVisitedGuides(this: any) {
        const visitedIds = new Set(this.config.visitedZones.map((entry: any) => entry.zoneId));
        return this.guideService
            .getAll()
            .filter((guide: any) => isGuideInCampaign(guide, this.config.campaignProfile) && (guide.id === this.currentZone.guide?.id || visitedIds.has(guide.id)));
    }

export function runBuildRunSummary(this: any, runTimer: any, totalElapsedMs: any, finishedAt: any, zoneTimeHistory: ZoneTimeEntry[] = this.config.zoneTimeHistory) {
        const longestZones = [...zoneTimeHistory]
            .sort((left: any, right: any) => right.elapsedMs - left.elapsedMs)
            .slice(0, 5);
        const previousPb = this.config.bestRunsByProfile[this.config.campaignProfile] ?? null;
        const isNewPb = !runTimer.mixedCampaignProfiles && (previousPb === null || totalElapsedMs < previousPb.totalElapsedMs);
        // Only recorded zones are considered. An absent log event is not proof that
        // a player skipped a quest or permanent bonus.
        const visitedIds = new Set(this.config.visitedZones.map((zone: any) => zone.zoneId));
        if (this.currentZone.guide?.id) {
            visitedIds.add(this.currentZone.guide.id);
        }
        const missedRequiredRewards: string[] = [];
        const unfinishedChecklistItems: string[] = [];
        for (const guide of this.guideService.getAll()) {
            if (!isGuideInCampaign(guide, this.config.campaignProfile) || !visitedIds.has(guide.id)) continue;
            const progress = this.config.zoneProgress[guide.id]?.itemStates ?? {};
            for (const item of buildChecklistDefinition(guide)) {
                if (!item.required) continue;
                const state = progress[item.id]?.state;
                const label = `${guide.id}::${item.id}`; // Stable IDs; localize when displaying the recap.
                if (state === 'missed') {
                    missedRequiredRewards.push(label);
                } else if (state !== 'done') {
                    // "Not confirmed" rather than "missed": game logs are incomplete.
                    unfinishedChecklistItems.push(label);
                }
            }
        }
        return {
            totalElapsedMs,
            finishedAt,
            actSplits: [...runTimer.actSplits],
            missedRequiredRewards: missedRequiredRewards.slice(0, 60),
            skippedRequiredItems: [], // No reliable skip telemetry exists.
            unfinishedChecklistItems: unfinishedChecklistItems.slice(0, 80),
            pauseCount: runTimer.pauseCount,
            longestZones,
            townTimeTotalMs: 0, // Separate town timing is deliberately disabled.
            isNewPb
        };
    }

export function runGetActiveLevelReminder(this: any) {
        const reminder = this.guideService.findVendorCheckpointById(this.config.levelRemindersState.activeLevelReminderId);
        const currentLevel = this.config.currentLevel;
        if (!reminder || (typeof currentLevel === 'number' && reminder.level < currentLevel)) {
            return null;
        }
        return reminder;
    }

export function runNormalizeSceneSource(this: any, rawSceneSource: any) {
        return normalizeSceneText(rawSceneSource);
    }

export function runGetZoneMatchActHint(this: any, zoneMatch: any) {
        const guide = zoneMatch?.guide;
        return (guide && isGuideInCampaign(guide, this.config.campaignProfile) ? guide.act : null) ??
            inferActHintFromInternalAreaIdFromScene(zoneMatch?.extractedInternalAreaId, this.config.campaignProfile) ?? null;
    }

export function runGetFallbackActHintForScene(this: any, sceneKind: any, explicitActHint: any = null) {
        if (explicitActHint !== null && explicitActHint !== undefined) {
            return explicitActHint;
        }
        if (sceneKind === 'gameplay' || sceneKind === 'unknown' || sceneKind === 'town') {
            return this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        }
        return this.currentZone.actHint;
    }

export function runIsUnknownOrNullScene(this: any, rawSceneSource: any) {
        return isUnknownOrNullScene(rawSceneSource);
    }

export function runIsActLabelScene(this: any, rawSceneSource: any) {
        return isActLabelScene(rawSceneSource);
    }

export function runIsLoginLikeScene(this: any, rawSceneSource: any) {
        return isLoginLikeScene(rawSceneSource);
    }

export function runIsTownScene(this: any, rawSceneSource: any) {
        return this.isTownSceneWithGuide(rawSceneSource, rawSceneSource ? this.guideService.findByZoneName(rawSceneSource) : null);
    }

export function runIsTownSceneWithGuide(this: any, rawSceneSource: any, guide: any) {
        return isTownSceneWithGuide(rawSceneSource, guide);
    }

export function runIsValidGameplaySceneSource(this: any, rawSceneSource: any, guide: any = rawSceneSource ? this.guideService.findByZoneName(rawSceneSource) : null) {
        return isValidGameplaySceneSource(rawSceneSource, guide);
    }

export function runGetIgnoredZoneEventReason(this: any, zoneMatch: any) {
        const currentGuideId = this.currentZone.guide?.id ?? null;
        const matchedGuideId = zoneMatch.guide?.id ?? null;
        if (matchedGuideId &&
            currentGuideId === matchedGuideId &&
            this.currentZone.sceneKind === 'gameplay') {
            return `same guide zone already active (${matchedGuideId})`;
        }
        // If the log names a gameplay scene but we do not have a guide entry for it,
        // do not keep the previous guide zone. Show an explicit “no info for this location”
        // state instead, so the overlay does not lie about the current location.
        return null;
    }

export function runLogZoneEventDecision(this: any, zoneMatch: any, action: any, reason: any = null) {
        diagnosticInfo('ZoneEvent', 'Processed zone event', {
            rawLine: zoneMatch.rawLine,
            extractedInternalAreaId: zoneMatch.extractedInternalAreaId,
            extractedZoneName: zoneMatch.extractedZoneName,
            normalizedZoneName: zoneMatch.normalizedZoneName,
            source: zoneMatch.source,
            matchedGuideZoneId: zoneMatch.guide?.id ?? null,
            matchedGuideZoneRu: zoneMatch.guide?.zone_ru ?? null,
            currentZoneUpdated: action === 'updated',
            currentZoneIgnored: action === 'ignored',
            reason: reason ?? null
        });
    }

export function runExtractZoneMatchFromLogLine(this: ZoneMatchExtractionContext, line: unknown) {
        return this.zoneMatchExtractor.extractFromLogLine(line);
    }

export function runApplyIncomingLogLine(this: any, line: string, source: 'append' | 'bootstrap', match: ExtractedZoneMatch | null, observedAt: number) {
        const previous = { config: this.config, currentZone: this.currentZone, runtime: { ...this.runtime } };
        this.logEventTime = observedAt;
        try {
            this.configStore.transaction(() => {
                this.processRunTimerActivityFromLogLine(line, source, match);
                this.processLevelUpFromLogLine(line, source);
                this.applyCampaignBonusMatchesFromLogLine(line, source);
            });
        } catch (error) {
            this.config = previous.config;
            this.currentZone = previous.currentZone;
            this.runtime = previous.runtime;
            this.processedCampaignRewardLogLineKeys.clear();
            this.processedCampaignRewardLogLineOrder.length = 0;
            this.emitRunTimerState();
            this.broadcastState();
            throw error;
        } finally {
            this.logEventTime = null;
        }
    }
