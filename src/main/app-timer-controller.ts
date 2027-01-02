import { randomUUID } from 'node:crypto';
import { diagnosticWarn } from './diagnostic-logger';
import { performanceMonitor } from './performance-monitor';
import { characterEvent } from './services/character-history';
import { parseLevelUp } from './services/log-parser';
import { DEFAULT_CONFIG, DEFAULT_RUN_TIMER, DEFAULT_TOWN_TIMER } from '../shared/defaults';
import { getCampaignActCount, getEndgameT15Act, isCampaignStage } from '../shared/campaign-profile';
import { getRunTimerDisplayElapsed, getZoneTimerDisplayElapsed } from '../shared/timers';
import { resolveTownActContext } from './scene-classifier';
import { getConfirmedActSplits, isComparableBestRun, isComparableFinishedRun } from '../shared/run-completion';
import type { RunTimerState, SavedRunHistoryEntry } from '../shared/types';
import {
  TIMER_DIAGNOSTICS_TICK_DELAY_THRESHOLD_MS,
  TIMER_VISUAL_HEARTBEAT_MS
} from './app-environment';


export function runGetRunTimerDisplayElapsedMs(this: any, now: any = Date.now()) {
        return getRunTimerDisplayElapsed(this.config.runTimer, now);
    }

export function runGetCurrentZoneElapsedMs(this: any, now: any = Date.now()) {
        return getZoneTimerDisplayElapsed(this.config.runTimer, now);
    }

// Town timer is intentionally disabled; keep these legacy getters at zero for
// older renderer/config surfaces without reintroducing separate town tracking.
export function runGetCurrentTownElapsedMs(this: any, _now: any = Date.now()) {
        return 0;
    }

export function runGetTotalTownElapsedMs(this: any, _now: any = Date.now()) {
        return 0;
    }

export function runGetCurrentTimerAct(this: any) {
        return this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
    }

export function runGetCurrentActElapsedForDiagnostics(this: any, now: any = Date.now(), currentAct: any = this.getCurrentTimerAct()) {
        if (typeof currentAct !== 'number') {
            return null;
        }
        const runTimer = this.config.runTimer;
        const sortedSplits = [...runTimer.actSplits]
            .filter((split: any) => Number.isFinite(split.act) &&
            Number.isFinite(split.elapsedMs) &&
            Number.isFinite(split.timestamp))
            .sort((left: any, right: any) => left.act - right.act || left.timestamp - right.timestamp);
        let previousTotalElapsedMs = 0;
        for (const split of sortedSplits) {
            const safeTotalElapsedMs = Math.max(previousTotalElapsedMs, split.elapsedMs);
            if (split.act === currentAct) {
                return Math.max(0, safeTotalElapsedMs - previousTotalElapsedMs);
            }
            previousTotalElapsedMs = safeTotalElapsedMs;
        }
        const highestRecordedAct = sortedSplits[sortedSplits.length - 1]?.act ?? 0;
        if ((runTimer.status === 'running' || runTimer.status === 'paused' || runTimer.status === 'finished') &&
            currentAct > highestRecordedAct &&
            !sortedSplits.some((split: any) => split.act === currentAct)) {
            const safeTotalElapsedMs = Math.max(previousTotalElapsedMs, this.getRunTimerDisplayElapsedMs(now));
            return Math.max(0, safeTotalElapsedMs - previousTotalElapsedMs);
        }
        return null;
    }

export function runBuildTimerDiagnosticsRecord(this: any, payload: any) {
        const now = Date.now();
        const runTimer = this.config.runTimer;
        const currentAct = payload.act ?? this.getCurrentTimerAct();
        return {
            timestamp: new Date(now).toISOString(),
            event: payload.event,
            source: payload.source,
            overlayMode: payload.overlayMode ?? this.runtime.overlayMode ?? this.overlayMode ?? null,
            zoneName: payload.zoneName ?? this.currentZone.guide?.zone_ru ?? this.currentZone.rawZoneName ?? this.runtime.lastGameplayZoneRu ?? null,
            act: currentAct,
            isRunning: payload.isRunning ?? runTimer.status === 'running',
            isPaused: payload.isPaused ?? runTimer.status === 'paused',
            totalElapsedMs: payload.totalElapsedMs ?? this.getRunTimerDisplayElapsedMs(now),
            actElapsedMs: payload.actElapsedMs ?? this.getCurrentActElapsedForDiagnostics(now, currentAct),
            expectedTickMs: payload.expectedTickMs ?? null,
            actualTickMs: payload.actualTickMs ?? null,
            tickDelayMs: payload.tickDelayMs ?? null,
            lastRenderedElapsedMs: payload.lastRenderedElapsedMs ?? null,
            currentElapsedMs: payload.currentElapsedMs ?? null,
            displayDeltaMs: payload.displayDeltaMs ?? null,
            wallClockDeltaMs: payload.wallClockDeltaMs ?? null,
            previousDisplayedText: payload.previousDisplayedText ?? null,
            nextDisplayedText: payload.nextDisplayedText ?? null,
            previousDisplayedElapsedMs: payload.previousDisplayedElapsedMs ?? null,
            nextDisplayedElapsedMs: payload.nextDisplayedElapsedMs ?? null,
            timerStatus: payload.timerStatus ?? runTimer.status,
            previousStatus: payload.previousStatus ?? null,
            nextStatus: payload.nextStatus ?? null,
            note: payload.note ?? null,
            component: payload.component ?? null,
            renderSource: payload.renderSource ?? null,
            renderReason: payload.renderReason ?? null,
            renderDelayMs: payload.renderDelayMs ?? null,
            snapshotAgeMs: payload.snapshotAgeMs ?? null,
            snapshotReceivedCount: payload.snapshotReceivedCount ?? null,
            snapshotCommitCount: payload.snapshotCommitCount ?? null,
            renderCommitCount: payload.renderCommitCount ?? null,
            rendererVisualTickCount: payload.rendererVisualTickCount ?? null,
            lastSnapshotReceivedAtMs: payload.lastSnapshotReceivedAtMs ?? null,
            lastSnapshotCommittedAtMs: payload.lastSnapshotCommittedAtMs ?? null,
            lastRenderCommittedAtMs: payload.lastRenderCommittedAtMs ?? null,
            documentHidden: payload.documentHidden ?? null,
            visibilityState: payload.visibilityState ?? null
        };
    }

