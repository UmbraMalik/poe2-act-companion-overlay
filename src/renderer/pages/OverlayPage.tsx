import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from 'react';
import {
  useAppSnapshot,
  type LiveRunTimerTextFrame,
  useLiveRunTimerText,
  useRunTimerState,
  type LiveRunTimerState
} from '../hooks';
import {
  useDocumentTitle,
  useI18n
} from '../useI18n';
import {
  getCampaignXpStatus,
  getCurrentActElapsedMsForAct,
  getRunElapsedMs,
  getSceneDisplayName
} from '../companion-helpers';
import {
  formatDuration,
  getLevelState
} from '../utils';
import {
  getOverlayMinimumSize,
  COLLAPSED_OVERLAY_MINIMUM_HEIGHT
} from '../../shared/overlay-layout';
import {
  shouldStartOverlayDrag
} from '../../shared/overlay-drag';
import {
  getOverlayLockButtonIcon,
  getOverlayLockButtonLabel,
  getResizeGripClassName,
  stopOverlayControlPropagation,
  toggleOverlayMovementLock
} from '../overlay-lock';
import {
  scheduleOverlayRenderCommit,
  type OverlayRenderTask
} from '../render-scheduler';
import {
  reportOverlayRenderDiagnostics
} from '../render-diagnostics';
import {
  getAppThemeClassName
} from '../theme';
import { useOverlayEventFeedback } from '../use-overlay-event-feedback';
import {
  buildOverlayContentPlan
} from '../overlay-display-intent';
import {
  formatSignedPaceDuration,
  getRunPaceSnapshot
} from '../run-pace';
import {
  getCampaignBonusView,
  getGuideView
} from '../../i18n/data';
import {
  translateSystemText
} from '../../i18n/runtime';
import {
  translate
} from '../../i18n/translations';
import {
  getZoneRecognitionView
} from '../log-health';
import {
  FirstRunWizard
} from '../FirstRunWizard';
import {
  UiIcon,
  type UiIconName
} from '../UiIcon';
import type {
  AppLanguage,
  ChecklistItemType,
  RunTimerSettings,
  RunTimerState
} from '../../shared/types';
import { getLeagueReward } from '../../shared/league-rewards';
import { getCampaignActCount } from '../../shared/campaign-profile';
import { LeagueRewardCard } from '../LeagueRewardCard';
import { formatActTitle, formatHotkeyLabel, getOverlayUpcomingReminders, getImportantOverlayLines, getCurrentZoneCampaignBonuses, getOverlaySpeedrunLines, getChecklistItemTone } from './overlay-content';

interface LiveRunTimeTextProps {
  runTimer: RunTimerState;
  settings: RunTimerSettings | null | undefined;
  snapshotNowMs: number | null | undefined;
  componentName: string;
  overlayMode?: string | null;
  zoneName?: string | null;
  act?: number | null;
}

const LiveRunTimeText = memo(function LiveRunTimeText({
  runTimer,
  settings,
  snapshotNowMs,
  componentName,
  overlayMode,
  zoneName,
  act
}: LiveRunTimeTextProps) {
  const textRef = useRef<HTMLSpanElement | null>(null);
  const formatTimerText = useCallback(
    (liveRunTimer: LiveRunTimerState): LiveRunTimerTextFrame => {
      const liveTimer = liveRunTimer.runTimer ?? runTimer;
      const displayedElapsedMs =
        liveTimer.status === 'armed' && liveRunTimer.countdownMs !== null
          ? liveRunTimer.countdownMs
          : liveRunTimer.runElapsedMs;

      return {
        text: formatDuration(displayedElapsedMs),
        displayedElapsedMs
      };
    },
    [runTimer]
  );

  useLiveRunTimerText(
    textRef,
    runTimer,
    settings,
    snapshotNowMs,
    formatTimerText,
    32,
    {
      overlayMode: overlayMode ?? null,
      zoneName: zoneName ?? null,
      act,
      component: componentName
    }
  );

  return <span ref={textRef}>{formatTimerText({
    nowMs: snapshotNowMs ?? Date.now(),
    runTimer,
    runElapsedMs: getRunElapsedMs(runTimer, snapshotNowMs ?? Date.now()),
    countdownMs: null
  }).text}</span>;
});

interface LiveActTimeTextProps {
  runTimer: RunTimerState;
  currentAct: number | null;
  snapshotNowMs: number | null | undefined;
  componentName: string;
  overlayMode?: string | null;
  zoneName?: string | null;
}

const LiveActTimeText = memo(function LiveActTimeText({
  runTimer,
  currentAct,
  snapshotNowMs,
  componentName,
  overlayMode,
  zoneName
}: LiveActTimeTextProps) {
  const textRef = useRef<HTMLSpanElement | null>(null);
  const formatActText = useCallback(
    (liveRunTimer: LiveRunTimerState): LiveRunTimerTextFrame => {
      if (currentAct === null) {
        return {
          text: null,
          displayedElapsedMs: null
        };
      }

      const liveTimer = liveRunTimer.runTimer ?? runTimer;
      const actElapsedMs = getCurrentActElapsedMsForAct(
        liveTimer,
        currentAct,
        liveRunTimer.nowMs
      );

      return {
        text: actElapsedMs === null ? '' : formatDuration(actElapsedMs),
        displayedElapsedMs: actElapsedMs
      };
    },
    [currentAct, runTimer]
  );

  useLiveRunTimerText(
    textRef,
    runTimer,
    null,
    snapshotNowMs,
    formatActText,
    32,
    {
      overlayMode: overlayMode ?? null,
      zoneName: zoneName ?? null,
      act: currentAct,
      component: componentName
    }
  );

  if (currentAct === null) {
    return null;
  }

  return <span ref={textRef}>{formatActText({
    nowMs: snapshotNowMs ?? Date.now(),
    runTimer,
    runElapsedMs: getRunElapsedMs(runTimer, snapshotNowMs ?? Date.now()),
    countdownMs: null
  }).text}</span>;
});

interface LiveTimerMetaProps {
  language: AppLanguage;
  runTimer: RunTimerState;
  settings: RunTimerSettings | null | undefined;
  snapshotNowMs: number | null | undefined;
  overlayMode: string | null | undefined;
  zoneName?: string | null;
  currentAct: number | null;
  currentActLabel: string | null;
}

const TIMER_META_TOTAL_TOKEN = '__POE2_TIMER_TOTAL__';
const TIMER_META_ACT_PART_TOKEN = '__POE2_TIMER_ACT_PART__';

function renderTimerMetaTemplate(
  template: string,
  replacements: Array<{ token: string; node: ReactNode }>
) {
  let parts: ReactNode[] = [template];

  for (const replacement of replacements) {
    const nextParts: ReactNode[] = [];

    for (const part of parts) {
      if (typeof part !== 'string') {
        nextParts.push(part);
        continue;
      }

      const segments = part.split(replacement.token);
      segments.forEach((segment, index) => {
        if (segment) {
          nextParts.push(segment);
        }

        if (index < segments.length - 1) {
          nextParts.push(replacement.node);
        }
      });
    }

    parts = nextParts;
  }

  return parts.map((part, index) => <Fragment key={index}>{part}</Fragment>);
}

