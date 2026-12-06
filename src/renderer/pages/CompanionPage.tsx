import { RunSharePanel } from '../RunSharePanel';
import { RunAchievement } from '../RunAchievement';
import { CompanionLaunchSplash } from '../CompanionLaunchSplash';
import { getConfirmedActSplits, isComparableFinishedRun, isComparableSavedRun } from '../../shared/run-completion';
import type { GameNamesLanguage } from '../../shared/types';
import { resolveGameNamesLanguage } from '../../shared/game-names-language';
import { useEntranceMotion } from '../use-entrance-motion';
import {
  isLegacyInterludeAct
} from '../../shared/campaign-profile';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react';
import {
  buildChecklistDefinition
} from '../../shared/checklist';
import {
  useAppSnapshot,
  useLiveRunTimer
} from '../hooks';
import {
  useDocumentTitle,
  useI18n
} from '../useI18n';
import {
  getAppThemeClassName
} from '../theme';
import {
  getActTimeRowsFromSplits,
  getCurrentActElapsedMsForAct,
  getCurrentRouteAct,
  getLongestZones,
  getRouteActs,
  getSceneDisplayName,
  type ActTimeRow
} from '../companion-helpers';
import {
  formatDuration
} from '../utils';
import {
  getDisplayZoneName,
  getGuideView,
  getGuideZoneName,
  translateDataText
} from '../../i18n/data';
import {
  translate
} from '../../i18n/translations';
import { formatCampaignActLabel } from '../../i18n/campaign-labels';
import {
  getCampaignActCount,
  countRecordedCampaignActs,
  isCampaignAct
} from '../../shared/campaign-profile';
import {
  getZoneRecognitionView
} from '../log-health';
import {
  RunHistoryDetailPanel
} from '../RunHistoryDetailPanel';
import {
  getRunHistorySignature
} from '../run-history-detail';
import {
  RouteCardBonusPanel
} from '../RouteCardBonuses';
import {
  RouteTabControls
} from '../RouteTabControls';
import {
  ActRouteMap
} from '../ActRouteMap';
import {
  InterludeAtlas
} from '../InterludeAtlas';
import {
  hasConfirmedInterludeBranch
} from '../../shared/interlude-completion';
import {
  filterRouteCards,
  getRouteFilterEmptyText,
  type RouteFilterMode
} from '../route-tab-search';
import {
  CurrentRunHub
} from '../CurrentRunHub';
import {
  CompanionHeader
} from '../CompanionHeader';
import {
  CompanionNavigation
} from '../CompanionNavigation';
import {
  UiIcon, type UiIconName
} from '../UiIcon';
import {
  COMPANION_NAVIGATION_STORAGE_KEY,
  COMPANION_SECTION_DEFAULT_TAB,
  getCompanionSection,
  normalizeCompanionNavigationState,
  updateCompanionNavigationState,
  type CompanionNavigationState,
  type CompanionNavigationTab,
  type CompanionSection
} from '../companion-navigation-state';
import type {
  AppLanguage,
  CampaignProfile,
  GuideEntry,
  RunSummary,
  RunTimerStatus,
  SavedRunHistoryEntry,
  ZoneAct
} from '../../shared/types';
import { formatRouteCardTitle, formatActTitle, getRouteOverviewFromActs, getRouteCardModels } from './companion-route-model';
import { getNowRouteProgress } from '../current-run-hub-model';
import { getRouteListNextIndex, getRouteListStatusLabel, getRouteListTaskIcon, hasUnclaimedVisitedBonus } from '../route-list-polish';
import { useOverlayEventFeedback } from '../use-overlay-event-feedback';
import { CompanionBonuses } from '../CompanionBonuses';
import { CompanionReminders } from '../CompanionReminders';
import { getCurrentHubReminder } from '../companion-reminders-model';
import { CompanionTimer } from '../CompanionTimer';
import { CompanionActTimes } from '../CompanionActTimes';
import { CompanionFeedback } from '../CompanionFeedback';
import { getNewRecordedSplits } from '../companion-polish-model';
import { getCompletedActDuration } from '../overlay-event-feedback';
import { buildReminderRoadmap } from '../companion-reminders-model';
import { isCampaignBonusInProfile } from '../../shared/campaign-profile';
import type { RunTimerState } from '../../shared/types';

const ROUTE_FEEDBACK_INPUT = { xpGapStatus: null, upcomingOverlayReminders: [] };

type CompanionTab = CompanionNavigationTab;
type RunConfirmDialog =
  | { type: 'reset' }
  | { type: 'restore'; runId: string }
  | { type: 'delete'; runId: string }
  | null;

type TimerSplitFeedbackState = {
  id: number;
  text: string;
};





















function formatRunStatus(status: string, language: AppLanguage) {
  switch (status) {
    case 'armed':
      return translate(language, 'companion.runStatus.armed');
    case 'running':
      return translate(language, 'companion.runStatus.running');
    case 'paused':
      return translate(language, 'companion.runStatus.paused');
    case 'finished':
      return translate(language, 'companion.runStatus.finished');
    default:
      return translate(language, 'companion.runStatus.idle');
  }
}

function getCompletedActCount(rows: ActTimeRow[], profile: CampaignProfile = 'legacy-0.5'): number {
  return countRecordedCampaignActs(rows.filter(row => row.status === 'finished' && row.timestamp !== null), profile);
}

function getSlowestActRow(rows: ActTimeRow[]): ActTimeRow | null {
  return rows.length > 0
    ? [...rows].sort((left, right) => right.elapsedMs - left.elapsedMs)[0]
    : null;
}

function formatActLabel(act: number, language: AppLanguage, profile: CampaignProfile = 'legacy-0.5'): string {
  return formatCampaignActLabel(act, language, profile);
}

function renderLongestZoneList(
  longestZones: { zoneId: string; zone_ru: string; elapsedMs: number; enteredAt: number }[],
  language: AppLanguage,
  emptyMessage: string,
  names?: GameNamesLanguage
) {
  if (longestZones.length === 0) {
    return <p className="helper-text">{emptyMessage}</p>;
  }

  const maxElapsed = Math.max(1, ...longestZones.map((entry) => entry.elapsedMs));
  return (
    <ol className="longest-zone-list">
      {longestZones.map((entry, index) => (
        <li key={`${entry.zoneId}-${entry.enteredAt}`}>
          <span className="longest-zone-rank">#{index + 1}</span>
          <div className="recap-zone-label"><span className="longest-zone-name">{getDisplayZoneName(entry.zone_ru, language, names)}</span>
            <span className="recap-duration-track" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, entry.elapsedMs / maxElapsed * 100))}%` }} /></span></div>
          <strong>{formatDuration(entry.elapsedMs)}</strong>
        </li>
      ))}
    </ol>
  );
}

function formatSavedRunDate(timestamp: number, language: AppLanguage): string {
  return new Date(timestamp).toLocaleString(language === 'en' ? 'en-US' : 'ru-RU');
}

function getSavedRunActRows(entry: SavedRunHistoryEntry): ActTimeRow[] {
  return getActTimeRowsFromSplits(entry.actSplits, entry.totalElapsedMs, {
    currentAct: typeof entry.currentAct === 'number' ? entry.currentAct : null,
    includeCurrentAct: entry.status !== 'finished',
    currentStatus: entry.status
  });
}

function getBestSavedRun(history: SavedRunHistoryEntry[], profile: CampaignProfile): SavedRunHistoryEntry | null {
  const candidates = history.filter((entry) => entry.campaignProfile === profile && isComparableSavedRun(entry));
  return candidates.length > 0
    ? [...candidates].sort((left, right) => left.totalElapsedMs - right.totalElapsedMs)[0]
    : null;
}

function formatDelta(ms: number): string {
  if (ms === 0) {
    return '±00:00';
  }

  return `${ms > 0 ? '+' : '-'}${formatDuration(Math.abs(ms))}`;
}

function getDeltaClass(ms: number): string {
  return ms <= 0 ? 'delta-good' : 'delta-bad';
}

function formatBestDeltaLabel(deltaMs: number, language: AppLanguage): string {
  if (deltaMs === 0) {
    return translate(language, 'companion.bestDeltaTied');
  }

  return deltaMs < 0
    ? translate(language, 'companion.bestDeltaFaster', { time: formatDuration(Math.abs(deltaMs)) })
    : translate(language, 'companion.bestDeltaSlower', { time: formatDuration(deltaMs) });
}

function renderActBreakdownTable(
  rows: ActTimeRow[],
  bestRows: ActTimeRow[],
  emptyMessage: string,
  language: AppLanguage,
  profile: CampaignProfile
) {
  if (rows.length === 0) {
    return <p className="helper-text">{emptyMessage}</p>;
  }

  const bestRowsByAct = new Map(bestRows.map((row) => [row.act, row]));
  const maxElapsed = Math.max(1, ...rows.map((row) => row.elapsedMs));

  return (
    <div className="summary-act-breakdown-table" role="table" aria-label={translate(language, 'companion.actSplitCards')}>
      <div className="summary-act-breakdown-head" role="row">
        <span role="columnheader">{translate(language, 'companion.actColumn')}</span>
        <span role="columnheader">{translate(language, 'companion.segmentTime')}</span>
        <span role="columnheader">{translate(language, 'companion.cumulativeTime')}</span>
        <span role="columnheader">{translate(language, 'companion.delta')}</span>
      </div>
      {rows.map((row) => {
        const best = bestRowsByAct.get(row.act);
        const delta = best ? row.elapsedMs - best.elapsedMs : null;

        return (
          <div key={`summary-act-${row.act}`} className="summary-act-breakdown-row" role="row">
            <strong role="cell">{formatActLabel(row.act, language, profile)}</strong>
            <div className="recap-segment" role="cell"><small className="recap-mobile-label">{translate(language, 'companion.segmentTime')}</small><span>{formatDuration(row.elapsedMs)}</span><span className="recap-duration-track" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, row.elapsedMs / maxElapsed * 100))}%` }} /></span></div>
            <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.cumulativeTime')}</small>{formatDuration(row.totalElapsedMs)}</span>
            <small role="cell" className={delta === null ? '' : getDeltaClass(delta)}>
              <span className="recap-mobile-label">{translate(language, 'companion.delta')}</span>{delta === null ? '—' : formatDelta(delta)}
            </small>
          </div>
        );
      })}
    </div>
  );
}