export function runLogTimerDiagnostics(this: any, event: any, payload: any = {}) {
        if (!this.timerDiagnosticsLog.isEnabled()) {
            return;
        }
        void this.timerDiagnosticsLog.write(this.buildTimerDiagnosticsRecord({
            ...payload,
            event
        }));
    }

// These ordinary map IDs and named entry scenes were observed in Client.txt.
const CONFIRMED_ATLAS_MAPS = new Set([
    'mapbluff', 'mapcrypt', 'mapspiderwoods', 'maprustbowl', 'mapsavanna',
    'mapcrimsonshores', 'mapflotsam', 'maphiddengrotto', 'mapfrozenfalls', 'mapazmerianranges'
]);
const T15_MAP_AREA_LEVEL = 79;
const MAX_RUN_TIMER_START_TIMEOUT_MS = 2_147_483_647;

export function runProcessRunTimerActivityFromLogLine(this: any, line: any, source: any, parsedMatch?: import('./services/guide-service').ExtractedZoneMatch | null) {
        const nowIso = new Date().toISOString();
        const zoneMatch = parsedMatch === undefined ? this.extractZoneMatchFromLogLine(line) : parsedMatch;
        if (!zoneMatch) {
            return;
        }
        const rawSceneSource = zoneMatch.rawZoneName;
        this.runtime.lastSceneSource = rawSceneSource;
        this.runtime.lastSceneSourceAt = nowIso;
        const matchedGuide = zoneMatch.guide;
        this.runtime.lastMatcherReason = zoneMatch.matcherReason;
        const ignoredReason = this.getIgnoredZoneEventReason(zoneMatch);
        // Same-guide entries must not restart timers, but can report a new area level.
        if (ignoredReason && zoneMatch.extractedInternalAreaId && matchedGuide &&
            this.currentZone.sceneKind === 'gameplay' && this.currentZone.guide?.id === matchedGuide.id) {
            const areaLevel = zoneMatch.areaLevel ?? null;
            if ((this.currentZone.areaLevel ?? null) !== areaLevel) {
                this.currentZone = { ...this.currentZone, areaLevel };
                if (source === 'append') this.broadcastState();
            }
        }
        if (source === 'bootstrap') {
            if (this.isTownSceneWithGuide(rawSceneSource, matchedGuide)) {
                const candidate = matchedGuide ?? (rawSceneSource ? this.guideService.findByZoneName(rawSceneSource) : null);
                const { guide: matchedTownGuide, actHint: townActHint } = resolveTownActContext(
                    rawSceneSource, candidate, this.getZoneMatchActHint(zoneMatch), this.config.campaignProfile
                );
                const shouldClearGuide = townActHint === getEndgameT15Act(this.config.campaignProfile) ||
                    this.normalizeSceneSource(rawSceneSource) === 'clearfell encampment' ||
                    (townActHint !== null && this.currentZone.guide?.act !== townActHint);
                const nextTownGuide = matchedTownGuide ??
                    (shouldClearGuide ? null : this.currentZone.guide);
                this.currentZone = {
                    rawZoneName: rawSceneSource,
                    guide: nextTownGuide,
                    sceneKind: 'town',
                    actHint: townActHint ?? nextTownGuide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null
                };
                if (typeof townActHint === 'number') {
                    if (this.runtime.lastGameplayAct !== townActHint) this.runtime.lastGameplayGuideId = null;
                    this.runtime.lastGameplayAct = townActHint;
                }
                this.syncRuntimeZoneFields(rawSceneSource, this.currentZone.guide);
                this.logZoneEventDecision(zoneMatch, 'updated');
            }
            else if (this.isValidGameplaySceneSource(rawSceneSource, matchedGuide)) {
                if (ignoredReason) {
                    this.logZoneEventDecision(zoneMatch, 'ignored', ignoredReason);
                    return;
                }
                this.currentZone = {
                    rawZoneName: rawSceneSource,
                    guide: matchedGuide,
                    areaLevel: matchedGuide ? zoneMatch.areaLevel ?? null : null,
                    sceneKind: matchedGuide ? 'gameplay' : 'unknown',
                    actHint: matchedGuide?.act ?? this.getZoneMatchActHint(zoneMatch) ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null
                };
                if (matchedGuide) {
                    this.runtime.lastGameplayGuideId = matchedGuide.id;
                    this.runtime.lastGameplayZoneRu = matchedGuide.zone_ru;
                    this.runtime.lastGameplayAct = typeof matchedGuide.act === 'number' ? matchedGuide.act : null;
                    this.runtime.lastValidGameplayZoneAt = nowIso;
                } else {
                    this.runtime.lastGameplayGuideId = null;
                }
                this.syncRuntimeZoneFields(rawSceneSource, matchedGuide);
                this.logZoneEventDecision(zoneMatch, 'updated');
            }
            else if (this.isLoginLikeScene(rawSceneSource)) {
                this.setSceneWithoutGuide(rawSceneSource, 'log', 'login');
                this.logZoneEventDecision(zoneMatch, 'updated');
            }
            else if (this.isUnknownOrNullScene(rawSceneSource) || this.isActLabelScene(rawSceneSource)) {
                this.setSceneWithoutGuide(rawSceneSource, 'log', 'inactive');
                this.logZoneEventDecision(zoneMatch, 'updated');
            }
            else {
                this.setSceneWithoutGuide(rawSceneSource, 'log', 'unknown', this.getZoneMatchActHint(zoneMatch));
                this.logZoneEventDecision(zoneMatch, 'updated');
            }
            return;
        }
        this.completeEndgameT15Run(zoneMatch);
        if (this.isTownSceneWithGuide(rawSceneSource, matchedGuide)) {
            this.setTownScene(rawSceneSource ?? 'Город', 'log', this.getZoneMatchActHint(zoneMatch), matchedGuide);
            this.logZoneEventDecision(zoneMatch, 'updated');
            return;
        }
        if (this.isValidGameplaySceneSource(rawSceneSource, matchedGuide)) {
            if (ignoredReason) {
                this.logZoneEventDecision(zoneMatch, 'ignored', ignoredReason);
                return;
            }
            this.runtime.lastValidGameplayZoneAt = nowIso;
            this.setCurrentZone(rawSceneSource ?? '', 'log', matchedGuide, this.getZoneMatchActHint(zoneMatch), { areaLevel: zoneMatch.areaLevel ?? null, areaId: zoneMatch.extractedInternalAreaId });
            this.logZoneEventDecision(zoneMatch, 'updated');
            return;
        }
        if (this.isLoginLikeScene(rawSceneSource)) {
            this.setSceneWithoutGuide(rawSceneSource, 'log', 'login');
            this.logZoneEventDecision(zoneMatch, 'updated');
            return;
        }
        if (this.isUnknownOrNullScene(rawSceneSource)) {
            this.setSceneWithoutGuide(rawSceneSource, 'log', 'inactive');
            this.logZoneEventDecision(zoneMatch, 'updated');
            return;
        }
        if (this.isActLabelScene(rawSceneSource)) {
            this.setSceneWithoutGuide(rawSceneSource, 'log', 'inactive');
            this.logZoneEventDecision(zoneMatch, 'updated');
            return;
        }
        this.setSceneWithoutGuide(rawSceneSource, 'log', 'unknown', this.getZoneMatchActHint(zoneMatch), zoneMatch.confirmedGeneratedLevel !== undefined ? zoneMatch.extractedInternalAreaId : null, true);
        this.logZoneEventDecision(zoneMatch, 'updated');
    }