const LiveTimerMeta = memo(function LiveTimerMeta({
  language,
  runTimer,
  settings,
  snapshotNowMs,
  overlayMode,
  zoneName,
  currentAct,
  currentActLabel
}: LiveTimerMetaProps) {
  const hasActTime =
    currentAct !== null &&
    getCurrentActElapsedMsForAct(
      runTimer,
      currentAct,
      snapshotNowMs ?? Date.now()
    ) !== null;
  const totalNode = (
    <span className="overlay-status-total">
      <LiveRunTimeText
        runTimer={runTimer}
        settings={settings}
        snapshotNowMs={snapshotNowMs}
        componentName="overlay-run-time-text"
        overlayMode={overlayMode}
        zoneName={zoneName}
        act={currentAct}
      />
    </span>
  );
  const actPartNode = hasActTime ? (
    <>
      {' · '}
      {currentActLabel ?? translate(language, 'overlay.currentZoneFallback')}
      {' '}
      <LiveActTimeText
        runTimer={runTimer}
        currentAct={currentAct}
        snapshotNowMs={snapshotNowMs}
        componentName="overlay-act-time-text"
        overlayMode={overlayMode}
        zoneName={zoneName}
      />
    </>
  ) : null;

  if (runTimer.status === 'armed') {
    return (
      <>
        {renderTimerMetaTemplate(
          translate(language, 'overlay.timerStartIn', {
            duration: TIMER_META_TOTAL_TOKEN
          }),
          [{ token: TIMER_META_TOTAL_TOKEN, node: totalNode }]
        )}
      </>
    );
  }

  if (runTimer.status === 'paused') {
    return (
      <>
        {renderTimerMetaTemplate(
          translate(language, 'overlay.timerPaused', {
            total: TIMER_META_TOTAL_TOKEN,
            actPart: actPartNode ? TIMER_META_ACT_PART_TOKEN : ''
          }),
          [
            { token: TIMER_META_TOTAL_TOKEN, node: totalNode },
            { token: TIMER_META_ACT_PART_TOKEN, node: actPartNode ?? null }
          ]
        )}
      </>
    );
  }

  if (runTimer.status === 'finished') {
    return (
      <>
        {renderTimerMetaTemplate(
          translate(language, 'overlay.timerFinished', {
            total: TIMER_META_TOTAL_TOKEN,
            actPart: actPartNode ? TIMER_META_ACT_PART_TOKEN : ''
          }),
          [
            { token: TIMER_META_TOTAL_TOKEN, node: totalNode },
            { token: TIMER_META_ACT_PART_TOKEN, node: actPartNode ?? null }
          ]
        )}
      </>
    );
  }

  if (runTimer.status === 'running') {
    return (
      <>
        {renderTimerMetaTemplate(
          translate(language, 'overlay.timerRunning', {
            total: TIMER_META_TOTAL_TOKEN,
            actPart: actPartNode ? TIMER_META_ACT_PART_TOKEN : ''
          }),
          [
            { token: TIMER_META_TOTAL_TOKEN, node: totalNode },
            { token: TIMER_META_ACT_PART_TOKEN, node: actPartNode ?? null }
          ]
        )}
      </>
    );
  }

  return translate(language, 'overlay.timerIdle');
});

// Use structured checklist metadata, never localized text or inferred completion.
function getOverlayChecklistIcon(type: ChecklistItemType): UiIconName {
  switch (type) {
    case 'boss': return 'swords';
    case 'permanent_reward':
    case 'passive':
    case 'resistance':
    case 'spirit':
    case 'life':
    case 'mana': return 'diamond';
    case 'reward':
    case 'crafting':
    case 'currency': return 'gift';
    default: return 'compass';
  }
}

const DEFAULT_OVERLAY_MINIMUM_SIZE = getOverlayMinimumSize('full', 'normal', 90);
type AdaptiveOverlayHeightOptions = {
  allowDuringManualResize?: boolean;
  force?: boolean;
  allowBelowMinimum?: boolean;
};

function getRendererViewportWidth(): number {
  return Math.round(
    document.documentElement.clientWidth || window.innerWidth || DEFAULT_OVERLAY_MINIMUM_SIZE.width
  );
}

function getRendererViewportHeight(): number {
  return Math.round(
    document.documentElement.clientHeight || window.innerHeight || DEFAULT_OVERLAY_MINIMUM_SIZE.height
  );
}