function renderBestComparison(
  history: SavedRunHistoryEntry[],
  currentElapsedMs: number,
  currentRows: ActTimeRow[],
  language: AppLanguage,
  profile: CampaignProfile,
  completed: boolean
) {
  const bestRun = getBestSavedRun(history, profile);

  if (!bestRun) {
    return null;
  }

  const bestRows = getSavedRunActRows(bestRun);
  const bestRowsByAct = new Map(bestRows.map((row) => [row.act, row]));
  const currentRowsByAct = new Map(currentRows.filter(row => row.status === 'finished' && row.timestamp !== null).map((row) => [row.act, row]));
  const acts = Array.from(new Set([...bestRowsByAct.keys(), ...currentRowsByAct.keys()])).sort((left, right) => left - right);
  const totalDelta = completed ? currentElapsedMs - bestRun.totalElapsedMs : null;
  const actDeltas = acts
    .map((act) => {
      const current = currentRowsByAct.get(act);
      const best = bestRowsByAct.get(act);
      return current && best ? { act, delta: current.elapsedMs - best.elapsedMs } : null;
    })
    .filter((entry): entry is { act: number; delta: number } => entry !== null);
  const biggestLoss = [...actDeltas].sort((left, right) => right.delta - left.delta)[0] ?? null;

  return (
    <section className="companion-block summary-compare-panel">
      <div className="summary-section-heading">
        <h3><UiIcon name="chart" />{translate(language, 'companion.bestComparisonTitle')}</h3>
        <span>{translate(language, 'companion.runCompareBestDate', { date: formatSavedRunDate(bestRun.savedAt, language) })}</span>
      </div>
      <p className="recap-note">{language === 'ru' ? 'Сравнение с завершённым забегом до T15 того же профиля. До завершения сравниваются только пройденные акты.' : 'Compared with a completed T15 run of the same profile. Only recorded act splits are compared before finishing.'}</p>
      <div className="summary-compare-lead">
        <strong className={totalDelta === null ? '' : getDeltaClass(totalDelta)}>{totalDelta === null ? '—' : formatBestDeltaLabel(totalDelta, language)}</strong>
        <span>{translate(language, 'companion.currentRunTime')}: {formatDuration(currentElapsedMs)} · {translate(language, 'companion.bestSavedRun')}: {formatDuration(bestRun.totalElapsedMs)}</span>
        {biggestLoss && biggestLoss.delta > 0 && (
          <small>{translate(language, 'companion.biggestTimeLoss', { act: formatActLabel(biggestLoss.act, language, profile), time: formatDuration(biggestLoss.delta) })}</small>
        )}
      </div>
      {acts.length > 0 && (
        <div className="summary-compare-act-strip">
          {acts.map((act) => {
            const current = currentRowsByAct.get(act);
            const best = bestRowsByAct.get(act);
            const delta = current && best ? current.elapsedMs - best.elapsedMs : null;
            return (
              <div key={`run-compare-act-${act}`} className="summary-compare-act-pill">
                <span>{formatActLabel(act, language, profile)}</span>
                <strong className={delta === null ? '' : getDeltaClass(delta)}>
                  {delta === null ? '—' : formatDelta(delta)}
                </strong>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function renderSummaryStat(label: string, value: string, hint?: string, className?: string, icon: UiIconName = 'chart') {
  return (
    <div className={`summary-stat ${className ?? ''}`.trim()}>
      <span className="recap-stat-label"><UiIcon name={icon} />{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function renderLiveSummary(
  totalElapsedMs: number,
  status: RunTimerStatus,
  completedActCount: number,
  currentActLabel: string,
  currentActElapsedLabel: string,
  longestZone: { zone_ru: string; elapsedMs: number } | null,
  language: AppLanguage,
  profile: CampaignProfile,
  names?: GameNamesLanguage
) {
  const statusLabel = formatRunStatus(status, language);

  return (
    <section className="companion-block summary-result-panel is-live">
      <div className="summary-result-main">
        <span className="eyebrow recap-hero-label"><UiIcon name="timer" />{translate(language, 'companion.summaryLiveTitle')}</span>
        <strong>{formatDuration(totalElapsedMs)}</strong>
        <span className={`timer-status-pill summary-status-pill is-${status}`}>{statusLabel}</span>
      </div>
      <div className="summary-result-facts">
        {renderSummaryStat(translate(language, 'common.status'), statusLabel, undefined, undefined, status === 'paused' ? 'pause' : status === 'running' ? 'play' : 'circle')}
        {renderSummaryStat(translate(language, 'companion.completedActs'), `${completedActCount} / ${getCampaignActCount(profile)}`, undefined, undefined, 'flag')}
        {renderSummaryStat(translate(language, 'companion.currentAct'), currentActLabel, currentActElapsedLabel, undefined, 'compass')}
        {renderSummaryStat(
          translate(language, 'companion.longestZone'),
          longestZone ? formatDuration(longestZone.elapsedMs) : '—',
          longestZone ? getDisplayZoneName(longestZone.zone_ru, language, names) : translate(language, 'companion.zoneHistoryEmpty'),
          'is-muted', 'timer'
        )}
      </div>
    </section>
  );
}

function renderFinishedResults(timer: RunTimerState, summary: RunSummary | null, bestRun: SavedRunHistoryEntry | null, language: AppLanguage, guides: GuideEntry[], profile: CampaignProfile, names?: GameNamesLanguage) {
  if (!summary) {
    return <p className="helper-text">{translate(language, 'companion.summaryEmpty')}</p>;
  }

  const actTimeRows = getActTimeRowsFromSplits(getConfirmedActSplits(timer, summary.actSplits), summary.totalElapsedMs);
  const completedActCount = getCompletedActCount(actTimeRows, profile);
  const slowestAct = getSlowestActRow(actTimeRows.filter((row) => row.status === 'finished' && row.timestamp !== null && isCampaignAct(row.act, profile)));
  const bestRows = bestRun ? getSavedRunActRows(bestRun) : [];
  const totalDelta = bestRun ? summary.totalElapsedMs - bestRun.totalElapsedMs : null;
  const displayEvidence = (value: string): string => {
    const [zoneId, itemId] = value.split('::');
    const guide = guides.find((entry) => entry.id === zoneId);
    const item = guide ? buildChecklistDefinition(guide).find((entry) => entry.id === itemId) : null;
    if (!guide || !item) return translateDataText(value, language, names); // Legacy summaries.
    return `${getGuideZoneName(guide, resolveGameNamesLanguage(language, names))}: ${translateDataText(item.text, language, names)}`;
  };

  return (
    <div className="summary-results-dashboard">
      <section className="companion-block summary-result-panel">
        <div className="summary-result-main">
          <span className="eyebrow recap-hero-label"><UiIcon name="flag" />{translate(language, 'companion.summaryResultTitle')}</span>
          <strong>{formatDuration(summary.totalElapsedMs)}</strong>
          <small className={summary.isNewPb ? 'delta-good' : ''}>
            {summary.isNewPb ? translate(language, 'companion.newRecord') : translate(language, 'companion.noRecordUpdate')}
          </small>
        </div>
        <div className="summary-result-facts">
          {renderSummaryStat(translate(language, 'companion.completedActs'), `${completedActCount} / ${getCampaignActCount(profile)}`, undefined, undefined, 'flag')}
          {renderSummaryStat(translate(language, 'companion.pauses'), String(summary.pauseCount), translate(language, 'companion.pauseCountHint'), undefined, 'pause')}
          {renderSummaryStat(
            translate(language, 'companion.record'),
            summary.isNewPb ? translate(language, 'companion.newRecord') : translate(language, 'companion.noRecordUpdate'),
            translate(language, 'companion.recordHint')
          )}
          {totalDelta !== null
            ? renderSummaryStat(translate(language, 'companion.delta'), formatBestDeltaLabel(totalDelta, language), undefined, getDeltaClass(totalDelta))
            : renderSummaryStat(translate(language, 'companion.delta'), '—', translate(language, 'companion.runCompareEmpty'), 'is-muted')}
        </div>
      </section>

      <section className="companion-block run-recap-verification">
        <h3><UiIcon name="shield" />{language === 'ru' ? 'Проверка наград и заданий' : 'Rewards and quest verification'}</h3>
        <p className="helper-text">{language === 'ru'
          ? 'По отмеченным локациям. Отсутствие отметки не доказывает пропуск: игровые логи неполные. Время в городах не отслеживается.'
          : 'Based on visited zones. No checkmark does not prove an item was missed: game logs are incomplete. Town time is not tracked.'}</p>
        <div className="run-recap-verification-grid">
          <div className="recap-verification-group" data-attention={summary.missedRequiredRewards.length > 0}><strong><UiIcon name={summary.missedRequiredRewards.length ? 'alert-triangle' : 'check'} />{language === 'ru' ? 'Помечено пропущенным' : 'Marked as missed'} <b>{summary.missedRequiredRewards.length}</b></strong>
            {summary.missedRequiredRewards.length ? <ul>{summary.missedRequiredRewards.map((value, index) => <li key={`${index}-${value}`}>{displayEvidence(value)}</li>)}</ul> : <p className="helper-text">{language === 'ru' ? 'Не зафиксированы' : 'None recorded'}</p>}
          </div>
          <div className="recap-verification-group" data-attention={summary.unfinishedChecklistItems.length > 0}><strong><UiIcon name={summary.unfinishedChecklistItems.length ? 'circle' : 'check'} />{language === 'ru' ? 'Не подтверждено получение' : 'Completion not confirmed'} <b>{summary.unfinishedChecklistItems.length}</b></strong>
            {summary.unfinishedChecklistItems.length ? <ul>{summary.unfinishedChecklistItems.map((value, index) => <li key={`${index}-${value}`}>{displayEvidence(value)}</li>)}</ul> : <p className="helper-text">{language === 'ru' ? 'Нет записей' : 'No entries'}</p>}
          </div>
        </div>
      </section>

      <div className="summary-breakdown-grid">
        <section className="companion-block summary-act-breakdown-panel">
          <div className="summary-section-heading">
            <h3><UiIcon name="flag" />{translate(language, 'companion.runBreakdownTitle')}</h3>
            {slowestAct && <span>{translate(language, 'companion.longestActShort', { act: formatActLabel(slowestAct.act, language, profile), time: formatDuration(slowestAct.elapsedMs) })}</span>}
          </div>
          {renderActBreakdownTable(actTimeRows, bestRows, translate(language, 'companion.actTimesEmptyFinished'), language, profile)}
        </section>

        <section className="companion-block summary-longest-card">
          <h3><UiIcon name="timer" />{translate(language, 'companion.longestZones')}</h3>
          {renderLongestZoneList(summary.longestZones, language, translate(language, 'companion.zoneHistoryEmpty'), names)}
        </section>
      </div>
    </div>
  );
}

export function CompanionPage() {
  const snapshot = useAppSnapshot();
  const { t, language } = useI18n(snapshot?.config.appLanguage);
  const names = snapshot?.config.gameNamesLanguage;
  const campaignProfile = snapshot?.config.campaignProfile ?? 'legacy-0.5';
  const [navigationState, setNavigationState] = useState<CompanionNavigationState>(() => {
    try {
      const stored = window.localStorage.getItem(COMPANION_NAVIGATION_STORAGE_KEY);
      return normalizeCompanionNavigationState(stored ? JSON.parse(stored) : null);
    } catch {
      return normalizeCompanionNavigationState(null);
    }
  });
  const activeTab = navigationState.activeTab;
  const tabMotionRef = useEntranceMotion(
    Boolean(snapshot?.config.overlayEffectsEnabled && snapshot.config.visualFxIntensity !== 'off'),
    activeTab
  );
  const activeSection = getCompanionSection(activeTab);
  const liveRunTimer = useLiveRunTimer(
    snapshot?.config.runTimer,
    snapshot?.config.runTimerSettings,
    snapshot?.runtime.timerNowMs,
    32,
    snapshot ? {
      overlayMode: snapshot.runtime.overlayMode,
      zoneName: snapshot.currentGuideEntry?.zone_ru ?? snapshot.currentZone.rawZoneName ?? null,
      act: snapshot.currentGuideEntry?.act ?? snapshot.currentZone.actHint ?? null,
      component: 'companion-live-timer'
    } : undefined,
    activeTab === 'zone' || activeTab === 'timer' || activeTab === 'actTimes' || activeTab === 'summary'
  );
  const [selectedAct, setSelectedAct] = useState<ZoneAct | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [taskError, setTaskError] = useState(false);
  const [runSaveNotice, setRunSaveNotice] = useState<string | null>(null);
  const [runConfirmDialog, setRunConfirmDialog] = useState<RunConfirmDialog>(null);
  const [focusedRouteZoneId, setFocusedRouteZoneId] = useState<string | null>(null);
  const [routeSearchQuery, setRouteSearchQuery] = useState('');
  const [routeFilterMode, setRouteFilterMode] = useState<RouteFilterMode>('all');
  const [mapLocateRequest, setMapLocateRequest] = useState(0);
  const [routeViewMode, setRouteViewMode] = useState<'list' | 'map'>(() => {
    try {
      return window.localStorage.getItem('poe2-companion-route-view-v1') === 'map' ? 'map' : 'list';
    } catch {
      return 'list';
    }
  });
  const [timerSplitFeedback, setTimerSplitFeedback] = useState<TimerSplitFeedbackState | null>(null);
  const [expandedRouteCards, setExpandedRouteCards] = useState<Record<string, boolean>>({});
  const focusedRouteZoneTimeoutRef = useRef<number | null>(null);
  const runSaveNoticeTimeoutRef = useRef<number | null>(null);
  const timerSplitFeedbackTimeoutRef = useRef<number | null>(null);
  const previousActSplitRef = useRef<{ timer: RunTimerState; profile: CampaignProfile } | null>(null);
  const stableRunHistoryRef = useRef<{ signature: string; history: SavedRunHistoryEntry[] }>({
    signature: '',
    history: []
  });

  useDocumentTitle(t('titles.companion'));

  useEffect(() => {
    try {
      window.localStorage.setItem(COMPANION_NAVIGATION_STORAGE_KEY, JSON.stringify(navigationState));
    } catch {
      // Navigation persistence is a convenience; storage failures must not break the panel.
    }
  }, [navigationState]);

  useEffect(() => {
    try {
      window.localStorage.setItem('poe2-companion-route-view-v1', routeViewMode);
    } catch {
      // View preference must never prevent opening the route tab.
    }
  }, [routeViewMode]);

  const selectTab = useCallback((tab: CompanionTab) => {
    setNavigationState((current) => updateCompanionNavigationState(current, tab));
  }, []);

  const openResults = useCallback(() => selectTab('summary'), [selectTab]);

  const selectSection = useCallback((section: CompanionSection) => {
    setNavigationState((current) => updateCompanionNavigationState(
      current,
      current.lastTabs[section] ?? COMPANION_SECTION_DEFAULT_TAB[section]
    ));
  }, []);

  const displayRunTimer = liveRunTimer.runTimer ?? snapshot?.config.runTimer ?? null;
  const nowAct = useMemo(
    () => snapshot ? getCurrentRouteAct(snapshot) : null,
    [
      snapshot?.currentGuideEntry?.act,
      snapshot?.currentGuideEntry?.id,
      snapshot?.currentZone.actHint
    ]
  );
  const guide = snapshot?.currentGuideEntry ?? null;
  const guideView = useMemo(
    () => getGuideView(guide, language, names),
    [guide, language, names]
  );
  const sceneName = useMemo(
    () => snapshot ? getSceneDisplayName(snapshot, language, names) : '',
    [
      snapshot?.currentZone.rawZoneName,
      snapshot?.currentZone.sceneKind,
      snapshot?.currentZone.guide?.id,
      snapshot?.currentGuideEntry?.id,
      language, names
    ]
  );
  const routeActs = useMemo(
    () => snapshot ? getRouteActs(snapshot, language) : [],
    [
      snapshot?.guideEntries,
      snapshot?.config.zoneProgress,
      snapshot?.config.visitedZones,
      snapshot?.config.campaignProfile,
      snapshot?.currentGuideEntry?.id,
      language
    ]
  );
  const selectedRouteAct = routeFilterMode === 'current_act' || routeFilterMode === 'current_zone' ? nowAct : selectedAct ?? nowAct;
  // A non-empty route query searches ALL acts and interludes, regardless
  // of the act currently selected in the navigation toolbar.
  const globalRouteSearch = routeSearchQuery.trim().length > 0;
  const routeZones = useMemo(
    () => globalRouteSearch
      ? routeActs.flatMap((act) => act.zones)
      : getRouteOverviewFromActs(routeActs, selectedRouteAct),
    [routeActs, selectedRouteAct, globalRouteSearch]
  );
  const routeCardModels = useMemo(
    () => activeTab === 'route' && snapshot ? getRouteCardModels(routeZones, snapshot, language) : [],
    [activeTab, routeZones, snapshot?.campaignBonuses, snapshot?.config.campaignBonusProgress, snapshot?.config.zoneProgress, language, names]
  );
  const visibleRouteCardModels = useMemo(() => (
    filterRouteCards(routeCardModels, { filterMode: globalRouteSearch ? 'all' : routeFilterMode, query: routeSearchQuery })
  ), [routeCardModels, routeFilterMode, routeSearchQuery, globalRouteSearch]);
  const toggleRouteCardExpanded = useCallback((guideId: string) => {
    setExpandedRouteCards((current) => ({
      ...current,
      [guideId]: !current[guideId]
    }));
  }, []);
  // The Now tab shares reminder data with the reminder roadmap. Keep this
  // hook unconditional so switching tabs does not change hook order.
  const nearestReminder = useMemo(
    () => activeTab === 'zone' && snapshot
      ? getCurrentHubReminder(snapshot.vendorCheckpoints, snapshot.powerSpikes,
        snapshot.config.currentLevel, snapshot.activeLevelReminder)
      : null,
    [activeTab, snapshot?.vendorCheckpoints, snapshot?.powerSpikes,
      snapshot?.config.currentLevel, snapshot?.activeLevelReminder]
  );
  const longestZones = useMemo(
    () => getLongestZones(snapshot?.config.zoneTimeHistory ?? []),
    [snapshot?.config.zoneTimeHistory]
  );
  const rawRunHistory = snapshot?.config.runHistory ?? [];
  const runHistorySignature = useMemo(
    () => getRunHistorySignature(rawRunHistory),
    [rawRunHistory]
  );
  const runHistory = useMemo(() => {
    if (stableRunHistoryRef.current.signature === runHistorySignature) {
      return stableRunHistoryRef.current.history;
    }

    stableRunHistoryRef.current = { signature: runHistorySignature, history: rawRunHistory };
    return rawRunHistory;
  }, [rawRunHistory, runHistorySignature]);
  const currentRunElapsed = liveRunTimer.runElapsedMs;
  const currentNumericAct = typeof nowAct === 'number' ? nowAct : null;
  const needsActTimeRows = activeTab === 'timer' || activeTab === 'actTimes' || activeTab === 'summary';
  const actTimeRows = useMemo(
    () => displayRunTimer && needsActTimeRows
      ? getActTimeRowsFromSplits(getConfirmedActSplits(displayRunTimer), currentRunElapsed, {
        currentAct: currentNumericAct,
        includeCurrentAct: displayRunTimer.status === 'running' || displayRunTimer.status === 'paused',
        currentStatus: displayRunTimer.status
      })
      : [],
    [displayRunTimer, currentRunElapsed, currentNumericAct, needsActTimeRows]
  );
  const routeActProgress = useMemo(() => {
    const visited = snapshot?.config.visitedZones ?? [];
    return new Map(routeActs.map((entry) => [entry.act, getNowRouteProgress(entry.zones, visited)]));
  }, [routeActs, snapshot?.config.visitedZones]);
  const selectedActZones = useMemo(() => getRouteOverviewFromActs(routeActs, selectedRouteAct), [routeActs, selectedRouteAct]);
  const selectedRouteProgress = (selectedRouteAct !== null ? routeActProgress.get(selectedRouteAct) : undefined) ?? getNowRouteProgress([], []);
  const routeVisitedIds = useMemo(() => new Set(snapshot?.config.visitedZones.map((entry) => entry.zoneId) ?? []), [snapshot?.config.visitedZones]);
  const canUseRouteMap = typeof selectedRouteAct === 'number' && selectedRouteAct >= 1 && selectedRouteAct <= getCampaignActCount(campaignProfile);
  const useRouteMap = routeViewMode === 'map' && canUseRouteMap && !globalRouteSearch;
  const routeTabActive = activeTab === 'route' || activeTab === 'bonuses';
  const routeFeedback = useOverlayEventFeedback(snapshot, ROUTE_FEEDBACK_INPUT, !routeTabActive || !window.poe2Overlay);
  const bestSavedRun = useMemo(
    () => getBestSavedRun(runHistory, campaignProfile),
    [runHistory, campaignProfile]
  );
  const hasSnapshot = snapshot !== null;

  useEffect(() => {
    if (!hasSnapshot) {
      return;
    }

    const availableActs = new Set(routeActs.map((entry) => entry.act));
    if (selectedAct === null || !availableActs.has(selectedAct)) {
      setSelectedAct(nowAct);
    }
  }, [hasSnapshot, selectedAct, routeActs, nowAct]);

  const splitRunTimer = displayRunTimer;
  useEffect(() => {
    if (!splitRunTimer) return;
    const previous = previousActSplitRef.current;
    previousActSplitRef.current = { timer: splitRunTimer, profile: campaignProfile };
    if (!previous || previous.profile !== campaignProfile || snapshot?.runtime.lastZoneSource === 'simulation') return;
    const recorded = getNewRecordedSplits(previous.timer, splitRunTimer, campaignProfile);
    const split = recorded[recorded.length - 1];
    if (!split) return;
    const elapsed = getCompletedActDuration(splitRunTimer.actSplits, split.act);
    const splitText = translate(language, isLegacyInterludeAct(split.act, campaignProfile) ? 'companion.interludeSplitFeedback' : 'companion.actSplitFeedback', {
      act: formatActTitle(split.act, language, campaignProfile),
      time: elapsed === null ? translate(language, 'common.notAvailable') : formatDuration(elapsed)
    });
    setTimerSplitFeedback({ id: Date.now(), text: splitText });
    if (timerSplitFeedbackTimeoutRef.current !== null) window.clearTimeout(timerSplitFeedbackTimeoutRef.current);
    timerSplitFeedbackTimeoutRef.current = window.setTimeout(() => {
      setTimerSplitFeedback(null);
      timerSplitFeedbackTimeoutRef.current = null;
    }, 2400);
  }, [splitRunTimer, campaignProfile, language, snapshot?.runtime.lastZoneSource]);

  useEffect(() => {
    const api = window.poe2Overlay;
    if (!api || typeof api.onRunResetConfirmationRequested !== 'function') {
      return;
    }

    const unsubscribe = api.onRunResetConfirmationRequested(() => {
      selectTab('timer');
      setRunConfirmDialog({ type: 'reset' });
    });

    return unsubscribe;
  }, [selectTab]);

  useEffect(() => () => {
    if (focusedRouteZoneTimeoutRef.current !== null) {
      window.clearTimeout(focusedRouteZoneTimeoutRef.current);
    }

    if (runSaveNoticeTimeoutRef.current !== null) {
      window.clearTimeout(runSaveNoticeTimeoutRef.current);
    }

    if (timerSplitFeedbackTimeoutRef.current !== null) {
      window.clearTimeout(timerSplitFeedbackTimeoutRef.current);
    }
  }, []);

  const showRunSaveNotice = (text: string) => {
    if (runSaveNoticeTimeoutRef.current !== null) {
      window.clearTimeout(runSaveNoticeTimeoutRef.current);
    }

    setRunSaveNotice(text);
    runSaveNoticeTimeoutRef.current = window.setTimeout(() => {
      setRunSaveNotice(null);
      runSaveNoticeTimeoutRef.current = null;
    }, 2800);
  };

  const restoreSavedRun = useCallback((runId: string) => {
    setRunConfirmDialog({ type: 'restore', runId });
  }, []);

  const deleteSavedRun = useCallback((runId: string) => {
    setRunConfirmDialog({ type: 'delete', runId });
  }, []);

  const navigationCounts = useMemo(() => {
    if (!snapshot) return {};
    const cfg = snapshot.config;
    const route = nowAct === null ? undefined : routeActProgress.get(nowAct);
    const bonuses = snapshot.campaignBonuses.filter(b => isCampaignBonusInProfile(b, cfg.campaignProfile));
    const level = cfg.currentLevel;
    const reminders = level === null ? 0 : buildReminderRoadmap(snapshot.vendorCheckpoints, snapshot.powerSpikes).filter(row => row.level >= level && row.level <= level + 2).length;
    const status = cfg.runTimer.status;
    return {
      route: route?.total ? `${route.currentCount}/${route.total}` : undefined,
      bonuses: bonuses.length ? `${bonuses.filter(b => cfg.campaignBonusProgress[b.id]?.state === 'done').length}/${bonuses.length}` : undefined,
      reminders: reminders ? String(reminders) : undefined,
      timer: status === 'running' ? '▶' : status === 'paused' ? 'Ⅱ' : status === 'finished' ? '✓' : status === 'armed' ? '◷' : undefined,
      actTimes: `${countRecordedCampaignActs(getConfirmedActSplits(cfg.runTimer), cfg.campaignProfile)}/${getCampaignActCount(cfg.campaignProfile)}`
    };
  }, [snapshot, nowAct, routeActProgress]);

  if (!snapshot) {
    return <div className="settings-shell">{t('companion.loading')}</div>;
  }

  const { config, currentZone } = snapshot;
  const activeDisplayRunTimer = displayRunTimer ?? config.runTimer;
  const countdownMs = liveRunTimer.countdownMs;
  const currentActElapsed = getCurrentActElapsedMsForAct(
    activeDisplayRunTimer,
    currentNumericAct,
    liveRunTimer.nowMs
  );
  const hasNoGuideForKnownZone =
    !guide &&
    Boolean(currentZone.rawZoneName) &&
    (
      currentZone.sceneKind === 'unknown' ||
      currentZone.sceneKind === 'gameplay' ||
      currentZone.sceneKind === 'town'
    );
  const zoneRecognition = getZoneRecognitionView(snapshot, language, snapshot.runtime.timerNowMs);
  const currentRouteIndex = selectedRouteProgress.currentIndex;
  const routeProgressTotal = selectedRouteProgress.total;
  const routeProgressCurrentCount = selectedRouteProgress.currentCount;
  const routeBonusZoneCount = routeCardModels.filter((model) => model.entry.guide.act === selectedRouteAct && model.hasBonusRewards).length;
  const currentRouteZone = currentRouteIndex >= 0 ? selectedActZones[currentRouteIndex] : null;
  const nextRouteIndex = getRouteListNextIndex(selectedRouteProgress);
  const nextRouteZone = nextRouteIndex >= 0 ? selectedActZones[nextRouteIndex] : null;
  const nextRouteName = currentRouteZone ? guideView?.nextZoneName || (nextRouteZone ? formatRouteCardTitle(nextRouteZone.guide, language, names) : null)
    : nextRouteZone ? formatRouteCardTitle(nextRouteZone.guide, language, names) : null;
  const routeProgressLeftLabel = currentRouteZone
    ? t('companion.routeProgressCurrent', { zone: formatRouteCardTitle(currentRouteZone.guide, language, names) })
    : routeProgressTotal > 0 && routeProgressCurrentCount >= routeProgressTotal
      ? (language === 'ru' ? 'Все зоны посещены / отмечены' : 'All zones visited / marked')
      : routeProgressCurrentCount > 0
        ? t('companion.routeProgressPartial', { current: routeProgressCurrentCount, total: routeProgressTotal })
        : t('companion.routeProgressNotStarted');
  const routeText = (ru: string, en: string) => language === 'ru' ? ru : en;
  const actColor = (act: ZoneAct | null) => !config.overlayActColorsEnabled ? undefined
    : isLegacyInterludeAct(act, campaignProfile) ? 'legacy-interlude'
    : typeof act === 'number' && act >= 1 && act <= getCampaignActCount(campaignProfile) ? String(act) : undefined;

  const runTask = async (name: string, action: () => Promise<unknown>) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setTaskError(false);
    try {
      setBusy(name);
      await action();
      return true;
    } catch {
      setTaskError(true);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const hasRunDataToSave = currentRunElapsed > 0 || activeDisplayRunTimer.actSplits.length > 0 || config.zoneTimeHistory.length > 0;

  const createDefaultRunLabel = () =>
    `${t('companion.savedRunFallback')} · ${new Date().toLocaleString(language === 'en' ? 'en-US' : 'ru-RU')}`;

  const saveCurrentRun = async () => {
    if (!hasRunDataToSave) {
      return;
    }

    const label = createDefaultRunLabel();
    const success = await runTask('save-run', async () => {
      await window.poe2Overlay.saveCurrentRunToHistory(label);
    });
    if (success) showRunSaveNotice(t('companion.runSavedNotice'));
  };

  const resetRunWithoutSaving = async () => {
    const success = await runTask('reset-run', async () => {
      await window.poe2Overlay.resetRunTimer();
    });
    if (success) showRunSaveNotice(t('companion.runResetNotice'));
  };

  const saveAndResetRun = async () => {
    const defaultLabel = createDefaultRunLabel();
    const success = await runTask('save-and-reset-run', async () => {
      await window.poe2Overlay.saveCurrentRunToHistory(defaultLabel);
      await window.poe2Overlay.resetRunTimer();
    });
    if (success) showRunSaveNotice(t('companion.runSavedAndResetNotice'));
  };

  const resetRunWithOptionalSave = async () => {
    if (!hasRunDataToSave) {
      await resetRunWithoutSaving();
      return;
    }

    setRunConfirmDialog({ type: 'reset' });
  };

  const closeRunConfirmDialog = () => setRunConfirmDialog(null);

  const confirmRestoreSavedRun = async (runId: string) => {
    const success = await runTask('restore-run', async () => {
      await window.poe2Overlay.restoreSavedRun(runId);
    });
    if (success) showRunSaveNotice(t('companion.runRestoredNotice'));
  };

  const confirmDeleteSavedRun = async (runId: string) => {
    const success = await runTask('delete-run', async () => {
      await window.poe2Overlay.deleteSavedRun(runId);
    });
    if (success) showRunSaveNotice(t('companion.runDeletedNotice'));
  };

  const openExternalLink = async (name: string, url: string) => {
    await runTask(name, async () => {
      await window.poe2Overlay.openExternal(url);
    });
  };

  const focusRouteZone = (zoneId: string | null, act: ZoneAct | null, filterMode: RouteFilterMode) => {
    if (!zoneId) {
      setFocusedRouteZoneId(null);
      return;
    }
    if (act !== null) {
      setSelectedAct(act);
    }
    setRouteFilterMode(filterMode);
    setRouteSearchQuery('');
    if (focusedRouteZoneTimeoutRef.current !== null) {
      window.clearTimeout(focusedRouteZoneTimeoutRef.current);
    }

    window.requestAnimationFrame(() => {
      setFocusedRouteZoneId(zoneId);
      document.getElementById(`route-zone-${zoneId}`)?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      focusedRouteZoneTimeoutRef.current = window.setTimeout(() => {
        setFocusedRouteZoneId(null);
        focusedRouteZoneTimeoutRef.current = null;
      }, 1400);
    });
  };
  // "My location" in a map must navigate across acts, not just reselect
  // the active node in whatever act is currently displayed.
  const canLocateCurrentMap = Boolean(
    snapshot.currentGuideEntry &&
    typeof snapshot.currentGuideEntry.act === 'number' &&
    isCampaignAct(snapshot.currentGuideEntry.act, campaignProfile) &&
    routeActs.some((group) => group.act === snapshot.currentGuideEntry?.act &&
      group.zones.some((zone) => zone.guide.id === snapshot.currentGuideEntry?.id))
  );
  const locateCurrentMapZone = () => {
    const currentGuide = snapshot.currentGuideEntry;
    if (!currentGuide || !canLocateCurrentMap) return;
    setSelectedAct(currentGuide.act);
    setRouteFilterMode('all');
    setRouteSearchQuery('');
    setRouteViewMode('map');
    // Remount the displayed map to clear any manually selected node;
    // Interludes will expand the parchment matching this guide ID.
    setMapLocateRequest((request) => request + 1);
    selectTab('route');
  };
  const focusCurrentZone = () => {
    setRouteViewMode('list');
    focusRouteZone(snapshot.currentGuideEntry?.id ?? null, nowAct, 'all');
  };
  const openCurrentActRoute = () => {
    setSelectedAct(nowAct);
    setRouteFilterMode('current_act');
    setRouteSearchQuery('');
    selectTab('route');
  };
  const zoneTab = activeTab === 'zone' ? (
    <CurrentRunHub
      snapshot={snapshot}
      routeActs={routeActs}
      guideView={guideView}
      sceneName={sceneName}
      nowAct={nowAct}
      currentRunElapsed={currentRunElapsed}
      currentActElapsed={currentActElapsed}
      runHistory={runHistory}
      timerStatus={activeDisplayRunTimer.status}
      nearestReminder={nearestReminder}
      zoneRecognition={zoneRecognition}
      hasNoGuideForKnownZone={hasNoGuideForKnownZone}
      language={language}
      onOpenCurrentActRoute={openCurrentActRoute}
    />
  ) : null;

  const routeTab = activeTab === 'route' ? (
    <div className={`companion-tab-layout route-polish-layout ${useRouteMap ? 'is-map-view route-map-polished' : 'is-list-view route-list-polished'}`}
      data-route-fx={config.overlayEffectsEnabled ? config.visualFxIntensity : 'off'} data-route-act={actColor(selectedRouteAct)}>
      <section className="companion-block companion-route-toolbar">
        <div className="route-toolbar-acts">
          <div className="route-toolbar-heading">
            <span>{t('companion.routeActPicker')}</span>
            <small>{formatActTitle(selectedRouteAct, language, campaignProfile)}</small>
          </div>
          <div className="companion-tab-row">
            {routeActs.map((entry) => {
            const isSelectedAct = selectedRouteAct === entry.act;
            const isCurrentAct = nowAct === entry.act;
            const progress = routeActProgress.get(entry.act);
            const actButtonClassName = [
              isSelectedAct ? 'button-primary' : 'button-secondary',
              isCurrentAct ? 'is-current-act' : ''
            ].filter(Boolean).join(' ');

            return (
              <button
                key={entry.key}
                type="button"
                className={actButtonClassName}
                aria-current={isCurrentAct ? 'location' : undefined}
                aria-pressed={isSelectedAct}
                data-route-act={actColor(entry.act)}
                title={progress?.total ? `${entry.label} · ${progress.currentCount}/${progress.total}` : undefined}
                onClick={() => {
                  setRouteFilterMode('all'); setSelectedAct(entry.act); setMapLocateRequest(0);
                }}
              >
                <span className="route-act-button-label">{entry.label}</span>
                  <span className="route-act-mini" aria-hidden="true"><i style={{ width: `${progress?.percent ?? 0}%` }} /></span>
              </button>
            );
          })}
          </div>
          <div className="route-toolbar-context" aria-label={t('companion.routeToolbarContext')}>
            <span>
              <small>{t('companion.routeToolbarNow')}</small>
              <strong>{currentRouteZone ? formatRouteCardTitle(currentRouteZone.guide, language, names) : routeProgressLeftLabel}</strong>
            </span>
            <span>
              <small>{t('companion.routeToolbarProgress')}</small>
              <strong>{t('companion.routeProgressComplete', {
                current: Math.min(routeProgressTotal, routeProgressCurrentCount),
                total: routeProgressTotal
              })}</strong>
            </span>
            <span>
              <small>{t('companion.routeToolbarBonusZones')}</small>
              <strong>{routeBonusZoneCount}</strong>
            </span>
          </div>
        </div>
        <RouteTabControls language={language} filterMode={globalRouteSearch ? 'all' : routeFilterMode} searchQuery={routeSearchQuery}
          resultState={{ shownCount: visibleRouteCardModels.length, totalCount: routeCardModels.length, hasCurrentCard: routeCardModels.some((model) => model.entry.status === 'current') }}
          canJumpCurrent={Boolean(snapshot.currentGuideEntry?.id && routeActs.some((entry) => entry.zones.some((zone) => zone.guide.id === snapshot.currentGuideEntry?.id)))}
          onFilterChange={setRouteFilterMode} onSearchChange={setRouteSearchQuery} onJumpCurrent={useRouteMap ? locateCurrentMapZone : focusCurrentZone} />
      </section>

      <div className="route-map-view-switch" role="group" aria-label={language === 'ru' ? 'Вид маршрута' : 'Route view'}>
        <span>{language === 'ru' ? 'Вид маршрута' : 'Route view'}</span>
        <button type="button" className={!useRouteMap ? 'button-primary' : 'button-secondary'} aria-pressed={!useRouteMap} onClick={() => setRouteViewMode('list')}>
          <UiIcon name="menu" /> {language === 'ru' ? 'Список' : 'List'}
        </button>
        <button type="button" className={useRouteMap ? 'button-primary' : 'button-secondary'} aria-pressed={useRouteMap} onClick={() => setRouteViewMode('map')} disabled={!canUseRouteMap || globalRouteSearch} title={!canUseRouteMap ? (language === 'ru' ? 'Карта недоступна для этого этапа' : 'Map is unavailable for this stage') : globalRouteSearch ? (language === 'ru' ? 'Очистите поиск по всей кампании' : 'Clear campaign-wide search') : undefined}>
          <UiIcon name="map" /> {language === 'ru' ? 'Карта' : 'Map'}
        </button>
        {!canUseRouteMap && <small className="route-map-unavailable">{language === 'ru' ? 'Карта недоступна для этого этапа' : 'Map unavailable for this stage'}</small>}
        {globalRouteSearch && <small className="route-map-unavailable">{language === 'ru' ? 'Для карты очистите поиск' : 'Clear search to view the map'}</small>}
      </div>

      {useRouteMap && selectedRouteAct === 5 && campaignProfile === 'legacy-0.5' ? (
        <InterludeAtlas
          key={`interludes-${mapLocateRequest}`}
          language={language}
          names={names}
          zones={routeCardModels}
          currentGuideId={selectedRouteAct === nowAct ? snapshot.currentGuideEntry?.id ?? null : null}
          visitedGuideIds={snapshot.config.visitedZones.map((entry) => entry.zoneId)}
          matchingIds={visibleRouteCardModels.map((model) => model.entry.guide.id)}
          confirmedChapters={{
            khari: hasConfirmedInterludeBranch(snapshot.config, 'khari'),
            kriar: hasConfirmedInterludeBranch(snapshot.config, 'kriar'),
            ogham: hasConfirmedInterludeBranch(snapshot.config, 'ogham')
          }}
          canLocateCurrent={canLocateCurrentMap}
          onLocateCurrent={locateCurrentMapZone}
          focusCurrentGuideId={mapLocateRequest > 0 ? snapshot.currentGuideEntry?.id : null}
          onShowList={() => setRouteViewMode('list')}
        />
      ) : useRouteMap ? (
        <ActRouteMap
          key={`${selectedRouteAct}-${mapLocateRequest}`}
          act={selectedRouteAct as 1 | 2 | 3 | 4 | 5 | 6}
          language={language}
          names={names}
          zones={routeCardModels}
          currentGuideId={selectedRouteAct === nowAct ? snapshot.currentGuideEntry?.id ?? null : null}
          matchingIds={visibleRouteCardModels.map((model) => model.entry.guide.id)}
          canLocateCurrent={canLocateCurrentMap}
          onLocateCurrent={locateCurrentMapZone}
          onShowList={() => setRouteViewMode('list')}
          visitedIds={routeVisitedIds}
          bonusPulse={routeFeedback.bonus > 0 ? { token: routeFeedback.bonus, ids: routeFeedback.bonusIds } : undefined}
        />
      ) : (<>
      <section className="companion-block route-progress-rail-card" aria-label={t('companion.routeProgressTitle')}>
        <div className="route-progress-rail-header">
          <div>
            <p className="eyebrow">{t('companion.routeProgressTitle')}</p>
            <strong>{formatActTitle(selectedRouteAct, language, campaignProfile)}</strong>
          </div>
          <span>{t('companion.routeProgressComplete', {
            current: Math.min(routeProgressTotal, routeProgressCurrentCount),
            total: routeProgressTotal
          })}</span>
        </div>
        {routeProgressTotal > 0 && <div className="route-list-segments" role="group" aria-label={routeText('Состояния зон акта', 'Act zone states')}>
          {selectedRouteProgress.segments.map((segment, index) => <span key={segment.id}
            className={`route-list-segment is-${segment.status}${segment.counted ? ' is-counted' : ''}`}
            title={`${formatRouteCardTitle(selectedActZones[index].guide, language, names)} · ${getRouteListStatusLabel(segment.status, language)}`}
            aria-label={`${formatRouteCardTitle(selectedActZones[index].guide, language, names)} · ${getRouteListStatusLabel(segment.status, language)}`} />)}
        </div>}
        <div className="route-list-legend">
          <span><i className="is-counted" />{routeText('Посещено / отмечено', 'Visited / marked')}</span>
          <span><i className="is-current" />{routeText('Текущая', 'Current')}</span>
          <span><i className="is-missed" />{routeText('Проверить', 'Review')}</span>
          <span><i />{routeText('Впереди', 'Ahead')}</span>
        </div>
        <div className="route-progress-endpoints">
          <span>{routeProgressLeftLabel}</span>
          {nextRouteName && <span>{t('companion.routeProgressNext', { zone: nextRouteName })}</span>}
          {!nextRouteName && routeProgressTotal === 0 && <span>{routeText('Маршрут пока не заполнен', 'Route not available yet')}</span>}
        </div>
      </section>

      <section className="companion-block companion-route-list-card">
        <h3>{globalRouteSearch ? (language === 'ru' ? 'Результаты по всей кампании' : 'Results across the campaign') : formatActTitle(selectedRouteAct, language, campaignProfile)}</h3>
        <div className="route-overview-list route-overview-grid">
          {visibleRouteCardModels.map((model) => {
            const { entry } = model;
            const isFocusedRouteZone = focusedRouteZoneId === entry.guide.id;
            const isRouteCardExpanded = expandedRouteCards[entry.guide.id] === true;
            const routeLabels = isRouteCardExpanded ? model.allRouteLabels : model.visibleRouteLabels;
            const hasUnclaimedBonus = hasUnclaimedVisitedBonus(routeVisitedIds.has(entry.guide.id), entry.status, model.bonusRewards);

            return (
              <article
                id={`route-zone-${entry.guide.id}`}
                key={entry.guide.id}
                className={`route-overview-card status-${entry.status}${model.isRouteNext ? ' is-route-next' : ''}${model.hasBonusRewards ? ' has-route-bonuses' : ''}${isFocusedRouteZone ? ' is-focus-flash' : ''}${hasUnclaimedBonus ? ' has-unclaimed-bonus' : ''}`}
                aria-current={entry.status === 'current' ? 'location' : undefined}
              >
                <div className="route-overview-header">
                  <span className="route-step-index">{model.indexLabel}</span>
                  <strong className="route-zone-name">{model.routeCardTitle}</strong>
                  <div className="route-list-card-meta">
                    <span className="route-list-state"><UiIcon name={entry.status === 'current' ? 'compass' : entry.status === 'missed' ? 'alert-triangle' : entry.status === 'pending' ? 'circle' : 'check'} />{getRouteListStatusLabel(entry.status, language)}</span>
                    <span className="route-rec-badge">{t('companion.routeCardLevel', { level: model.recommendedLevelLabel })}</span>
                    {globalRouteSearch && <small className="route-search-act">{formatActTitle(entry.guide.act, language, campaignProfile)}</small>}
                  </div>
                </div>

                {model.visibleRouteLabels.length > 0 ? (
                  <>
                    <ul className="details-list compact-reward-list">
                      {routeLabels.map((item) => (
                        <li key={`${entry.guide.id}-${item}`}><UiIcon name={getRouteListTaskIcon(model.routeLabelTypes.get(item.trim()))} className="route-list-task-icon" /><span>{item}</span></li>
                      ))}
                    </ul>
                    {model.hiddenRouteLabelsCount > 0 && (
                      <button
                        className={`route-more-note route-more-toggle${isRouteCardExpanded ? ' is-expanded' : ''}`}
                        type="button"
                        onClick={() => toggleRouteCardExpanded(entry.guide.id)}
                        aria-expanded={isRouteCardExpanded}
                      >
                        {isRouteCardExpanded
                          ? t('companion.routeHideExtra')
                          : t('companion.routeMore', { count: model.hiddenRouteLabelsCount })}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="route-empty-note">{t('companion.routeEmpty')}</p>
                )}

                {hasUnclaimedBonus && <p className="route-unclaimed-note"><UiIcon name="alert-triangle" />{routeText('Есть неполученный бонус', 'Unclaimed permanent bonus')}</p>}
                <RouteCardBonusPanel bonuses={model.bonusRewards} language={language} pulse={routeFeedback.bonus > 0 ? { token: routeFeedback.bonus, ids: routeFeedback.bonusIds } : undefined} />

                {entry.missedItems.length > 0 && (
                  <p className="warning-inline route-warning-inline">
                    {t('companion.missedInline', {
                      items: model.missedItemTexts.join(', ')
                    })}
                  </p>
                )}
              </article>
            );
          })}
        </div>
        {visibleRouteCardModels.length === 0 && <p className="route-empty-note route-filter-empty">{campaignProfile === 'release-1.0' && (selectedRouteAct === 5 || selectedRouteAct === 6) && !globalRouteSearch
          ? (language === 'ru' ? 'Заготовка 1.0: локации и маршрут появятся после проверки игрового лога.' : '1.0 preview: areas and routes will be populated from verified game logs.')
          : getRouteFilterEmptyText({ language, filterMode: routeFilterMode, query: routeSearchQuery, shownCount: visibleRouteCardModels.length, totalCount: routeCardModels.length, hasCurrentCard: routeCardModels.some((model) => model.entry.status === 'current') })}</p>}
      </section>
      </>)}
    </div>
  ) : null;

  const activeZoneLabel = guideView?.zoneName ?? sceneName;
  const timerTab = activeTab === 'timer' ? (
    <CompanionTimer language={language} profile={campaignProfile} timer={activeDisplayRunTimer}
      elapsedMs={currentRunElapsed} countdownMs={countdownMs} nowAct={nowAct}
      actElapsedMs={currentActElapsed} zoneLabel={activeZoneLabel} sceneLabel={zoneRecognition.sceneLabel}
      rows={actTimeRows} longestZone={longestZones[0] ? { label: getDisplayZoneName(longestZones[0].zone_ru, language, names), elapsedMs: longestZones[0].elapsedMs } : null}
      actColors={config.overlayActColorsEnabled} effectsEnabled={config.overlayEffectsEnabled} feedback={timerSplitFeedback}
      actions={(
        <div className="timer-action-buttons">
          {activeDisplayRunTimer.status === 'running' ? (
            <button
              type="button"
              className="button-secondary timer-action-button"
              disabled={busy !== null}
              onClick={() =>
                runTask('pause-run', async () => {
                  await window.poe2Overlay.pauseRunTimer();
                })
              }
            >
              <UiIcon name="pause" />{t('common.pause')}
            </button>
          ) : activeDisplayRunTimer.status === 'paused' ? (
            <button
              type="button"
              className="button-primary timer-action-button"
              disabled={busy !== null}
              onClick={() =>
                runTask('resume-run', async () => {
                  await window.poe2Overlay.resumeRunTimer();
                })
              }
            >
              <UiIcon name="play" />{t('common.resume')}
            </button>
          ) : (
            <button
              type="button"
              className="button-primary timer-action-button"
              disabled={busy !== null}
              onClick={() =>
                runTask('start-run', async () => {
                  await window.poe2Overlay.startRunTimer();
                })
              }
            >
              <UiIcon name="play" />{t('common.start')}
            </button>
          )}
          <button
            type="button"
            className="button-secondary timer-action-button"
            disabled={busy !== null}
            onClick={() =>
              runTask('finish-run', async () => {
                await window.poe2Overlay.finishRunTimer();
              })
            }
          >
            <UiIcon name="flag" />{t('common.finish')}
          </button>
          <button
            type="button"
            className="button-danger timer-action-button"
            disabled={busy !== null}
            onClick={resetRunWithOptionalSave}
          >
            <UiIcon name="alert-triangle" />{t('common.reset')}
          </button>
        </div>
      )} />
  ) : null;

  const actTimesTab = activeTab === 'actTimes' ? (
    <CompanionActTimes language={language} profile={campaignProfile} rows={actTimeRows}
      elapsedMs={currentRunElapsed} status={activeDisplayRunTimer.status} nowAct={nowAct}
      actColors={config.overlayActColorsEnabled} effectsEnabled={config.overlayEffectsEnabled} feedback={timerSplitFeedback}
      actions={(
        <div className="cat-save-actions">
          <div className="cat-save-buttons">
            <button
              type="button"
              className="button-primary"
              disabled={busy !== null || !hasRunDataToSave}
              onClick={saveCurrentRun}
            >
              <UiIcon name="chest" />{busy === 'save-run' ? t('common.saving') : t('companion.saveCurrentRun')}
            </button>
            <button type="button" className="button-danger" disabled={busy !== null} onClick={resetRunWithOptionalSave}>
              <UiIcon name="alert-triangle" />{t('overlay.resetTimer')}
            </button>
          </div>
        </div>
      )} />
  ) : null;

  const remindersTab = activeTab === 'reminders' ? (
    <CompanionReminders snapshot={snapshot} language={language} nowAct={nowAct} />
  ) : null;

  const bonusesTab = activeTab === 'bonuses' ? (
    <CompanionBonuses snapshot={snapshot} language={language} names={names} nowAct={nowAct}
      busy={busy !== null} pulseIds={routeFeedback.bonusIds}
      onMark={(id, done) => runTask(`campaign-bonus-${id}`, () => window.poe2Overlay.setCampaignBonusDone(id, done))}
      onChoice={(id, value) => runTask(`campaign-choice-${id}`, () => window.poe2Overlay.setCampaignBonusChoice(id, value))}
      onReset={() => runTask('reset-campaign-bonuses', () => window.poe2Overlay.resetCampaignBonuses())} />
  ) : null;

  const summaryContent = activeTab === 'summary' && activeDisplayRunTimer.status === 'finished' ? (
    renderFinishedResults(config.runTimer, config.lastRunSummary, isComparableFinishedRun(config.runTimer, campaignProfile) ? bestSavedRun : null, language, snapshot.guideEntries, campaignProfile, names)
  ) : activeTab === 'summary' ? (
    <div className="summary-results-dashboard">
      {renderLiveSummary(
        currentRunElapsed,
        activeDisplayRunTimer.status,
        getCompletedActCount(actTimeRows, campaignProfile),
        nowAct === null ? '—' : formatActTitle(nowAct, language, campaignProfile),
        currentActElapsed !== null ? formatDuration(currentActElapsed) : t('common.notAvailable'),
        longestZones[0] ?? null,
        language,
        campaignProfile, names
      )}

      <section className="companion-block summary-longest-card summary-diagnostic-card">
        <div className="summary-section-heading">
          <h3><UiIcon name="timer" />{t('companion.longestZones')}</h3>
          <span>{t('companion.summaryDiagnostic')}</span>
        </div>
        {renderLongestZoneList(longestZones, language, t('companion.zoneHistoryEmpty'), names)}
      </section>
    </div>
  ) : null;

  const summaryTab = activeTab === 'summary' ? (
    <div className="companion-tab-layout companion-summary-layout recap-dashboard" data-act={actColor(nowAct)} data-fx={config.overlayEffectsEnabled ? undefined : 'off'}>
      <div className="summary-scroll-body summary-scroll-body--full">
        {summaryContent}
        {activeDisplayRunTimer.status === 'finished' && config.lastRunSummary && <section className="companion-block">
          {isComparableFinishedRun(config.runTimer, campaignProfile) && config.lastRunSummary.isNewPb && <RunAchievement key={config.lastRunSummary.finishedAt} kind="record" language={language} effects={config.overlayEffectsEnabled} intensity={config.visualFxIntensity} />}
          <RunSharePanel key={config.lastRunSummary.finishedAt} runId={null} language={language} />
        </section>}
        {config.runTimer.mixedCampaignProfiles
          ? <p className="helper-text">{language === 'ru' ? 'Профиль изменён во время забега. Время сохранено, но сравнение и рекорды отключены до нового забега.' : 'Campaign profile changed during the run. Time is preserved, but comparisons and records are disabled until a new run.'}</p>
          : renderBestComparison(runHistory, currentRunElapsed, actTimeRows.filter(row => getConfirmedActSplits(config.runTimer).some(split => split.act === row.act)), language, campaignProfile, isComparableFinishedRun(config.runTimer, campaignProfile))}
        <RunHistoryDetailPanel
          history={runHistory}
          historySignature={runHistorySignature}
          language={language}
          names={names}
          onRestore={restoreSavedRun}
          onDelete={deleteSavedRun}
        />
      </div>
    </div>
  ) : null;

  const renderRunConfirmDialog = () => {
    if (!runConfirmDialog) {
      return null;
    }

    const dialogTitle = runConfirmDialog.type === 'reset'
      ? t('companion.resetDialogTitle')
      : runConfirmDialog.type === 'restore'
        ? t('companion.restoreDialogTitle')
        : t('companion.deleteDialogTitle');
    const dialogMessage = runConfirmDialog.type === 'reset'
      ? t('companion.resetDialogMessage')
      : runConfirmDialog.type === 'restore'
        ? t('companion.restoreDialogMessage')
        : t('companion.deleteDialogMessage');

    return (
      <div className="companion-modal-backdrop no-drag" role="presentation">
        <section className="companion-modal-card" role="dialog" aria-modal="true" aria-labelledby="run-confirm-title">
          <div className="companion-modal-header">
            <div>
              <p className="eyebrow">{t('companion.runDialogEyebrow')}</p>
              <h3 id="run-confirm-title">{dialogTitle}</h3>
            </div>
            <button className="button-secondary companion-modal-close" type="button" onClick={closeRunConfirmDialog}>
              <UiIcon name="close" />
            </button>
          </div>
          <p className="helper-text companion-modal-message">{dialogMessage}</p>

          {runConfirmDialog.type === 'reset' ? (
            <div className="button-row companion-modal-actions">
              <button
                className="button-primary"
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  closeRunConfirmDialog();
                  void saveAndResetRun();
                }}
              >
                {t('companion.saveAndResetRun')}
              </button>
              <button
                className="button-danger"
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  closeRunConfirmDialog();
                  void resetRunWithoutSaving();
                }}
              >
                {t('companion.resetWithoutSaving')}
              </button>
              <button className="button-secondary" type="button" onClick={closeRunConfirmDialog}>
                {t('common.cancel')}
              </button>
            </div>
          ) : runConfirmDialog.type === 'restore' ? (
            <div className="button-row companion-modal-actions">
              <button
                className="button-primary"
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  const { runId } = runConfirmDialog;
                  closeRunConfirmDialog();
                  void confirmRestoreSavedRun(runId);
                }}
              >
                {t('companion.continueSavedRun')}
              </button>
              <button className="button-secondary" type="button" onClick={closeRunConfirmDialog}>
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <div className="button-row companion-modal-actions">
              <button
                className="button-danger"
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  const { runId } = runConfirmDialog;
                  closeRunConfirmDialog();
                  void confirmDeleteSavedRun(runId);
                }}
              >
                {t('companion.deleteSavedRun')}
              </button>
              <button className="button-secondary" type="button" onClick={closeRunConfirmDialog}>
                {t('common.cancel')}
              </button>
            </div>
          )}
        </section>
      </div>
    );
  };

  const sectionLabels: Record<CompanionSection, string> = {
    zone: t('companion.sections.zone'),
    route: t('companion.sections.route'),
    progress: t('companion.sections.progress'),
    run: t('companion.sections.run')
  };
  const tabLabels: Record<CompanionTab, string> = {
    zone: t('companion.tabs.zone'),
    route: t('companion.tabs.route'),
    bonuses: t('companion.tabs.bonuses'),
    reminders: t('companion.tabs.reminders'),
    timer: t('companion.tabs.timer'),
    actTimes: t('companion.tabs.actTimes'),
    summary: t('companion.tabs.summary')
  };

  const tabContent = {
    zone: zoneTab,
    route: routeTab,
    timer: timerTab,
    actTimes: actTimesTab,
    reminders: remindersTab,
    bonuses: bonusesTab,
    summary: summaryTab
  } satisfies Record<CompanionTab, ReactNode>;

  return (
    <main className={`settings-page companion-page fx-${config.overlayEffectsEnabled ? config.visualFxIntensity : 'off'} ${getAppThemeClassName(config.theme)}`}>
      <CompanionHeader
        appName={t('common.appName')}
        title={t('companion.title')}
        intro={t('companion.intro')}
        status={zoneRecognition}
        theme={config.theme}
        busy={busy !== null}
        labels={{
          info: t('common.info'),
          community: t('common.community'),
          support: t('common.support'),
          settings: t('common.settings'),
          reportIssue: t('common.reportIssue'),
          close: t('common.close'),
          more: t('companion.moreActions'),
          themeToggle: t('companion.switchTheme', {
            theme: config.theme === 'dark_fantasy'
              ? t('appTheme.classic')
              : t('appTheme.darkFantasy')
          })
        }}
        onInfo={() => { void runTask('open-info', () => window.poe2Overlay.openInfo()); }}
        onCommunity={() => { void runTask('open-community', () => window.poe2Overlay.openCommunity()); }}
        onSupport={() => { void runTask('open-support', () => window.poe2Overlay.openSupport()); }}
        onSettings={() => { void runTask('open-settings', () => window.poe2Overlay.openSettings()); }}
        onToggleTheme={() => {
          void runTask('toggle-theme', () => window.poe2Overlay.updateSettings({
            theme: config.theme === 'dark_fantasy' ? 'classic' : 'dark_fantasy',
            themePreferencePrompted: true
          }));
        }}
        onReportIssue={() => { void runTask('open-report-issue', () => window.poe2Overlay.openReportIssue()); }}
        onClose={() => window.close()}
      />

      <section className="settings-shell companion-shell">
        <CompanionNavigation
          activeSection={activeSection}
          activeTab={activeTab}
          language={language}
          sectionLabels={sectionLabels}
          tabLabels={tabLabels}
          indicators={navigationCounts}
          onSectionChange={selectSection}
          onTabChange={selectTab}
        >
          {taskError && <p className="helper-text" role="alert">{language === 'ru' ? 'Не удалось выполнить действие. Повтори попытку.' : 'Action failed. Please try again.'}</p>}
          <CompanionFeedback snapshot={snapshot} language={language} saveNotice={runSaveNotice} onResults={openResults} />
          <div
            ref={tabMotionRef}
            className={`companion-tab-body${activeTab === 'zone' ? ' is-zone-run-hub' : ''}`}
            key={activeTab}
          >
            {tabContent[activeTab]}
          </div>
        </CompanionNavigation>
      </section>
      {renderRunConfirmDialog()}
      <CompanionLaunchSplash language={language} intensity={config.overlayEffectsEnabled ? config.visualFxIntensity : 'off'} />
    </main>
  );
}