export function runIsEndgameT15CompletionLogLine(this: any, match: import('./services/guide-service').ExtractedZoneMatch | null) {
        const areaId = match?.extractedInternalAreaId?.replace(/^c_/i, '').toLowerCase();
        if (!areaId || !CONFIRMED_ATLAS_MAPS.has(areaId) ||
            (match?.confirmedGeneratedLevel ?? 0) < T15_MAP_AREA_LEVEL ||
            !match?.rawZoneName || this.isTownSceneWithGuide(match.rawZoneName, match.guide)) return false;

        const runTimer = this.config.runTimer;
        const timerCanComplete = runTimer.status === 'running' || runTimer.status === 'paused';
        if (!timerCanComplete) {
            return false;
        }

        const endgameAct = getEndgameT15Act(this.config.campaignProfile);
        // Keep legacy T15 completion from a completed final-act split, but
        // never interpret release Act 6 itself as endgame slot 6.
        return this.currentZone.actHint === endgameAct ||
            this.runtime.lastGameplayAct === endgameAct ||
            (!runTimer.mixedCampaignProfiles && runTimer.actSplits.some((split: any) => split.act === getCampaignActCount(this.config.campaignProfile)));
    }

export function runCompleteEndgameT15Run(this: any, line: any) {
        if (!this.isEndgameT15CompletionLogLine(line)) {
            return false;
        }

        const now = this.logEventTime ?? Date.now();
        const previousActHint = this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        if (previousActHint !== getEndgameT15Act(this.config.campaignProfile)) {
            this.currentZone = {
                ...this.currentZone,
                guide: null,
                areaLevel: null,
                actHint: getEndgameT15Act(this.config.campaignProfile)
            };
            this.runtime.lastGameplayAct = getEndgameT15Act(this.config.campaignProfile);
            this.recordActTransitionByHint(previousActHint, getEndgameT15Act(this.config.campaignProfile), now);
        }

        this.finishRunTimer('endgame_t15', now);

        if (this.config.runTimer.status !== 'finished') {
            return false;
        }

        const finishedAt = this.config.runTimer.finishedAt ?? now;
        const totalElapsedMs = this.config.runTimer.elapsedMs;
        const savedLabelLocale = this.config.appLanguage === 'en' ? 'en-US' : 'ru-RU';
        const savedLabel = `${this.t('route.endgameToT15')} · ${new Date(finishedAt).toLocaleString(savedLabelLocale)}`;
        // Finish already persisted the history entry in the same transaction.
        this.runtime.endgameT15CompletionNotice = {
            completedAt: new Date(finishedAt).toISOString(),
            totalElapsedMs,
            savedLabel
        };
        this.logTimerDiagnostics('timer-finish', {
            source: 'main.endgame-t15-auto-finish',
            previousStatus: 'running',
            nextStatus: 'finished',
            totalElapsedMs,
            act: getEndgameT15Act(this.config.campaignProfile),
            note: 'entered-level-79-area'
        });
        this.refreshTrayMenu();
        this.broadcastState();
        return true;
    }

export function runClearRunTimerStartTimer(this: any) {
        if (this.runTimerStartTimer) {
            clearTimeout(this.runTimerStartTimer);
            this.runTimerStartTimer = null;
        }
    }