export function OverlayPage() {
  const isEmbeddedPreview = new URLSearchParams(window.location.search).get('embeddedPreview') === '1';
  const snapshot = useAppSnapshot({ initialSnapshot: 'overlay' });
  const { t, language } = useI18n(snapshot?.config.appLanguage);
  const syncedRunTimer = useRunTimerState(snapshot?.config.runTimer);
  const resizeStateRef = useRef<{
    startX: number;
    startWidth: number;
    pendingWidth: number | null;
    frame: number | null;
  } | null>(null);
  const overlayDragStateRef = useRef<{
    startMouseScreenX: number;
    startMouseScreenY: number;
    latestMouseScreenX: number;
    latestMouseScreenY: number;
    startWindowX: number | null;
    startWindowY: number | null;
    frame: number | null;
  } | null>(null);
  const overlayModeTransitionTimersRef = useRef<number[]>([]);
  const overlayModeTransitionGenerationRef = useRef(0);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const overlayMovementLockedRef = useRef(false);
  const overlayPageRef = useRef<HTMLElement | null>(null);
  const overlayShellRef = useRef<HTMLElement | null>(null);
  const autoResizeFrameRef = useRef<OverlayRenderTask | null>(null);
  const scheduleAdaptiveOverlayHeightRef = useRef<((options?: AdaptiveOverlayHeightOptions) => void) | null>(null);
  const lastAdaptiveOverlayHeightRequestRef = useRef<{ height: number; viewportWidth: number; viewportHeight: number; allowBelowMinimum: boolean } | null>(null);
  const lastAdaptiveOverlaySuspensionSyncAtRef = useRef(0);
  const adaptiveOverlayHeightSuspendedUntilRef = useRef(0);
  const overlayRenderCountRef = useRef(0);
  const [isOverlayCollapsed, setIsOverlayCollapsed] = useState(false);
  const [dismissedEndgameNoticeAt, setDismissedEndgameNoticeAt] = useState<string | null>(null);
  overlayRenderCountRef.current += 1;
  const isTimerOnlySnapshot = snapshot?.runtime.overlayMode === 'timer_only';
  const autoResizeMinimumHeight = snapshot
    ? isOverlayCollapsed && !isTimerOnlySnapshot
      ? COLLAPSED_OVERLAY_MINIMUM_HEIGHT
      : getOverlayMinimumSize(
          snapshot.runtime.overlayMode,
          snapshot.config.overlayDensity,
          snapshot.config.overlayScale
        ).height
    : DEFAULT_OVERLAY_MINIMUM_SIZE.height;

  useEffect(() => {
    overlayMovementLockedRef.current = Boolean(snapshot?.config.overlayMovementLocked);
  }, [snapshot?.config.overlayMovementLocked]);

  useEffect(() => {
    if (snapshot?.runtime.overlayMode === 'timer_only' && isOverlayCollapsed) {
      setIsOverlayCollapsed(false);
    }
  }, [isOverlayCollapsed, snapshot?.runtime.overlayMode]);

  useEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }

    let previousCount = overlayRenderCountRef.current;
    const intervalId = window.setInterval(() => {
      const currentCount = overlayRenderCountRef.current;
      reportOverlayRenderDiagnostics({
        event: 'overlay-render-frequency',
        source: 'renderer.overlay',
        component: 'OverlayPage',
        renderCommitCount: currentCount - previousCount,
        lastRenderCommittedAtMs: Date.now(),
        note: 'dev-overlay-render-frequency-10s',
        documentHidden: document.hidden,
        visibilityState: document.visibilityState
      });
      previousCount = currentCount;
    }, 10000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const isAdaptiveOverlayHeightSuspended = useCallback(() => (
    Date.now() < adaptiveOverlayHeightSuspendedUntilRef.current
  ), []);

  const suspendAdaptiveOverlayHeight = useCallback((durationMs = 900) => {
    const now = Date.now();
    adaptiveOverlayHeightSuspendedUntilRef.current = Math.max(
      adaptiveOverlayHeightSuspendedUntilRef.current,
      now + durationMs
    );
    if (now - lastAdaptiveOverlaySuspensionSyncAtRef.current > 500) {
      lastAdaptiveOverlaySuspensionSyncAtRef.current = now;
      void window.poe2Overlay?.setOverlayAutoResizeSuspended(true);
    }
  }, []);

  const releaseAdaptiveOverlayHeightSuspension = useCallback((durationMs = 500) => {
    const now = Date.now();
    adaptiveOverlayHeightSuspendedUntilRef.current = Math.max(
      adaptiveOverlayHeightSuspendedUntilRef.current,
      now + durationMs
    );
    lastAdaptiveOverlaySuspensionSyncAtRef.current = now;
    void window.poe2Overlay?.setOverlayAutoResizeSuspended(false);
  }, []);

  const clearOverlayModeTransitionTimers = useCallback(() => {
    overlayModeTransitionTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    overlayModeTransitionTimersRef.current = [];
  }, []);

  useEffect(() => () => {
    overlayModeTransitionGenerationRef.current++;
    clearOverlayModeTransitionTimers();
  }, [clearOverlayModeTransitionTimers]);

  const scheduleAdaptiveOverlayHeight = useCallback((options?: AdaptiveOverlayHeightOptions) => {
    // The settings iframe is not an Electron overlay window. Never send
    // native window-resize requests from its demonstration content.
    if (isEmbeddedPreview) return;
    const allowDuringManualResize = Boolean(options?.allowDuringManualResize);
    const force = Boolean(options?.force);
    const allowBelowMinimum = !isTimerOnlySnapshot && Boolean(options?.allowBelowMinimum ?? isOverlayCollapsed);

    if (autoResizeFrameRef.current !== null) {
      // A routine observer notification must not cancel the explicit post-resize fit.
      if (!force && !allowDuringManualResize) return;
      autoResizeFrameRef.current.cancel();
    }

    autoResizeFrameRef.current = scheduleOverlayRenderCommit({
      source: 'adaptive-overlay-height',
      fallbackMs: 16,
      commit: () => {
        autoResizeFrameRef.current = null;

      const page = overlayPageRef.current;
      const shell = overlayShellRef.current;
      const api = window.poe2Overlay;

      if (
        !page ||
        !shell ||
        !api ||
        overlayDragStateRef.current ||
        (!force && isAdaptiveOverlayHeightSuspended()) ||
        (resizeStateRef.current && !allowDuringManualResize)
      ) {
        return;
      }

      const pageStyle = window.getComputedStyle(page);
      const shellStyle = window.getComputedStyle(shell);
      const dragStrip = page.querySelector<HTMLElement>('.window-drag-strip');
      const pagePaddingY =
        (Number.parseFloat(pageStyle.paddingTop) || 0) +
        (Number.parseFloat(pageStyle.paddingBottom) || 0);
      const shellPaddingBottom = Number.parseFloat(shellStyle.paddingBottom) || 0;
      const shellBorderY =
        (Number.parseFloat(shellStyle.borderTopWidth) || 0) +
        (Number.parseFloat(shellStyle.borderBottomWidth) || 0);
      const contentBottom = Array.from(shell.children).reduce<number>((max, child) => {
        if (!(child instanceof HTMLElement) || child.classList.contains('resize-grip') || child.classList.contains('overlay-orbit-layer')) {
          return max;
        }

        return Math.max(max, child.offsetTop + child.offsetHeight);
      }, 0);
      const dragStripHeight = dragStrip?.getBoundingClientRect().height ?? 0;
      const contentHeight = Math.max(shell.scrollHeight, contentBottom + shellPaddingBottom);
      // The one-line bar must fit its visible shell, not its previous native
      // viewport or overflow from decorative effects.
      const desiredHeight = allowBelowMinimum
        ? Math.ceil(shell.getBoundingClientRect().bottom + (Number.parseFloat(pageStyle.paddingBottom) || 0))
        : Math.ceil(
            pagePaddingY +
              dragStripHeight +
              contentHeight +
              shellBorderY +
              2
          );
      const nextHeight = Math.max(autoResizeMinimumHeight, desiredHeight);
      const currentHeight = getRendererViewportHeight();
      const viewportWidth = getRendererViewportWidth();

      // Never suppress small growth: that can hide the footer or bottom border.
      // Keep shrink hysteresis for expanded layouts only; the collapsed bar is fixed by its visible shell.
      if (currentHeight === nextHeight || (!force && !allowBelowMinimum && currentHeight > nextHeight && currentHeight - nextHeight < 8)) {
        lastAdaptiveOverlayHeightRequestRef.current = null;
        return;
      }

      const lastRequest = lastAdaptiveOverlayHeightRequestRef.current;
      if (
        !force &&
        lastRequest?.height === nextHeight &&
        lastRequest.viewportWidth === viewportWidth &&
        lastRequest.viewportHeight === currentHeight &&
        lastRequest.allowBelowMinimum === allowBelowMinimum
      ) {
        return;
      }
      lastAdaptiveOverlayHeightRequestRef.current = { height: nextHeight, viewportWidth, viewportHeight: currentHeight, allowBelowMinimum };

      // Keep width as the main-process source of truth so adaptive height never widens
      // the overlay while the user is only moving it.
      void api.resizeOverlayHeight(nextHeight, { force, allowBelowMinimum }).catch(() => false);
      }
    });
  }, [autoResizeMinimumHeight, isAdaptiveOverlayHeightSuspended, isOverlayCollapsed, isTimerOnlySnapshot, isEmbeddedPreview]);
  scheduleAdaptiveOverlayHeightRef.current = scheduleAdaptiveOverlayHeight;

  useEffect(() => {
    const page = overlayPageRef.current;
    const shell = overlayShellRef.current;

    if (!page || !shell) {
      return;
    }

    const observer = new ResizeObserver(() => {
      scheduleAdaptiveOverlayHeight();
    });

    observer.observe(shell); observer.observe(page);
    scheduleAdaptiveOverlayHeight();
    let previousViewportWidth = getRendererViewportWidth();
    const handleWindowResize = () => {
      const width = getRendererViewportWidth();
      const widthChanged = width !== previousViewportWidth;
      previousViewportWidth = width;
      scheduleAdaptiveOverlayHeight(widthChanged ? { force: true, allowDuringManualResize: true } : undefined);
    };
    window.addEventListener('resize', handleWindowResize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleWindowResize);

      if (autoResizeFrameRef.current !== null) {
        autoResizeFrameRef.current.cancel();
        autoResizeFrameRef.current = null;
      }
    };
  }, [
    scheduleAdaptiveOverlayHeight,
    language,
    snapshot?.runtime.overlayMode,
    snapshot?.currentGuideEntry?.id,
    snapshot?.currentGuideEntry?.checklist?.length,
    snapshot?.config.overlayScale,
    snapshot?.config.overlayTextSize,
    snapshot?.config.overlayDensity,
    snapshot?.config.overlayVisibleSections.nearby,
    snapshot?.config.overlayVisibleSections.zoneInfo,
    snapshot?.config.overlayVisibleSections.zoneBonuses,
    snapshot?.config.overlayVisibleSections.league,
    snapshot?.config.overlayVisibleSections.next,
    snapshot?.config.overlayVisibleSections.skip,
    snapshot?.config.overlayVisibleSections.speedrun,
    snapshot?.config.overlayVisibleSections.important,
    isOverlayCollapsed,
    snapshot?.config.mainOverlaySettings.showOverlaySkip,
    snapshot?.config.mainOverlaySettings.showOverlayCriticalImportant,
    snapshot?.config.mainOverlaySettings.showOverlayBossTip,
    snapshot?.config.mainOverlaySettings.showOverlayVendorReminder,
    snapshot?.config.mainOverlaySettings.showOverlayXpStatus,
    snapshot?.config.mainOverlaySettings.showOverlayPowerSpike,
    snapshot?.runtime.endgameT15CompletionNotice?.completedAt
  ]);

  // Locale and scale changes can reflow text without changing the zone.
  // Invalidate the old request and fit the newly rendered layout.
  useEffect(() => {
    lastAdaptiveOverlayHeightRequestRef.current = null;
    scheduleAdaptiveOverlayHeight({ force: true, allowDuringManualResize: true });
  }, [language, snapshot?.config.overlayScale, snapshot?.config.overlayTextSize, scheduleAdaptiveOverlayHeight]);

  useEffect(() => () => {
    dragCleanupRef.current?.();
    resizeCleanupRef.current?.();
  }, []);

  const beginOverlayDrag = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const api = window.poe2Overlay;

    if (
      overlayMovementLockedRef.current || overlayDragStateRef.current || resizeStateRef.current ||
      !api?.getOverlayBounds ||
      !api?.setOverlayPosition ||
      !shouldStartOverlayDrag(event.target, {
        button: event.button
      })
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    suspendAdaptiveOverlayHeight(1200);
    void api.setOverlayDragActive?.(true);

    const dragElement = event.currentTarget;
    const pointerId = event.pointerId;

    try {
      dragElement.setPointerCapture(pointerId);
    } catch {
      // Pointer capture is a best-effort helper; window-level listeners below are the fallback.
    }

    overlayDragStateRef.current = {
      startMouseScreenX: event.screenX,
      startMouseScreenY: event.screenY,
      latestMouseScreenX: event.screenX,
      latestMouseScreenY: event.screenY,
      startWindowX: null,
      startWindowY: null,
      frame: null
    };

    const dragSession = overlayDragStateRef.current;
    const flushAbsoluteMove = () => {
      const state = overlayDragStateRef.current;
      if (!state || state.startWindowX === null || state.startWindowY === null) {
        return;
      }

      state.frame = null;
      const nextX = state.startWindowX + (state.latestMouseScreenX - state.startMouseScreenX);
      const nextY = state.startWindowY + (state.latestMouseScreenY - state.startMouseScreenY);
      suspendAdaptiveOverlayHeight(1200);
      void api.setOverlayPosition(nextX, nextY);
    };

    const scheduleMove = () => {
      const state = overlayDragStateRef.current;
      if (
        !state ||
        state.frame !== null ||
        state.startWindowX === null ||
        state.startWindowY === null
      ) {
        return;
      }

      state.frame = window.requestAnimationFrame(flushAbsoluteMove);
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const state = overlayDragStateRef.current;
      if (!state) {
        return;
      }

      moveEvent.preventDefault();
      moveEvent.stopPropagation();

      if (
        moveEvent.screenX === state.latestMouseScreenX &&
        moveEvent.screenY === state.latestMouseScreenY
      ) {
        return;
      }

      suspendAdaptiveOverlayHeight(1200);
      state.latestMouseScreenX = moveEvent.screenX;
      state.latestMouseScreenY = moveEvent.screenY;
      scheduleMove();
    };

    const stopOverlayDrag = () => {
      if (overlayDragStateRef.current !== dragSession) return;
      dragCleanupRef.current = null;
      const state = overlayDragStateRef.current;

      if (state && state.frame !== null) {
        window.cancelAnimationFrame(state.frame);
        flushAbsoluteMove();
      }

      try {
        dragElement.releasePointerCapture(pointerId);
      } catch {
        // Pointer capture may already be released if the window lost pointer focus.
      }

      overlayDragStateRef.current = null;
      void api.setOverlayDragActive?.(false);
      releaseAdaptiveOverlayHeightSuspension(500);
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerup', stopOverlayDrag, true);
      window.removeEventListener('pointercancel', stopOverlayDrag, true);
      window.removeEventListener('blur', stopOverlayDrag, true);
      document.body.classList.remove('overlay-window-dragging');
    };

    dragCleanupRef.current = stopOverlayDrag;
    document.body.classList.add('overlay-window-dragging');
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', stopOverlayDrag, true);
    window.addEventListener('pointercancel', stopOverlayDrag, true);
    window.addEventListener('blur', stopOverlayDrag, true);
    void api.getOverlayBounds()
      .then((bounds) => {
        const state = overlayDragStateRef.current;

        if (!state || state !== dragSession) {
          return;
        }

        if (!bounds) {
          stopOverlayDrag();
          return;
        }

        state.startWindowX = bounds.x;
        state.startWindowY = bounds.y;
        scheduleMove();
      })
      .catch(() => {
        if (overlayDragStateRef.current === dragSession) stopOverlayDrag();
      });
  }, [releaseAdaptiveOverlayHeightSuspension, suspendAdaptiveOverlayHeight]);

  const overlayDerived = useMemo(() => {
    if (!snapshot) {
      return null;
    }

    const { config, currentGuideEntry, currentZone, runtime } = snapshot;
    const guide = currentGuideEntry;
    const guideView = getGuideView(guide, language, config.gameNamesLanguage);
    const guideChecklist = (guideView?.checklist ?? []).filter((item) => item.displayInOverlay !== false);
    const sceneName = getSceneDisplayName(snapshot, language, config.gameNamesLanguage);
    const levelState = getLevelState(snapshot);
    const xpGapStatus = config.mainOverlaySettings.showOverlayXpStatus ? getCampaignXpStatus(snapshot, language) : null;
    const currentActTimerAct =
      typeof currentZone.actHint === 'number'
        ? currentZone.actHint
        : guide && typeof guide.act === 'number'
          ? guide.act
          : runtime.lastGameplayAct ?? null;
    const currentActTimerLabel =
      currentActTimerAct !== null
        ? formatActTitle(currentActTimerAct, language, config.campaignProfile)
        : null;
    const importantLines = getImportantOverlayLines(snapshot, language);
    const zoneBonusItems = getCurrentZoneCampaignBonuses(snapshot);
    const upcomingOverlayReminders = getOverlayUpcomingReminders(snapshot, language);
    const overlayContentPlan = buildOverlayContentPlan({
      config,
      runtimeOverlayMode: runtime.overlayMode
    });
    const visibleSections = overlayContentPlan.visibleSections;
    const leagueReward = getLeagueReward(config.campaignProfile, visibleSections.league, guide, currentZone, language);
    const skipLines =
      visibleSections.skip && guide
        ? (guideView?.skip ?? []).slice(0, 3)
        : [];
    const speedrunLines = visibleSections.speedrun ? getOverlaySpeedrunLines(guide, language, config.gameNamesLanguage) : [];
    const actTitle = formatActTitle(currentZone.actHint ?? guide?.act ?? null, language, config.campaignProfile);
    const overlayTitle = guide ? `${actTitle} · ${sceneName}` : sceneName;
    const overlayActLabel = guide
      ? actTitle
      : currentZone.actHint
        ? formatActTitle(currentZone.actHint, language, config.campaignProfile)
        : translate(language, 'overlay.currentZoneFallback');

    return {
      guide,
      guideView,
      guideChecklist,
      levelState,
      xpGapStatus,
      currentActTimerAct,
      currentActTimerLabel,
      importantLines,
      zoneBonusItems,
      leagueReward,
      upcomingOverlayReminders,
      visibleSections,
      overlayContentPlan,
      skipLines,
      speedrunLines,
      overlayTitle,
      overlayZoneName: sceneName,
      overlayActLabel
    };
  }, [snapshot, language]);

  const liveEventFeedback = useOverlayEventFeedback(snapshot, overlayDerived, isEmbeddedPreview);
  const demoEvent = isEmbeddedPreview ? new URLSearchParams(window.location.search).get('previewEvent') : null;
  // The settings iframe uses its own demo snapshot; never replay or mutate live progress.
  const eventFeedback: typeof liveEventFeedback = demoEvent ? {
    bonus: demoEvent === 'bonus' ? 1 : 0,
    bonusIds: [],
    record: demoEvent === 'record' ? 1 : 0,
    xp: demoEvent === 'xp' ? 1 : 0,
    reminders: demoEvent === 'reminder' && overlayDerived?.upcomingOverlayReminders[0]
      ? { [overlayDerived.upcomingOverlayReminders[0].id]: 1 } : {}
  } : liveEventFeedback;
  useDocumentTitle(t('titles.overlay'));

  if (!snapshot || !overlayDerived) {
    return <div className="overlay-shell loading-shell">{t('common.loading')}</div>;
  }

  const { config, currentZone, runtime } = snapshot;
  const displayRunTimer = syncedRunTimer ?? config.runTimer;
  const endgameT15CompletionNotice = runtime.endgameT15CompletionNotice;
  const showEndgameT15CompletionNotice = Boolean(endgameT15CompletionNotice) &&
    dismissedEndgameNoticeAt !== endgameT15CompletionNotice?.completedAt &&
    displayRunTimer.status === 'finished';
  const endgameT15CompletionDuration = formatDuration(
    endgameT15CompletionNotice?.totalElapsedMs ?? config.lastRunSummary?.totalElapsedMs ?? displayRunTimer.elapsedMs
  );
  const {
    guide,
    guideView,
    guideChecklist,
    levelState,
    xpGapStatus,
    currentActTimerAct,
    currentActTimerLabel,
    importantLines,
    zoneBonusItems,
    leagueReward,
    upcomingOverlayReminders,
    visibleSections,
    overlayContentPlan,
    skipLines,
    speedrunLines,
    overlayTitle,
    overlayZoneName,
    overlayActLabel
  } = overlayDerived;
  const isTimerOnlyMode = runtime.overlayMode === 'timer_only';
  const isCompactOverlay = config.overlayDensity === 'compact';
  const overlayFxClass = config.overlayEffectsEnabled ? `fx-${config.visualFxIntensity}` : 'fx-off';
  const overlayThemeClass = getAppThemeClassName(config.theme);
  const visualAct = currentZone.actHint ?? guide?.act ?? null;
  const overlayActAccent = typeof visualAct === 'number' && visualAct >= 1 && visualAct <= getCampaignActCount(config.campaignProfile)
      ? String(visualAct)
      : undefined;
  const overlayDebugClass = import.meta.env.DEV && config.overlayDebugLayoutEnabled ? ' debug-layout' : '';
  const overlayLockClass = config.overlayMovementLocked ? ' is-overlay-locked' : '';
  const maxVisibleChecklistItems = isCompactOverlay ? 3 : overlayContentPlan.maxChecklistItems;
  const visibleChecklist = maxVisibleChecklistItems === null ? guideChecklist : guideChecklist.slice(0, maxVisibleChecklistItems);
  const hiddenChecklistCount = Math.max(0, guideChecklist.length - visibleChecklist.length);
  const hasLogConnection = runtime.logWatcherStatus === 'ready' || Boolean(runtime.watchedLogPath);
  const hasNamedUnknownZone =
    !guide &&
    Boolean(currentZone.rawZoneName) &&
    (
      currentZone.sceneKind === 'unknown' ||
      currentZone.sceneKind === 'gameplay' ||
      currentZone.sceneKind === 'town'
    );
  const shouldShowNoGuideForZone = hasLogConnection && hasNamedUnknownZone;
  const zoneRecognition = getZoneRecognitionView(snapshot, language, runtime.timerNowMs);
  const openCompanionHotkey = formatHotkeyLabel(config.hotkeys.openCompanion, 'F9');
  const timerOnlyShowsCountdown =
    displayRunTimer.status === 'armed' &&
    typeof config.runTimerSettings.leagueStartAt === 'number';
  // Use the same pace computation as the detailed panel; never manufacture
  // a delta if no comparable visited checkpoint exists in the run history.
  const ghostPace = getRunPaceSnapshot({
    runHistory: config.runHistory,
    campaignProfile: config.campaignProfile,
    mixedCampaignProfiles: displayRunTimer.mixedCampaignProfiles,
    currentRunStartedAt: displayRunTimer.startedAt,
    currentZoneEntryElapsedMs: guide?.id === displayRunTimer.timedZone?.zoneId
      ? displayRunTimer.zoneEnteredElapsedMs : undefined,
    currentActStartElapsedMs: currentActTimerAct === 1 ? 0 : displayRunTimer.actSplits.find(split =>
      currentActTimerAct !== null && split.act === currentActTimerAct - 1)?.elapsedMs,
    recoveryUncertain: displayRunTimer.recoveryUncertain,
    zoneId: guide?.id ?? null,
    currentRunElapsedMs: getRunElapsedMs(displayRunTimer, runtime.timerNowMs),
    currentAct: currentActTimerAct,
    currentActElapsedMs: currentActTimerAct === null ? null
      : getCurrentActElapsedMsForAct(displayRunTimer, currentActTimerAct, runtime.timerNowMs),
    targetRunTimeMs: config.runTimerSettings.targetRunTimeMs,
    timerStatus: displayRunTimer.status
  });
  const minimumSize = getOverlayMinimumSize(
    runtime.overlayMode,
    config.overlayDensity,
    config.overlayScale
  );

  const scheduleOverlayModeSettledResize = (allowBelowMinimum = false) => {
    const settleTimer = window.setTimeout(() => {
      overlayModeTransitionTimersRef.current = overlayModeTransitionTimersRef.current.filter(timer => timer !== settleTimer);
      scheduleAdaptiveOverlayHeightRef.current?.({ force: true, allowBelowMinimum });
      releaseAdaptiveOverlayHeightSuspension(180);
    }, 48);
    overlayModeTransitionTimersRef.current.push(settleTimer);
  };

  const runOverlayModeTransition = (
    commit: () => Promise<unknown> | unknown,
    options?: { allowBelowMinimum?: boolean }
  ) => {
    const allowBelowMinimum = Boolean(options?.allowBelowMinimum);
    clearOverlayModeTransitionTimers();
    suspendAdaptiveOverlayHeight(320);

    const generation = ++overlayModeTransitionGenerationRef.current;
    void Promise.resolve().then(commit)
      .then(() => { if (generation === overlayModeTransitionGenerationRef.current) scheduleOverlayModeSettledResize(allowBelowMinimum); })
      .catch(() => { if (generation === overlayModeTransitionGenerationRef.current) releaseAdaptiveOverlayHeightSuspension(180); });
  };

  const toggleTimerOnlyMode = () => {
    // Commit immediately, then measure the new layout once after React has
    // painted it. Avoid outer-shell animation and repeated native resizes.
    runOverlayModeTransition(
      () => window.poe2Overlay?.toggleOverlayMode()
    );
  };

  const beginResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();

    if (overlayMovementLockedRef.current || resizeStateRef.current || overlayDragStateRef.current || event.button !== 0) {
      return;
    }

    resizeStateRef.current = {
      startX: event.screenX,
      startWidth: getRendererViewportWidth(),
      pendingWidth: null,
      frame: null
    };

    const fitAfterWidth = () => {
      // Read the latest scale/mode from the current render, not the pointer-down closure.
      scheduleAdaptiveOverlayHeightRef.current?.({ force: true, allowDuringManualResize: true });
    };
    const flushWidth = () => {
      const state = resizeStateRef.current;
      const api = window.poe2Overlay;
      if (!state || !api || state.pendingWidth === null) return;
      const nextWidth = state.pendingWidth;
      state.pendingWidth = null;
      state.frame = null;
      // Preserve the authoritative native height. Do not send a stale viewport
      // height back to main while the previous auto-fit is still being applied.
      void api.resizeOverlay(nextWidth).then(fitAfterWidth, fitAfterWidth);
    };

    const handleMove = (moveEvent: PointerEvent) => {
      const state = resizeStateRef.current;
      if (!state || !window.poe2Overlay) {
        return;
      }

      state.pendingWidth = Math.max(minimumSize.width, state.startWidth + moveEvent.screenX - state.startX);
      if (state.frame === null) state.frame = requestAnimationFrame(flushWidth);
    };

    const stopResize = () => {
      resizeCleanupRef.current = null;
      const state = resizeStateRef.current;
      if (state && state.frame !== null) {
        cancelAnimationFrame(state.frame);
        flushWidth();
      }

      resizeStateRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('pointercancel', stopResize);
      window.removeEventListener('blur', stopResize);

      // Also fit if no width IPC was necessary. Do not let a stale suspension
      // or an identical earlier requested height leave the frame clipped.
      fitAfterWidth();
    };

    resizeCleanupRef.current = stopResize;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('pointercancel', stopResize);
    window.addEventListener('blur', stopResize);
  };

  const timerOnlyPrimaryLabel =
    timerOnlyShowsCountdown ? t('overlay.timerOnlyCountdownLabel') : t('companion.totalTime');
  // Keep the route-level recommendation independent of the actual XP gap.
  // Explain unavailable XP data in combat areas; towns still have no XP status.
  const eventGlow = (
    <>
      {eventFeedback.bonus > 0 && <span key={`bonus-${eventFeedback.bonus}`} className="overlay-event-glow is-bonus" aria-hidden="true" />}
      {eventFeedback.record > 0 && <span key={`record-${eventFeedback.record}`} className="overlay-event-glow is-record" aria-hidden="true" />}
    </>
  );
  const overlayLevelStatus = (
    <div className="overlay-status-level-row">
      {snapshot.runtime.lastCharacter && snapshot.runtime.lastCharacter.level === config.currentLevel && (
        <span style={{flexBasis: '100%', color: '#e0c593', overflowWrap: 'anywhere'}}
          title={(language === 'ru' ? 'Последнее повышение уровня в журнале — ' : 'Last level-up in the log — ') + snapshot.runtime.lastCharacter.time}>
          {snapshot.runtime.lastCharacter.name} · {snapshot.runtime.lastCharacter.profession}
        </span>
      )}
      <span className={`overlay-status-level is-${levelState.state}`}>
        {t('common.level')} {config.currentLevel ?? '?'} · {t('common.recommended')}: {guideView?.recommendedLevelLabel ?? t('common.notAvailable')} · {levelState.label}
      </span>
      {xpGapStatus && (
        <span className={`overlay-status-xp ${xpGapStatus.penalty === null ? 'is-unknown' : xpGapStatus.penalty ? 'is-penalty' : 'is-safe'}`} title={xpGapStatus.longLabel}>
          {xpGapStatus.shortLabel}
          {xpGapStatus.penalty && eventFeedback.xp > 0 && <span key={eventFeedback.xp} className="overlay-event-glow is-xp" aria-hidden="true" />}
        </span>
      )}
    </div>
  );
  const timerPrimaryIcon: UiIconName = displayRunTimer.status === 'running' ? 'pause' : 'play';
  const timerPrimaryTone = displayRunTimer.status === 'running' ? 'pause' : 'start';
  const timerPrimaryTitle =
    displayRunTimer.status === 'running'
      ? t('overlay.pauseTimer')
      : displayRunTimer.status === 'paused'
        ? t('overlay.resumeTimer')
        : t('overlay.startTimer');
  const handleTimerPrimaryAction = () => {
    if (displayRunTimer.status === 'running') {
      void window.poe2Overlay?.pauseRunTimer();
      return;
    }

    if (displayRunTimer.status === 'paused') {
      void window.poe2Overlay?.resumeRunTimer();
      return;
    }

    void window.poe2Overlay?.startRunTimer();
  };
  const handleCompactOverlayToggle = () => {
    const api = window.poe2Overlay;
    if (!api) {
      return;
    }

    runOverlayModeTransition(
      () => api.updateSettings({
        overlayDensity: isCompactOverlay ? 'normal' : 'compact'
      })
    );
  };

  const handleTimerOnlyExpand = () => {
    const api = window.poe2Overlay;
    if (!api) {
      return;
    }

    // Use the same single-path transition as the hotkey/footer toggle. The main
    // process also restores normal density when leaving timer-only mode, so this
    // avoids the old three-step sequence: resize -> density update -> mode update.
    runOverlayModeTransition(() => api.toggleOverlayMode());
  };

  const handleOverlayCollapsedToggle = (event: ReactMouseEvent<HTMLButtonElement>) => {
    stopOverlayControlPropagation(event);
    runOverlayModeTransition(
      () => setIsOverlayCollapsed((value) => !value),
      { allowBelowMinimum: !isOverlayCollapsed }
    );
  };

  const handleLanguageChange = (nextLanguage: AppLanguage) => {
    if (nextLanguage === language) {
      return;
    }

    void window.poe2Overlay?.updateSettings({
      appLanguage: nextLanguage
    });
  };

  const handleLanguageToggle = () => {
    handleLanguageChange(language === 'en' ? 'ru' : 'en');
  };

  const handleToggleSettings = () => {
    void window.poe2Overlay?.toggleSettings();
  };
  const handleToggleCompanion = () => {
    void window.poe2Overlay?.toggleCompanionPanel();
  };
  const handleCloseOverlay = (event: ReactMouseEvent<HTMLButtonElement>) => {
    stopOverlayControlPropagation(event);
    void window.poe2Overlay?.closeOverlay();
  };
  const handleOverlayMovementLockToggle = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const api = window.poe2Overlay;
    if (!api) {
      stopOverlayControlPropagation(event);
      return;
    }

    void toggleOverlayMovementLock(event, api, config.overlayMovementLocked);
  };
  const overlayLockButtonLabel = getOverlayLockButtonLabel(config.overlayMovementLocked, language);
  const overlayLockButton = (
    <button
      className={`overlay-icon-button overlay-lock-icon-button no-drag${config.overlayMovementLocked ? ' is-locked' : ''}`}
      type="button"
      title={overlayLockButtonLabel}
      aria-label={overlayLockButtonLabel}
      aria-pressed={config.overlayMovementLocked}
      onPointerDown={stopOverlayControlPropagation}
      onMouseDown={stopOverlayControlPropagation}
      onClick={handleOverlayMovementLockToggle}
    >
      <UiIcon
        name={getOverlayLockButtonIcon(config.overlayMovementLocked)}
        className={`overlay-icon-glyph overlay-icon-glyph-lock${config.overlayMovementLocked ? ' is-locked' : ' is-unlocked'}`}
      />
    </button>
  );
  const overlayOpenCompanionButton = (
    <button
      className="overlay-icon-button overlay-companion-icon-button no-drag"
      type="button"
      title={t('overlay.openCompanion', { hotkey: openCompanionHotkey })}
      aria-label={t('overlay.openCompanion', { hotkey: openCompanionHotkey })}
      onClick={handleToggleCompanion}
    >
      <UiIcon name="panel" className="overlay-icon-glyph overlay-icon-glyph-menu" />
    </button>
  );
  const overlayOpenSettingsButton = (
    <button
      className="overlay-icon-button overlay-settings-icon-button no-drag"
      type="button"
      title={t('overlay.openSettings')}
      aria-label={t('overlay.openSettings')}
      onClick={handleToggleSettings}
    >
      <UiIcon name="settings" className="overlay-icon-glyph overlay-icon-glyph-settings" />
    </button>
  );
  const overlayCloseButton = (
    <button
      className="overlay-icon-button overlay-close-button no-drag"
      type="button"
      title={t('overlay.closeWindow')}
      aria-label={t('overlay.closeWindow')}
      onPointerDown={stopOverlayControlPropagation}
      onMouseDown={stopOverlayControlPropagation}
      onClick={handleCloseOverlay}
    >
      <UiIcon name="close" className="overlay-icon-glyph overlay-icon-glyph-close" />
    </button>
  );
  const overlayCollapseButton = (
    <button
      className={`overlay-icon-button overlay-collapse-icon-button no-drag${isOverlayCollapsed ? ' is-collapsed' : ''}`}
      type="button"
      title={t(isOverlayCollapsed ? 'overlay.expandPanel' : 'overlay.collapsePanel')}
      aria-label={t(isOverlayCollapsed ? 'overlay.expandPanel' : 'overlay.collapsePanel')}
      aria-expanded={!isOverlayCollapsed}
      onPointerDown={stopOverlayControlPropagation}
      onMouseDown={stopOverlayControlPropagation}
      onClick={handleOverlayCollapsedToggle}
    >
      <UiIcon
        name={isOverlayCollapsed ? 'chevron-down' : 'chevron-up'}
        className="overlay-icon-glyph overlay-icon-glyph-collapse"
      />
    </button>
  );
  const overlayLanguageToggle = (
    <div
      className={`overlay-language-toggle is-${language} no-drag`}
      role="group"
      aria-label={t('overlay.languageToggle')}
      data-language={language}
      onPointerDown={stopOverlayControlPropagation}
      onMouseDown={stopOverlayControlPropagation}
    >
      <button
        className="overlay-language-toggle-hitarea"
        type="button"
        title={t(language === 'ru' ? 'overlay.switchToEnglish' : 'overlay.switchToRussian')}
        aria-label={t(language === 'ru' ? 'overlay.switchToEnglish' : 'overlay.switchToRussian')}
        onClick={handleLanguageToggle}
      >
        <span className="overlay-language-toggle-indicator" aria-hidden="true" />
        <span
          className={`overlay-language-option${language === 'ru' ? ' is-active' : ''}`}
          aria-hidden="true"
        >
          RU
        </span>
        <span
          className={`overlay-language-option${language === 'en' ? ' is-active' : ''}`}
          aria-hidden="true"
        >
          EN
        </span>
      </button>
    </div>
  );
  const timerPrimaryButton = (
    <button
      className={`overlay-timer-control overlay-timer-icon-control overlay-timer-control-${timerPrimaryTone} no-drag`}
      type="button"
      title={timerPrimaryTitle}
      aria-label={timerPrimaryTitle}
      onClick={handleTimerPrimaryAction}
    >
      <UiIcon name={timerPrimaryIcon} className="timer-button-icon" />
    </button>
  );
  const overlayQuickActions = (
    <div className="overlay-quick-actions no-drag" aria-label={t('overlay.quickActions')}>
      {!isTimerOnlyMode && timerPrimaryButton}
      {overlayLanguageToggle}
      {!isTimerOnlyMode && overlayCollapseButton}
      {overlayLockButton}
      {overlayOpenCompanionButton}
      {overlayOpenSettingsButton}
      {overlayCloseButton}
    </div>
  );
  const overlayNoGuideBlock = (
    <div className="overlay-onboarding-card overlay-no-guide-card">
      <p className="overlay-onboarding-title">{zoneRecognition.noGuideTitle}</p>
      <p className="overlay-onboarding-text">{zoneRecognition.noGuideText}</p>
      <p className="overlay-onboarding-move-hint">{zoneRecognition.noGuideHint}</p>
    </div>
  );
  const overlayOnboardingBlock = (
    <div className="overlay-onboarding-card">
      <p className="overlay-onboarding-title">{t('overlay.onboardingTitle')}</p>
      <ol className="overlay-onboarding-list">
        <li>
          <strong>{t('overlay.onboardingStep1Title')}</strong>
          <span>{t('overlay.onboardingStep1Body')}</span>
          <code className="overlay-onboarding-path">{t('overlay.onboardingPath')}</code>
        </li>
        <li>
          <strong>{t('overlay.onboardingStep2Title')}</strong>
          <span>{t('overlay.onboardingStep2Body')}</span>
        </li>
      </ol>
      <div className="overlay-onboarding-actions">
        <button
          className="overlay-timer-control overlay-timer-control-primary no-drag overlay-onboarding-button"
          type="button"
          onClick={() => { void window.poe2Overlay?.openSettings(); }}
        >
          {t('overlay.onboardingButton')}
        </button>
      </div>
      <p className="overlay-onboarding-move-hint">{t('overlay.onboardingMoveHint')}</p>
    </div>
  );
  const timerControls = (
    <div className="overlay-timer-controls no-drag" aria-label={t('overlay.timerControls')}>
      {timerPrimaryButton}
    </div>
  );
  if (!config.setupWizardCompleted) {
    return (
      <main
        ref={overlayPageRef}
        className={`overlay-page overlay-page-setup scale-${config.overlayScale} text-size-${config.overlayTextSize} ${overlayFxClass} ${overlayThemeClass}${overlayDebugClass}${overlayLockClass}`}
      >
        <section
          ref={overlayShellRef}
          className="overlay-shell overlay-hud overlay-setup-shell"
          onPointerDownCapture={beginOverlayDrag}
        >
          <span className="overlay-orbit-layer" aria-hidden="true" />
          <FirstRunWizard snapshot={snapshot} language={language} />
          <div
            className={getResizeGripClassName(config.overlayMovementLocked)}
            aria-label={config.overlayMovementLocked ? t('overlay.resizeLocked') : t('overlay.resize')}
            role="button"
            tabIndex={-1}
            onPointerDown={beginResize}
          />
        </section>
      </main>
    );
  }

  const hasZoneBonusesSection = visibleSections.zoneBonuses && !isCompactOverlay && zoneBonusItems.length > 0;
  const hasNextSection = visibleSections.next;
  const overviewGroupOrder = Math.min(
    hasZoneBonusesSection ? overlayContentPlan.blockOrder.zoneBonuses : Number.POSITIVE_INFINITY,
    hasNextSection ? overlayContentPlan.blockOrder.next : Number.POSITIVE_INFINITY
  );

  const showSkipNotes = visibleSections.skip && !isCompactOverlay && skipLines.length > 0;
  const showSpeedrunNotes = visibleSections.speedrun && !isCompactOverlay && speedrunLines.length > 0;
  const showImportantNotes = visibleSections.important && !isCompactOverlay && importantLines.length > 0;
  const showGuidanceStack = showSkipNotes || showSpeedrunNotes || showImportantNotes;

  const endgameT15CompletionBlock = showEndgameT15CompletionNotice ? (
    <section className="hud-block overlay-endgame-completion-card no-drag" role="status" aria-live="polite">
      <div className="overlay-endgame-completion-copy">
        <div className="overlay-endgame-completion-title-row">
          <UiIcon name="diamond" className="overlay-endgame-completion-mark" />
          <h2>{t('overlay.endgameT15CompleteTitle')}</h2>
        </div>
        <p>{t('overlay.endgameT15CompleteMessage')}</p>
        <div className="overlay-endgame-completion-meta">
          <span>{t('overlay.endgameT15CompleteTime', { duration: endgameT15CompletionDuration })}</span>
          <span>{t('overlay.endgameT15CompleteSaved')}</span>
        </div>
      </div>
      <button
        className="overlay-icon-button overlay-endgame-completion-close no-drag"
        type="button"
        title={t('overlay.dismissEndgameNotice')}
        aria-label={t('overlay.dismissEndgameNotice')}
        onPointerDown={stopOverlayControlPropagation}
        onMouseDown={stopOverlayControlPropagation}
        onClick={() => setDismissedEndgameNoticeAt(endgameT15CompletionNotice?.completedAt ?? null)}
      >
        <UiIcon name="close" className="overlay-icon-glyph overlay-icon-glyph-close" />
      </button>
    </section>
  ) : null;

  if (isTimerOnlyMode) {
    return (
      <main
        ref={overlayPageRef}
        data-act-accent={config.overlayActColorsEnabled ? overlayActAccent : undefined}
        className={`overlay-page overlay-page-timer-only density-${config.overlayDensity} scale-${config.overlayScale} text-size-${config.overlayTextSize} ${overlayFxClass} ${overlayThemeClass}${overlayDebugClass}${overlayLockClass}`}
      >
        <section ref={overlayShellRef} className="overlay-shell overlay-hud overlay-timer-only-card" onPointerDownCapture={beginOverlayDrag}>
          <span className="overlay-orbit-layer" aria-hidden="true" />
          <header className="timer-only-header">
            <div className="timer-only-heading">
              <p className="timer-only-kicker">{overlayTitle}</p>
              {currentActTimerAct !== null && (
                <div className="timer-only-state-row">
                  <span className="timer-only-actline">
                    {currentActTimerLabel} ·{' '}
                    <LiveActTimeText
                      runTimer={displayRunTimer}
                      currentAct={currentActTimerAct}
                      snapshotNowMs={runtime.timerNowMs}
                      componentName="timer-only-act-time-text"
                      overlayMode={runtime.overlayMode}
                      zoneName={guide?.zone_ru ?? currentZone.rawZoneName ?? overlayZoneName}
                    />
                  </span>
                </div>
              )}
            </div>
            <div className="overlay-top-control-row timer-only-top-control-row no-drag">
              {overlayQuickActions}
            </div>
          </header>

          <section className="timer-only-main-panel overlay-event-surface" aria-label={t('overlay.mainTimer')}>
            {eventGlow}
            <p className="timer-only-main-label">{timerOnlyPrimaryLabel}</p>
            <div className="timer-only-time-control-row">
              <div className="timer-only-time">
                <LiveRunTimeText
                  runTimer={displayRunTimer}
                  settings={config.runTimerSettings}
                  snapshotNowMs={runtime.timerNowMs}
                  componentName="timer-only-run-time-text"
                  overlayMode={runtime.overlayMode}
                  zoneName={guide?.zone_ru ?? currentZone.rawZoneName ?? overlayZoneName}
                  act={currentActTimerAct}
                />
              </div>
              <div className="timer-only-controls-row">{timerControls}</div>
            </div>
          </section>

          <div className="timer-only-info-grid">
            <div className="timer-only-meta overlay-status-meta">{overlayLevelStatus}</div>
            {visibleSections.next && (
              <p className="timer-only-next">
                {t('overlay.nextLabel', { zone: (guideView?.nextRouteLabel ?? guideView?.nextZoneName) ?? t('common.notAvailable') })}
              </p>
            )}
          </div>
          <footer className="timer-only-footer">
            <button className="timer-only-expand-button no-drag" type="button" onClick={handleTimerOnlyExpand}>
              {t('overlay.expand')}
            </button>
          </footer>


          <div
            className={getResizeGripClassName(config.overlayMovementLocked)}
            aria-label={config.overlayMovementLocked ? t('overlay.resizeLocked') : t('overlay.resize')}
            role="button"
            tabIndex={-1}
            onPointerDown={beginResize}
          />
        </section>
      </main>
    );
  }

  if (isOverlayCollapsed) {
    return (
      <main
        ref={overlayPageRef}
        data-act-accent={config.overlayActColorsEnabled ? overlayActAccent : undefined}
        className={`overlay-page is-overlay-collapsed density-${config.overlayDensity} scale-${config.overlayScale} text-size-${config.overlayTextSize} ${overlayFxClass} ${overlayThemeClass}${overlayDebugClass}${overlayLockClass}`}
      >
        <section ref={overlayShellRef} className="overlay-shell overlay-hud overlay-main-compact overlay-collapsed-shell" onPointerDownCapture={beginOverlayDrag}>
          <span className="overlay-orbit-layer" aria-hidden="true" />
          <header className="hud-collapsed-bar overlay-event-surface">
            {eventGlow}
            <div className="hud-collapsed-main">
              <span className="hud-zone-act-pill">{overlayActLabel}</span>
              <h1 className="hud-collapsed-zone-name" title={overlayZoneName}>{overlayZoneName}</h1>
            </div>
            <div className="hud-title-actions no-drag">
              {overlayQuickActions}
            </div>
          </header>
        </section>
      </main>
    );
  }

  return (
    <main
      ref={overlayPageRef}
      data-act-accent={config.overlayActColorsEnabled ? overlayActAccent : undefined}
      className={`overlay-page density-${config.overlayDensity} scale-${config.overlayScale} text-size-${config.overlayTextSize} ${overlayFxClass} ${overlayThemeClass}${overlayDebugClass}${overlayLockClass}`}
    >
      <section ref={overlayShellRef} className="overlay-shell overlay-hud overlay-main-compact" onPointerDownCapture={beginOverlayDrag}>
        <span className="overlay-orbit-layer" aria-hidden="true" />
        <header className="hud-header">
          <div className="hud-title-row">
            <div className="hud-zone-title-card">
              <div className="hud-zone-kicker-row">
                <span className="hud-zone-act-pill">{overlayActLabel}</span>
              </div>
              <h1 key={guide?.id ?? currentZone.rawZoneName ?? 'unknown'} className="hud-zone-name overlay-polished-zone-title" title={overlayZoneName}>{overlayZoneName}</h1>
            </div>
            <div className="hud-title-actions no-drag">
              {overlayQuickActions}
            </div>
          </div>
          <div className="hud-header-divider" aria-hidden="true" />
          <div className="hud-meta overlay-status-meta overlay-event-surface">
            {eventGlow}
            <div className="overlay-status-timer">
              <LiveTimerMeta
                runTimer={displayRunTimer}
                settings={config.runTimerSettings}
                snapshotNowMs={runtime.timerNowMs}
                overlayMode={runtime.overlayMode}
                zoneName={guide?.zone_ru ?? currentZone.rawZoneName ?? overlayZoneName}
                language={language}
                currentAct={currentActTimerAct}
                currentActLabel={currentActTimerLabel}
              />
            </div>
            {overlayLevelStatus}
          </div>
          {ghostPace.checkpointDeltaMs !== null && (
            <div className={`overlay-ghost-pace is-${ghostPace.tone}`} role="status"
              title={language === 'ru' ? 'Сравнение с лучшим сохранённым забегом на входе в эту локацию' : 'Compared to the best saved run at this zone checkpoint'}>
              <span>{language === 'ru' ? 'Темп к рекорду' : 'Pace vs best'}</span>
              <strong>{formatSignedPaceDuration(ghostPace.checkpointDeltaMs)}</strong>
            </div>
          )}
        </header>

        {endgameT15CompletionBlock}

        {runtime.logWatcherStatus === 'error' && (
          <section className="hud-banner">
            <strong>{translateSystemText(runtime.logWatcherMessage, language)}</strong>
          </section>
        )}

        {visibleSections.zoneInfo && (
          <section className="hud-block checklist-section" style={{ order: overlayContentPlan.blockOrder.zoneInfo }}>
            <h2><UiIcon name="compass" className="overlay-section-heading-icon" />{t('overlay.inThisZone')}</h2>
            {guide ? (
              guideChecklist.length > 0 ? (
                <>
                  <ul className="checklist-list overlay-checklist-list">
                    {visibleChecklist.map((item) => (
                      <li key={item.id} className={`checklist-item overlay-polished-checklist-item${getChecklistItemTone(item)}`}>
                        <UiIcon name={getOverlayChecklistIcon(item.type)} className="overlay-checklist-icon" />
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                  {hiddenChecklistCount > 0 && (
                    <p className="helper-text checklist-more-note">
                      {t('overlay.compactMore', { count: hiddenChecklistCount })}
                    </p>
                  )}
                </>
              ) : (
                <p className="hud-empty">{t('overlay.emptyZoneNotes')}</p>
              )
            ) : (
              shouldShowNoGuideForZone ? overlayNoGuideBlock : overlayOnboardingBlock
            )}
          </section>
        )}

        {leagueReward && !isCompactOverlay && (
          <section className="hud-block league-reward-section" style={{ order: overlayContentPlan.blockOrder.zoneBonuses }}>
            <LeagueRewardCard reward={leagueReward} language={language} showHeadingIcon />
          </section>
        )}

        {(hasNextSection || hasZoneBonusesSection) && (
          <div className="overlay-overview-grid" style={{ order: overviewGroupOrder }}>
            {hasNextSection && (
              <section className="hud-block hud-next-block overlay-secondary-card">
                <h2><UiIcon name="arrow-right" className="overlay-section-heading-icon" />{t('overlay.next')}</h2>
                <p className="hud-next-zone">{(guideView?.nextRouteLabel ?? guideView?.nextZoneName) || t('common.notAvailable')}</p>
              </section>
            )}

            {hasZoneBonusesSection && (
              <section className="hud-block zone-bonuses-section overlay-secondary-card">
                <h2><UiIcon name="diamond" className="overlay-section-heading-icon" />{t('overlay.zoneBonuses')}</h2>
                <ul className="section-list compact-list overlay-bonus-list">
                  {zoneBonusItems.map(({ bonus, done }) => {
                    const bonusTitle = getCampaignBonusView(bonus, language, config.gameNamesLanguage)?.displayTitle ?? bonus.title;

                    return (
                      <li key={bonus.id} className={done ? 'bonus-line is-done' : 'bonus-line'}>
                        <span className="bonus-state-marker">
                          <UiIcon name={done ? 'check' : 'circle'} className="ui-status-icon" />
                        </span>
                        <span>{bonusTitle}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}

        {visibleSections.nearby && !isCompactOverlay && upcomingOverlayReminders.length > 0 && (
          <section className="hud-block reminder-section upcoming-overlay-section" style={{ order: overlayContentPlan.blockOrder.nearby }}>
            <div className="reminder-header-row">
              <h2><UiIcon name="bell" className="overlay-section-heading-icon" />{t('overlay.nearby')}</h2>
              <span className="overlay-upcoming-range">{t('overlay.upcomingRange')}</span>
            </div>
            <ul className="overlay-upcoming-list">
              {upcomingOverlayReminders.map((entry) => (
                <li
                  key={entry.id}
                  className={`overlay-upcoming-item overlay-event-surface ${entry.level === config.currentLevel ? 'is-current-level' : ''}`}
                >
                  {eventFeedback.reminders[entry.id] && <span key={eventFeedback.reminders[entry.id]} className="overlay-event-glow is-reminder" aria-hidden="true" />}
                  <div className="overlay-upcoming-line">
                    <span className="overlay-upcoming-level">{t('common.level')} {entry.level}</span>
                    <span className="overlay-upcoming-title">{entry.title}</span>
                    {entry.level === config.currentLevel && (
                      <span className="overlay-upcoming-badge">{t('overlay.currentBadge')}</span>
                    )}
                  </div>
                  {entry.items.length > 0 && (
                    <p className="overlay-upcoming-note">{entry.items.slice(0, 2).join(' · ')}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {showGuidanceStack && (
          <div className="overlay-guidance-stack" style={{ order: overlayContentPlan.blockOrder.skip }}>
            {showSkipNotes && (
              <section className="hud-block skip-section">
                <h2><UiIcon name="skip-forward" className="overlay-section-heading-icon" />{t('common.skip')}</h2>
                <ul className="section-list compact-list">
                  {skipLines.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {showSpeedrunNotes && (
              <section className="hud-block speedrun-section">
                <h2><UiIcon name="zap" className="overlay-section-heading-icon" />{t('overlay.speedrun')}</h2>
                <ul className="section-list compact-list">
                  {speedrunLines.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {showImportantNotes && (
              <section className="hud-block info-section">
                <h2><UiIcon name="alert-triangle" className="overlay-section-heading-icon" />{t('common.important')}</h2>
                <ul className="section-list compact-list">
                  {importantLines.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        <div className="hud-footer-row">
          <div className="hud-footer-actions">
            <button className="timer-only-collapse-button compact-mode-button no-drag" type="button" onClick={handleCompactOverlayToggle}>
              {isCompactOverlay ? t('overlay.expand') : t('overlay.compact')}
            </button>
            <button className="timer-only-collapse-button no-drag" type="button" onClick={toggleTimerOnlyMode}>
              {t('overlay.timerOnly')}
            </button>
          </div>
        </div>

        <div
            className={getResizeGripClassName(config.overlayMovementLocked)}
            aria-label={config.overlayMovementLocked ? t('overlay.resizeLocked') : t('overlay.resize')}
            role="button"
            tabIndex={-1}
            onPointerDown={beginResize}
          />
      </section>
    </main>
  );
}