export function runPersistRunTimer(this: any, nextRunTimer: any, diagnosticsPayload: any = null) {
        const previousRunTimer = this.config.runTimer;
        this.config = this.configStore.update({
            runTimer: nextRunTimer
        });
        if (diagnosticsPayload?.event) {
            this.logTimerDiagnostics(diagnosticsPayload.event, {
                ...diagnosticsPayload,
                previousStatus: diagnosticsPayload.previousStatus ?? previousRunTimer.status,
                nextStatus: diagnosticsPayload.nextStatus ?? nextRunTimer.status
            });
        }
        else if (previousRunTimer.status !== nextRunTimer.status) {
            this.logTimerDiagnostics('timer-unexpected-state', {
                source: diagnosticsPayload?.source ?? 'main.persist',
                previousStatus: previousRunTimer.status,
                nextStatus: nextRunTimer.status,
                note: diagnosticsPayload?.note ?? 'status-changed-without-explicit-diagnostics-event'
            });
        }
        this.emitRunTimerState();
    }

export function runScheduleRunTimerAutoStart(this: any) {
        this.clearRunTimerStartTimer();
        const { runTimer, runTimerSettings: settings } = this.config;
        if (runTimer.status !== 'armed' ||
            settings.autoStartMode !== 'scheduled_time' ||
            !settings.autoStart ||
            !settings.leagueStartAt) {
            return;
        }
        const delayMs = settings.leagueStartAt - Date.now();
        if (delayMs <= 0) {
            this.startRunTimerFromAnchor(settings.leagueStartAt, 'main.scheduled-start-immediate');
            return;
        }
        this.runTimerStartTimer = setTimeout(() => {
            this.runTimerStartTimer = null;
            const { runTimer: latestRunTimer, runTimerSettings: latestSettings } = this.config;
            if (latestRunTimer.status !== 'armed' ||
                latestSettings.autoStartMode !== 'scheduled_time' ||
                !latestSettings.autoStart ||
                !latestSettings.leagueStartAt) {
                return;
            }
            if (Date.now() < latestSettings.leagueStartAt) {
                this.scheduleRunTimerAutoStart();
                return;
            }
            this.startRunTimerFromAnchor(latestSettings.leagueStartAt, 'main.scheduled-start-timeout');
        }, Math.min(delayMs, MAX_RUN_TIMER_START_TIMEOUT_MS));
    }

export function runReconcileRunTimerState(this: any) {
        this.clearRunTimerStartTimer();
        const { runTimer, runTimerSettings: settings } = this.config;
        if (runTimer.status === 'running' ||
            runTimer.status === 'paused' ||
            runTimer.status === 'finished') {
            return;
        }
        if (!settings.autoStart ||
            settings.autoStartMode !== 'scheduled_time' ||
            !settings.leagueStartAt) {
            if (runTimer.status === 'armed') {
                this.persistRunTimer({
                    ...DEFAULT_RUN_TIMER
                }, {
                    source: 'main.reconcile',
                    note: 'cleared-stale-armed-state'
                });
            }
            return;
        }
        const now = Date.now();
        if (runTimer.status === 'armed' && now >= settings.leagueStartAt) {
            this.startRunTimerFromAnchor(settings.leagueStartAt, 'main.reconcile-auto-start');
            return;
        }
        if (settings.leagueStartAt > now) {
            this.armRunTimer(false);
        }
    }

export function runArmRunTimer(this: any, shouldBroadcast: any = true) {
        const status = this.config.runTimer.status;
        if (status !== 'not_started' && status !== 'armed') return;
        const settings = this.config.runTimerSettings;
        if (settings.autoStartMode !== 'scheduled_time' ||
            !settings.leagueStartAt) {
            return;
        }
        const now = Date.now();
        if (settings.leagueStartAt <= now) {
            this.startRunTimerFromAnchor(settings.leagueStartAt, 'main.arm-immediate-start');
            return;
        }
        this.persistRunTimer({
            ...DEFAULT_RUN_TIMER,
            status: 'armed'
        }, {
            event: 'timer-arm',
            source: 'main.arm-run-timer',
            note: `league-start-at:${settings.leagueStartAt}`
        });
        this.scheduleRunTimerAutoStart();
        this.refreshTrayMenu();
        if (shouldBroadcast) {
            this.broadcastState();
        }
    }

export function runStartRunTimerFromAnchor(this: any, startedAt: any, source: any = 'main.start-run-timer') {
        const now = Date.now();
        const previousStatus = this.config.runTimer.status;
        // A stale Start command from another window must not erase an active run.
        if (previousStatus === 'running' || previousStatus === 'paused') return;
        if (!Number.isFinite(startedAt) || startedAt > now || startedAt < 0) return;
        const archive: SavedRunHistoryEntry | null = previousStatus === 'finished'
            ? this.buildSavedRunHistoryEntry(null, now, true)
            : null;
        const zone = this.currentZone;
        const timedZone = zone.sceneKind === 'gameplay' && zone.guide
            ? { zoneId: zone.guide.id, zone_ru: zone.guide.zone_ru, act: zone.guide.act }
            : zone.areaId && zone.rawZoneName && typeof zone.actHint === 'number'
                ? { zoneId: 'area:' + zone.areaId.toLowerCase(), zone_ru: zone.rawZoneName, act: zone.actHint }
                : undefined;
        const nextTownTimer = { ...DEFAULT_TOWN_TIMER };
        this.config = this.configStore.update({
            ...(archive ? { runHistory: [archive, ...this.config.runHistory.filter((item: SavedRunHistoryEntry) => item.id !== archive.id)] } : {}),
            zoneTimeHistory: [],
            lastRunSummary: null,
            townTimer: nextTownTimer,
            runTimer: {
                status: 'running',
                runId: randomUUID(),
                startedAct: typeof this.getCurrentTimerAct() === 'number' ? this.getCurrentTimerAct() : undefined,
                activityCheckpoint: { at: now, elapsedMs: Math.max(0, now - startedAt), zoneElapsedMs: 0 },
                elapsedMs: Math.max(0, now - startedAt),
                startedAt,
                resumedAt: now,
                pausedAt: null,
                finishedAt: null,
                lastZoneEnteredAt: timedZone ? startedAt : null,
                timedZone,
                zoneEnteredElapsedMs: timedZone ? 0 : undefined,
                currentZoneElapsedMs: 0,
                currentZoneStartedAt: timedZone ? startedAt : null,
                pauseReason: null,
                pauseCount: 0,
                actSplits: []
            }
        });
        this.clearRunTimerStartTimer();
        this.runtime.endgameT15CompletionNotice = null;
        this.emitRunTimerState();
        this.logTimerDiagnostics('timer-start', {
            source,
            previousStatus,
            nextStatus: 'running',
            note: `started-at:${startedAt}`
        });
        this.refreshTrayMenu();
        this.broadcastState();
    }

export function runStartRunTimerNow(this: any) {
        this.startRunTimerFromAnchor(Date.now(), 'main.manual-start');
    }

export function runPauseRunTimer(this: any) {
        const runTimer = this.config.runTimer;
        if (runTimer.status !== 'running' || runTimer.resumedAt === null) {
            return;
        }
        const now = Date.now();
        this.persistRunTimer(this.buildManualPausedRunTimer(now), {
            event: 'timer-pause',
            source: 'main.manual-pause'
        });
        this.refreshTrayMenu();
        this.broadcastState();
    }

export function runResumeRunTimer(this: any) {
        const runTimer = this.config.runTimer;
        if (runTimer.status !== 'paused') {
            return;
        }
        const now = Date.now();
        this.persistRunTimer({
            ...runTimer,
            status: 'running',
            resumedAt: now,
            activityCheckpoint: { at: now, elapsedMs: runTimer.elapsedMs, zoneElapsedMs: runTimer.currentZoneElapsedMs },
            pausedAt: null,
            lastZoneEnteredAt: runTimer.timedZone || (this.currentZone.sceneKind === 'gameplay' && this.currentZone.guide)
                ? now
                : null,
            currentZoneStartedAt: runTimer.timedZone || (this.currentZone.sceneKind === 'gameplay' && this.currentZone.guide)
                ? runTimer.currentZoneStartedAt ?? now
                : runTimer.currentZoneStartedAt,
            pauseReason: null
        }, {
            event: 'timer-resume',
            source: 'main.manual-resume'
        });
        this.refreshTrayMenu();
        this.broadcastState();
    }

export function runResetRunTimer(this: any, save = false) {
        this.resetNewRunDetection();
        const archive: SavedRunHistoryEntry | null = save ? this.buildSavedRunHistoryEntry(null, Date.now(), true) : null;
        const previousStatus = this.config.runTimer.status;
        const shouldClearPastLeagueStart = typeof this.config.runTimerSettings.leagueStartAt === 'number' &&
            this.config.runTimerSettings.leagueStartAt <= Date.now();
        this.config = this.configStore.update({
            ...(archive ? { runHistory: [archive, ...this.config.runHistory.filter((item: SavedRunHistoryEntry) => item.id !== archive.id)] } : {}),
            ignoreExistingLogOnNextStart: true,
            runTimer: {
                ...DEFAULT_RUN_TIMER
            },
            townTimer: {
                ...DEFAULT_TOWN_TIMER
            },
            runTimerSettings: {
                ...this.config.runTimerSettings,
                autoStart: false,
                leagueStartAt: shouldClearPastLeagueStart
                    ? null
                    : this.config.runTimerSettings.leagueStartAt,
                leagueStartTimeLabel: shouldClearPastLeagueStart
                    ? null
                    : this.config.runTimerSettings.leagueStartTimeLabel
            },
            zoneTimeHistory: [],
            lastRunSummary: null
        });
        this.clearRunTimerStartTimer();
        this.runtime.endgameT15CompletionNotice = null;
        this.emitRunTimerState();
        this.logTimerDiagnostics('timer-reset', {
            source: 'main.reset-run-timer',
            previousStatus,
            nextStatus: 'not_started'
        });
        this.refreshTrayMenu();
        this.broadcastState();
    }

/** Restore and archive the outgoing run together. Legacy saves contain only
 * timing data; never attach the outgoing character's rewards to them. */
export function runRestoreSavedRun(this: any, runId: string) {
        if (!this.config.runHistory.some((item: SavedRunHistoryEntry) => item.id === runId)) return;
        this.resetNewRunDetection();
        const entry: SavedRunHistoryEntry | undefined = this.config.runHistory.find((item: SavedRunHistoryEntry) => item.id === runId);
        if (!entry || entry.campaignProfile !== this.config.campaignProfile) return;
        const now = Date.now();
        const outgoing: SavedRunHistoryEntry | null = this.buildSavedRunHistoryEntry(null, now, true);
        const recoveryEntry = outgoing?.id === entry.id ? outgoing : entry;
        const progress = recoveryEntry.recoveryProgress ?? recoveryEntry.progress ?? {
            lastZoneName: null, currentLevel: null, zoneProgress: {}, visitedZones: [],
            campaignBonusProgress: {}, levelRemindersState: DEFAULT_CONFIG.levelRemindersState
        };
        const zoneAlreadyClosed = entry.runTimer.status === 'finished' || !entry.progress;
        const savedGuide = progress.lastZoneName ? this.guideService.matchByZoneName(progress.lastZoneName).guide : null;
        // Older archives can store the previous known area's name rather than
        // the uncharted area. Do not bind a stale guide from another act.
        const lastZoneName = typeof entry.currentAct === 'number' && savedGuide && savedGuide.act !== entry.currentAct
            ? null : progress.lastZoneName;
        this.config = this.configStore.update({
            ...progress,
            lastZoneName,
            ...(outgoing ? { runHistory: [outgoing, ...this.config.runHistory.filter((item: SavedRunHistoryEntry) => item.id !== outgoing.id)] } : {}),
            campaignProfile: entry.campaignProfile,
            ignoreExistingLogOnNextStart: true,
            runTimer: {
                ...entry.runTimer,
                zoneHistoryIncomplete: entry.zoneHistoryIncomplete,
                runId: randomUUID(),
                finishReason: undefined,
                actSplits: getConfirmedActSplits(entry.runTimer, entry.actSplits),
                status: 'paused',
                elapsedMs: entry.totalElapsedMs,
                resumedAt: null,
                pausedAt: now,
                finishedAt: null,
                // Finished entries already contain their last recorded zone.
                currentZoneElapsedMs: zoneAlreadyClosed ? 0 : entry.runTimer.currentZoneElapsedMs,
                currentZoneStartedAt: zoneAlreadyClosed ? null : entry.runTimer.currentZoneStartedAt,
                timedZone: zoneAlreadyClosed ? undefined : entry.runTimer.timedZone,
                zoneEnteredElapsedMs: zoneAlreadyClosed ? undefined : entry.runTimer.zoneEnteredElapsedMs,
                lastZoneEnteredAt: null,
                pauseReason: 'manual'
            },
            zoneTimeHistory: [...entry.zoneTimeHistory],
            townTimer: { ...DEFAULT_TOWN_TIMER },
            lastRunSummary: null
        });
        this.clearRunTimerStartTimer();
        this.checklistHistory.length = 0;
        this.processedCampaignRewardLogLineKeys.clear();
        this.processedCampaignRewardLogLineOrder.length = 0;
        this.clearMissedWarning();
        this.runtime.endgameT15CompletionNotice = null;
        this.runtime.lastCharacter = null;
        this.runtime.lastLevelUpDetectedAt = null;
        this.runtime.lastValidGameplayZoneAt = null;
        this.runtime.lastGameplayGuideId = null;
        this.runtime.lastGameplayZoneRu = null;
        this.runtime.lastGameplayAct = entry.currentAct ?? null;
        this.currentZone = { rawZoneName: null, guide: null, sceneKind: 'unknown', actHint: entry.currentAct ?? null };
        this.zoneMatchExtractor.reset();
        this.guideService.setCampaignProfile(entry.campaignProfile);
        this.syncRuntimeZoneFields(null, null);
        this.restoreLastZoneFromConfig();
        if (this.currentZone.guide && this.currentZone.sceneKind === 'gameplay') {
            this.runtime.lastGameplayGuideId = this.currentZone.guide.id;
            this.runtime.lastGameplayZoneRu = this.currentZone.guide.zone_ru;
            this.runtime.lastGameplayAct = this.currentZone.guide.act;
        }
        this.emitRunTimerState();
        this.refreshTrayMenu();
        this.broadcastState();
    }

export function runFinishRunTimer(this: any, finishReason: NonNullable<RunTimerState['finishReason']> = 'manual', at = Date.now()) {
        const runTimer = this.config.runTimer;
        if (runTimer.status !== 'running' &&
            runTimer.status !== 'paused') {
            return;
        }
        const now = at;
        this.clearRunTimerStartTimer();
        if (this.config.townTimer.isInTown) {
            this.closeTownVisit(now);
        }
        // Prepare the final zone without writing it separately. A failed Finish
        // must not freeze a partial zone record or lose the active timer.
        const zoneTimeHistory = this.recordZoneTimeEntry(this.currentZone.guide, now, false) ?? this.config.zoneTimeHistory;
        const elapsedMs = this.getRunTimerDisplayElapsedMs(now);
        const finalizedActSplits = this.finalizeCurrentActSplit(runTimer, now);
        const nextRunTimer: RunTimerState = {
            ...runTimer,
            status: 'finished',
            finishReason,
            elapsedMs,
            resumedAt: null,
            pausedAt: runTimer.status === 'paused' ? runTimer.pausedAt : now,
            finishedAt: now,
            lastZoneEnteredAt: null,
            currentZoneElapsedMs: this.getCurrentZoneElapsedMs(now),
            pauseReason: null,
            actSplits: finalizedActSplits
        };
        const profile = this.config.campaignProfile;
        const previousPb = this.config.bestRunsByProfile[profile] ?? null;
        const isNewPb = finishReason === 'endgame_t15' && isComparableFinishedRun(nextRunTimer, profile) &&
            (!isComparableBestRun(previousPb, profile) || elapsedMs < previousPb.totalElapsedMs);
        const nextBestRun = isNewPb
            ? {
                totalElapsedMs: elapsedMs,
                finishedAt: now,
                actSplits: [...nextRunTimer.actSplits]
            }
            : previousPb;
        const savedLabelLocale = this.config.appLanguage === 'en' ? 'en-US' : 'ru-RU';
        const savedLabel = finishReason === 'endgame_t15'
            ? `${this.t('route.endgameToT15')} · ${new Date(now).toLocaleString(savedLabelLocale)}`
            : null;
        const archivedRun: SavedRunHistoryEntry | null = this.buildSavedRunHistoryEntry(savedLabel, now, true, nextRunTimer, zoneTimeHistory);
        // Commit final timer, final zone, summary and archive together. Never
        // expose a successful Finish with a missing history entry.
        this.config = this.configStore.update({
            runTimer: nextRunTimer,
            zoneTimeHistory,
            ...(archivedRun ? {
                runHistory: [archivedRun, ...this.config.runHistory.filter((item: SavedRunHistoryEntry) => item.id !== archivedRun.id)]
            } : {}),
            ...(isNewPb ? {
                bestRunsByProfile: { ...this.config.bestRunsByProfile, [profile]: nextBestRun }
            } : {}),
            lastRunSummary: {
                ...this.buildRunSummary(nextRunTimer, elapsedMs, now, zoneTimeHistory),
                isNewPb
            }
        });
        this.emitRunTimerState();
        this.logTimerDiagnostics('timer-finish', {
            source: 'main.finish-run-timer',
            previousStatus: runTimer.status,
            nextStatus: 'finished',
            totalElapsedMs: elapsedMs,
            note: isNewPb ? 'new-pb' : 'finished'
        });
        this.refreshTrayMenu();
        this.broadcastState();
    }

export function runFinalizeCurrentActSplit(this: any, runTimer: any, now: any) {
        const currentAct = this.currentZone.guide?.act ?? this.currentZone.actHint ?? this.runtime.lastGameplayAct ?? null;
        if (!isCampaignStage(currentAct, this.config.campaignProfile)) {
            return [...runTimer.actSplits];
        }
        if (runTimer.actSplits.some((split: any) => split.act === currentAct)) {
            return [...runTimer.actSplits];
        }
        const highestRecordedAct = [...runTimer.actSplits]
            .sort((left: any, right: any) => right.act - left.act)[0]?.act ?? 0;
        if (currentAct < highestRecordedAct) {
            return [...runTimer.actSplits];
        }
        return [
            ...runTimer.actSplits,
            {
                act: currentAct,
                elapsedMs: this.getRunTimerDisplayElapsedMs(now),
                timestamp: now
            }
        ];
    }

export function runTryRecordActSplitByAct(this: any, previousAct: any, nextAct: any, now: any) {
        const runTimer = this.config.runTimer;
        if ((runTimer.status !== 'running' && runTimer.status !== 'paused') ||
            !isCampaignStage(previousAct, this.config.campaignProfile) ||
            !isCampaignStage(nextAct, this.config.campaignProfile) ||
            nextAct !== previousAct + 1 ||
            runTimer.actSplits.some((split: any) => split.act === previousAct)) {
            return null;
        }
        return [
            ...runTimer.actSplits,
            {
                act: previousAct,
                elapsedMs: this.getRunTimerDisplayElapsedMs(now),
                timestamp: now
            }
        ];
    }

export function runRecordActTransitionByHint(this: any, previousAct: any, nextAct: any, now: any) {
        const nextSplits = this.tryRecordActSplitByAct(previousAct, nextAct, now);
        if (!nextSplits) {
            return;
        }
        this.persistRunTimer({
            ...this.config.runTimer,
            actSplits: nextSplits
        }, {
            event: 'timer-act-change',
            source: 'main.act-hint-transition',
            act: nextAct,
            note: `from:${previousAct ?? 'unknown'} to:${nextAct ?? 'unknown'}`
        });
    }

export function runTryRecordActSplit(this: any, previousGuide: any, nextGuide: any, now: any) {
        const runTimer = this.config.runTimer;
        return this.tryRecordActSplitByAct(previousGuide?.act, nextGuide?.act, now);
    }

export function runHandleRunTimerAfterZoneEntered(this: any, previousGuide: any, nextGuide: any, now: any) {
        const runTimer = this.config.runTimer;
        // A finished run is immutable even when the player keeps exploring.
        if (runTimer.status !== 'running' && runTimer.status !== 'paused') return;
        this.recordZoneTimeEntry(previousGuide, now);
        const nextSplits = this.tryRecordActSplit(previousGuide, nextGuide, now);
        const elapsedMs = this.getRunTimerDisplayElapsedMs(now);
        const timedZone = nextGuide ? { zoneId: nextGuide.id, zone_ru: nextGuide.zone_ru, act: nextGuide.act } : undefined;
        const nextRunTimer: RunTimerState = {
            ...runTimer,
            timedZone,
            zoneEnteredElapsedMs: timedZone ? elapsedMs : undefined,
            currentZoneStartedAt: timedZone ? now : null,
            currentZoneElapsedMs: 0,
            lastZoneEnteredAt: timedZone && runTimer.status === 'running' ? now : null,
            actSplits: nextSplits ?? runTimer.actSplits,
            ...(runTimer.status === 'running' ? { activityCheckpoint: { at: now, elapsedMs, zoneElapsedMs: 0 } } : {})
        };
        this.persistRunTimer(nextRunTimer, nextSplits
                ? {
                    event: 'timer-act-change',
                    source: 'main.zone-act-transition',
                    act: nextGuide?.act ?? null,
                    note: previousGuide && nextGuide
                        ? `from:${previousGuide.act}:${previousGuide.zone_ru} to:${nextGuide.act}:${nextGuide.zone_ru}`
                        : 'act-transition'
                }
                : {
                    event: 'timer-zone-change',
                    source: 'main.zone-timer-reset',
                    act: nextGuide?.act ?? null,
                    zoneName: nextGuide?.zone_ru ?? this.currentZone.rawZoneName ?? null,
                    note: previousGuide && nextGuide
                        ? `from:${previousGuide.zone_ru} to:${nextGuide.zone_ru}`
                        : 'zone-timer-reset'
                });
    }

export function runProcessLevelUpFromLogLine(this: any, line: any, source: any) {
        if (source !== 'append') return;
        const parsedLevelUp = parseLevelUp(line);
        if (parsedLevelUp === null) {
            return;
        }
        const level = parsedLevelUp.level;
        const previousLevel = this.config.currentLevel;
        const character = process.platform === 'linux' ? characterEvent(line) : null;
        const changed = previousLevel !== level || character?.name !== this.runtime.lastCharacter?.name;
        this.runtime.lastCharacter = character;
        if (!changed) {
            return;
        }
        this.config = this.configStore.update({
            currentLevel: level
        });
        this.runtime.lastLevelUpDetectedAt = new Date().toISOString();
        const state = this.config.levelRemindersState;
        const reminder = this.guideService.findVendorCheckpointByLevel(level);
        if (!reminder) {
            this.broadcastState();
            return;
        }
        if (state.shown.includes(reminder.id) ||
            state.dismissed.includes(reminder.id)) {
            this.broadcastState();
            return;
        }
        this.config = this.configStore.update({
            levelRemindersState: {
                shown: [...state.shown, reminder.id],
                dismissed: state.dismissed,
                activeLevelReminderId: reminder.id
            }
        });
        this.broadcastState();
    }

export function runRecoverInterruptedTimer(this: any): void {
        const interrupted = this.config.runTimer;
        if (interrupted.status === 'running') {
            const checkpoint = interrupted.activityCheckpoint;
            this.config = this.configStore.update({ runTimer: {
                ...interrupted,
                status: 'paused',
                pausedAt: checkpoint?.at ?? interrupted.resumedAt ?? interrupted.startedAt,
                resumedAt: null,
                lastZoneEnteredAt: null,
                elapsedMs: Math.max(checkpoint?.elapsedMs ?? interrupted.elapsedMs, ...interrupted.actSplits.map((split: RunTimerState['actSplits'][number]) => split.elapsedMs)),
                currentZoneElapsedMs: checkpoint?.zoneElapsedMs ?? interrupted.currentZoneElapsedMs,
                pauseReason: 'manual',
                recoveryUncertain: true
            } });
        }
}

export function runCheckpointRunActivity(this: any, wall = Date.now(), monotonic = performance.now()): void {
        const previous = this.timerClockSample;
        const timer = this.config.runTimer;
        this.timerClockSample = { wall, monotonic };
        if (timer.status !== 'running') return;
        try {
            if (previous && timer.resumedAt !== null && previous.wall >= timer.resumedAt &&
                Math.abs((wall - previous.wall) - (monotonic - previous.monotonic)) > 5_000) {
                const paused = this.buildManualPausedRunTimer(previous.wall);
                this.persistRunTimer({ ...paused, recoveryUncertain: true });
                this.broadcastState();
                return;
            }
            if (wall - (timer.activityCheckpoint?.at ?? timer.resumedAt ?? wall) < 30_000) return;
            this.config = this.configStore.update({ runTimer: {
                ...timer,
                activityCheckpoint: { at: wall, elapsedMs: this.getRunTimerDisplayElapsedMs(wall),
                    zoneElapsedMs: this.getCurrentZoneElapsedMs(wall) }
            } });
        } catch (error) {
            diagnosticWarn('timer', 'Could not checkpoint the current run', { error: String(error) });
        }
    }

export function runStartTimerVisualHeartbeat(this: any) {
        this.stopTimerVisualHeartbeat();
        this.timerVisualHeartbeat = setInterval(() => {
            this.checkpointRunActivity?.();
            const overlayWindow = this.overlayWindow;
            if (!overlayWindow || overlayWindow.isDestroyed() || !overlayWindow.isVisible() ||
                overlayWindow.webContents.isDestroyed()) {
                // Hidden time is not a main-thread stall. The next visible tick
                // starts a new diagnostic interval, with the current wall clock.
                this.lastTimerVisualHeartbeatSentAtMs = null;
                return;
            }
            const now = Date.now();
            if (this.lastTimerVisualHeartbeatSentAtMs !== null) {
                const actualTickMs = Math.max(0, now - this.lastTimerVisualHeartbeatSentAtMs);
                const tickDelayMs = Math.max(0, actualTickMs - TIMER_VISUAL_HEARTBEAT_MS);
                if (tickDelayMs > TIMER_DIAGNOSTICS_TICK_DELAY_THRESHOLD_MS) {
                    this.logTimerDiagnostics('timer-tick-delay', {
                        source: 'main.visual-heartbeat',
                        expectedTickMs: TIMER_VISUAL_HEARTBEAT_MS,
                        actualTickMs,
                        tickDelayMs,
                        note: 'main-thread-stall-symptom'
                    });
                }
            }
            this.lastTimerVisualHeartbeatSentAtMs = now;
            overlayWindow.webContents.send('timer:visual-tick', {
                now
            });
            performanceMonitor.noteSend();
        }, TIMER_VISUAL_HEARTBEAT_MS);
        if (typeof this.timerVisualHeartbeat?.unref === 'function') {
            this.timerVisualHeartbeat.unref();
        }
    }

export function runStopTimerVisualHeartbeat(this: any) {
        if (!this.timerVisualHeartbeat) {
            return;
        }
        clearInterval(this.timerVisualHeartbeat);
        this.timerVisualHeartbeat = null;
        this.lastTimerVisualHeartbeatSentAtMs = null;
    }

export function runEmitRunTimerState(this: any) {
        for (const win of [this.overlayWindow, this.settingsWindow, this.companionWindow, this.infoWindow, this.communityWindow, this.supportWindow]) {
            if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
                win.webContents.send('timer:state-changed', this.config.runTimer);
                performanceMonitor.noteSend();
            }
        }
    }
