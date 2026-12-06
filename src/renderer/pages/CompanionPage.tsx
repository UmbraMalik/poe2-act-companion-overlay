import type { GameNamesLanguage } from '../../shared/types';
import { resolveGameNamesLanguage } from '../../shared/game-names-language';
import {
  isCampaignBonusInProfile, isLegacyInterludeAct
} from '../../shared/campaign-profile';
import {
  getCampaignBonusChoiceOptions,
  getSelectedCampaignBonusChoice,
  getCampaignBonusTotals
} from '../../shared/campaign-bonus-choice';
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
  getDismissedReminderHistory,
  getLongestZones,
  getNearestPowerSpike,
  getRouteActs,
  getSceneDisplayName,
  getUpcomingVendorReminders,
  type ActTimeRow
} from '../companion-helpers';
import {
  formatDuration
} from '../utils';
import {
  getCampaignBonusView,
  getDisplayZoneName,
  getGuideView,
  getGuideZoneName,
  translateDataText
} from '../../i18n/data';
import {
  getCampaignBonusProvenanceView
} from '../../shared/campaign-bonus-provenance';
import {
  translate
} from '../../i18n/translations';
import { formatCampaignActLabel, getCampaignBonusGroupKey } from '../../i18n/campaign-labels';
import {
  getCampaignActCount
} from '../../shared/campaign-profile';
import {
  isEndgameT15Act
} from '../../shared/timers';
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
  UiIcon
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
  CampaignBonusDefinition,
  CampaignBonusProgress,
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

const ROUTE_FEEDBACK_INPUT = { xpGapStatus: null, upcomingOverlayReminders: [] };

type CompanionTab = CompanionNavigationTab;
type RunConfirmDialog =
  | { type: 'reset' }
  | { type: 'restore'; runId: string }
  | { type: 'delete'; runId: string }
  | null;

type BonusFeedbackState = {
  id: string;
  tone: 'done' | 'pending';
};

type TimerSplitFeedbackState = {
  id: number;
  text: string;
};






const EMPTY_CAMPAIGN_BONUS_PROGRESS: Record<string, CampaignBonusProgress> = {};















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

function formatActTimeStatus(status: ActTimeRow['status'], language: AppLanguage) {
  return status === 'finished'
    ? translate(language, 'companion.actStatusFinished')
    : translate(language, 'companion.actStatusCurrent');
}

function getReminderStateClass(level: number, currentLevel: number | null, isHighlighted = false): string {
  if (isHighlighted) {
    return 'is-current';
  }

  if (currentLevel === null) {
    return 'is-upcoming';
  }

  if (level < currentLevel) {
    return 'is-completed';
  }

  if (level === currentLevel) {
    return 'is-current';
  }

  return 'is-upcoming';
}

function renderActTimeTable(rows: ActTimeRow[], emptyMessage: string, language: AppLanguage) {
  if (rows.length === 0) {
    return <p className="helper-text">{emptyMessage}</p>;
  }

  return (
    <div className="compact-table-wrap">
      <table className="compact-table">
        <thead>
          <tr>
            <th>{translate(language, 'route.act', { act: '' }).trim()}</th>
            <th>{translate(language, 'companion.timerTitle')}</th>
            <th>{translate(language, 'common.status')}</th>
            <th>{translate(language, 'common.summary')} / {translate(language, 'companion.totalTime')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`act-time-${row.act}`}>
              <td>{formatActLabel(row.act, language)}</td>
              <td>{formatDuration(row.elapsedMs)}</td>
              <td>{formatActTimeStatus(row.status, language)}</td>
              <td>{formatDuration(row.totalElapsedMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function getCompletedActCount(rows: ActTimeRow[], profile: CampaignProfile = 'legacy-0.5'): number {
  return rows.filter((row) => row.status === 'finished' && !isEndgameT15Act(row.act, profile)).length;
}

function getSlowestActRow(rows: ActTimeRow[]): ActTimeRow | null {
  return rows.length > 0
    ? [...rows].sort((left, right) => right.elapsedMs - left.elapsedMs)[0]
    : null;
}

function getAverageActElapsedMs(rows: ActTimeRow[], profile: CampaignProfile = 'legacy-0.5'): number | null {
  const finishedRows = rows.filter((row) => row.status === 'finished' && row.elapsedMs > 0 && !isEndgameT15Act(row.act, profile));

  if (finishedRows.length === 0) {
    return null;
  }

  return Math.round(finishedRows.reduce((total, row) => total + row.elapsedMs, 0) / finishedRows.length);
}

function formatActLabel(act: number, language: AppLanguage, profile: CampaignProfile = 'legacy-0.5'): string {
  return formatCampaignActLabel(act, language, profile);
}

function formatCurrentSegmentMetric(row: ActTimeRow | null, language: AppLanguage, profile: CampaignProfile = 'legacy-0.5'): string {
  if (!row) {
    return translate(language, 'companion.noCurrentAct');
  }

  if (isLegacyInterludeAct(row.act, profile)) {
    return translate(language, 'companion.currentInterludeMetric');
  }

  return isEndgameT15Act(row.act, profile)
    ? translate(language, 'route.endgameToT15')
    : translate(language, 'companion.currentActMetric', { act: row.act });
}

function renderMetricCard(
  label: string,
  value: string,
  hint?: string | null,
  variant?: 'accent' | 'muted'
) {
  return (
    <div className={`run-metric-card ${variant ? `is-${variant}` : ''}`.trim()}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function renderActTimeCards(rows: ActTimeRow[], emptyMessage: string, language: AppLanguage, profile: CampaignProfile = 'legacy-0.5') {
  if (rows.length === 0) {
    return <p className="helper-text">{emptyMessage}</p>;
  }

  return (
    <div className="act-split-table" role="table" aria-label={translate(language, 'companion.actSplitCards')}>
      <div className="act-split-table-head" role="row">
        <span role="columnheader">{translate(language, 'companion.actColumn')}</span>
        <span role="columnheader">{translate(language, 'companion.segmentTime')}</span>
        <span role="columnheader">{translate(language, 'companion.cumulativeTime')}</span>
        <span role="columnheader">{translate(language, 'common.status')}</span>
      </div>
      {rows.map((row, index) => {
        const statusLabel = formatActTimeStatus(row.status, language);
        const isCurrent = row.status === 'current';

        return (
          <div key={`act-time-row-${row.act}`} className={`act-split-row ${isCurrent ? 'is-current' : 'is-finished'}`} role="row">
            <span className="act-split-act" role="cell">
              <small>{String(index + 1).padStart(2, '0')}</small>
              <strong>{formatActLabel(row.act, language, profile)}</strong>
            </span>
            <strong className="act-split-time" role="cell">{formatDuration(row.elapsedMs)}</strong>
            <span className="act-split-total" role="cell">{formatDuration(row.totalElapsedMs)}</span>
            <span className="act-time-status-pill" role="cell">{statusLabel}</span>
          </div>
        );
      })}
    </div>
  );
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

  return (
    <ol className="longest-zone-list">
      {longestZones.map((entry, index) => (
        <li key={`${entry.zoneId}-${entry.enteredAt}`}>
          <span className="longest-zone-rank">#{index + 1}</span>
          <span className="longest-zone-name">{getDisplayZoneName(entry.zone_ru, language, names)}</span>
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
  const candidates = history.filter((entry) => entry.campaignProfile === profile && entry.totalElapsedMs > 0);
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

function renderActTimesDashboard(
  rows: ActTimeRow[],
  totalElapsedMs: number,
  emptyMessage: string,
  language: AppLanguage,
  profile: CampaignProfile
) {
  const completedActCount = getCompletedActCount(rows, profile);
  const slowestAct = getSlowestActRow(rows);
  const averageActElapsedMs = getAverageActElapsedMs(rows, profile);
  const currentAct = rows.find((row) => row.status === 'current') ?? rows[rows.length - 1] ?? null;

  return (
    <div className="act-times-dashboard">
      <section className="companion-block act-times-hero-card">
        <div>
          <h3>{translate(language, 'companion.actTimesTitle')}</h3>
          <p className="helper-text">{translate(language, 'companion.actTimesIntro')}</p>
        </div>
        <div className="run-metric-grid">
          {renderMetricCard(
            translate(language, 'companion.totalTime'),
            formatDuration(totalElapsedMs),
            translate(language, 'companion.totalTimeHint'),
            'accent'
          )}
          {renderMetricCard(
            translate(language, 'companion.completedActs'),
            `${completedActCount} / ${getCampaignActCount(profile)}`,
            formatCurrentSegmentMetric(currentAct, language, profile)
          )}
          {renderMetricCard(
            translate(language, 'companion.longestAct'),
            slowestAct ? formatDuration(slowestAct.elapsedMs) : '—',
            slowestAct ? formatActLabel(slowestAct.act, language, profile) : translate(language, 'companion.noActSplits')
          )}
          {renderMetricCard(
            translate(language, 'companion.averageAct'),
            averageActElapsedMs !== null ? formatDuration(averageActElapsedMs) : '—',
            translate(language, 'companion.finishedActsOnly'),
            'muted'
          )}
        </div>
      </section>

      <section className="companion-block act-times-card-list">
        <div className="summary-section-heading">
          <h3>{translate(language, 'companion.actSplitCards')}</h3>
          <span>{translate(language, 'companion.completedActs')}: {completedActCount} / {getCampaignActCount(profile)}</span>
        </div>
        {renderActTimeCards(rows, emptyMessage, language, profile)}
      </section>
    </div>
  );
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
            <span role="cell">{formatDuration(row.elapsedMs)}</span>
            <span role="cell">{formatDuration(row.totalElapsedMs)}</span>
            <small role="cell" className={delta === null ? '' : getDeltaClass(delta)}>
              {delta === null ? '—' : formatDelta(delta)}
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
  profile: CampaignProfile
) {
  const bestRun = getBestSavedRun(history, profile);

  if (!bestRun) {
    return null;
  }

  const bestRows = getSavedRunActRows(bestRun);
  const bestRowsByAct = new Map(bestRows.map((row) => [row.act, row]));
  const currentRowsByAct = new Map(currentRows.map((row) => [row.act, row]));
  const acts = Array.from(new Set([...bestRowsByAct.keys(), ...currentRowsByAct.keys()])).sort((left, right) => left - right);
  const totalDelta = currentElapsedMs - bestRun.totalElapsedMs;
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
        <h3>{translate(language, 'companion.bestComparisonTitle')}</h3>
        <span>{translate(language, 'companion.runCompareBestDate', { date: formatSavedRunDate(bestRun.savedAt, language) })}</span>
      </div>
      <div className="summary-compare-lead">
        <strong className={getDeltaClass(totalDelta)}>{formatBestDeltaLabel(totalDelta, language)}</strong>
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

function renderCompactReminderList(
  items: { id: string; level: number; title: string; items?: string[] }[],
  language: AppLanguage,
  currentLevel: number | null,
  limit?: number,
  highlightedId?: string | null
) {
  const visible = typeof limit === 'number' ? items.slice(0, limit) : items;

  if (visible.length === 0) {
    return <p className="helper-text">{translate(language, 'companion.remindersEmpty')}</p>;
  }

  return (
    <ul className="reminder-list">
      {visible.map((entry) => {
        const isHighlighted = highlightedId === entry.id;
        const stateClass = getReminderStateClass(entry.level, currentLevel, isHighlighted);

        return (
          <li key={entry.id} className={`reminder-item ${isHighlighted ? 'is-nearest' : ''} ${stateClass}`}>
            <div className="reminder-line">
              <span className="reminder-level">{translate(language, 'common.level')} {entry.level}</span>
              <span className="reminder-title">{translateDataText(entry.title, language)}</span>
              {isHighlighted && <span className="reminder-badge">{translate(language, 'overlay.currentBadge')}</span>}
            </div>
            {entry.items && entry.items.length > 0 && (
              <ul className="reminder-sublist">
                {entry.items.slice(0, 3).map((item) => (
                  <li key={`${entry.id}-${item}`}>{translateDataText(item, language)}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function getUniqueReminderList(items: { id: string; level: number; title: string; items?: string[] }[]) {
  const seen = new Set<string>();

  return items.filter((entry) => {
    const key = `${entry.level}:${entry.title.toLocaleLowerCase('ru')}`;
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function renderVendorCheckpointGrid(
  items: { id: string; level: number; title: string; items?: string[] }[],
  language: AppLanguage,
  currentLevel: number | null
) {
  if (items.length === 0) {
    return <p className="helper-text">{translate(language, 'companion.remindersEmpty')}</p>;
  }

  return (
    <div className="vendor-checkpoint-grid">
      {items.map((entry) => {
        const stateClass = getReminderStateClass(entry.level, currentLevel);

        return (
          <div key={entry.id} className={`vendor-checkpoint ${stateClass}`}>
            <span>{translate(language, 'common.level')} {entry.level}</span>
            <strong>{translateDataText(entry.title, language)}</strong>
          </div>
        );
      })}
    </div>
  );
}

function renderPowerSpikeTimeline(
  items: { id: string; level: number; title: string; items?: string[] }[],
  language: AppLanguage,
  currentLevel: number | null,
  highlightedId?: string | null
) {
  const visible = [...items].sort((left, right) => left.level - right.level);

  if (visible.length === 0) {
    return <p className="helper-text">{translate(language, 'companion.remindersEmpty')}</p>;
  }

  return (
    <ol className="power-spike-timeline">
      {visible.map((entry) => {
        const isHighlighted = highlightedId === entry.id;
        const isPast = currentLevel !== null && entry.level < currentLevel;
        const isFuture = currentLevel !== null && entry.level > currentLevel;

        return (
          <li
            key={entry.id}
            className={[
              'power-spike-timeline-item',
              isHighlighted ? 'is-nearest' : '',
              isPast ? 'is-past' : '',
              isFuture ? 'is-future' : ''
            ].filter(Boolean).join(' ')}
          >
            <div className="power-spike-timeline-node" aria-hidden="true">
              <span className="power-spike-timeline-level">{entry.level}</span>
            </div>
            <div className="power-spike-timeline-card">
              <div className="power-spike-timeline-header">
                <span className="power-spike-timeline-label">
                  {translate(language, 'common.level')} {entry.level}
                </span>
                {isHighlighted && <span className="reminder-badge">{translate(language, 'overlay.currentBadge')}</span>}
              </div>
              <strong>{translateDataText(entry.title, language)}</strong>
              {entry.items && entry.items.length > 0 && (
                <ul className="power-spike-timeline-list">
                  {entry.items.slice(0, 3).map((item) => (
                    <li key={`${entry.id}-${item}`}>{translateDataText(item, language)}</li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function getBonusCategoryLabel(
  category: CampaignBonusDefinition['category'],
  language: AppLanguage
): string {
  switch (category) {
    case 'weapon_set_passive':
      return translate(language, 'companion.bonusCategories.weapon_set_passive');
    case 'resistance':
      return translate(language, 'companion.bonusCategories.resistance');
    case 'spirit':
      return translate(language, 'companion.bonusCategories.spirit');
    case 'life':
      return translate(language, 'companion.bonusCategories.life');
    case 'mana':
      return translate(language, 'companion.bonusCategories.mana');
    case 'choice':
      return translate(language, 'companion.bonusCategories.choice');
    case 'utility':
      return translate(language, 'companion.bonusCategories.utility');
    default:
      return translate(language, 'companion.bonusCategories.default');
  }
}

function renderSummaryStat(label: string, value: string, hint?: string, className?: string) {
  return (
    <div className={`summary-stat ${className ?? ''}`.trim()}>
      <span>{label}</span>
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
        <span className="eyebrow">{translate(language, 'companion.summaryLiveTitle')}</span>
        <strong>{formatDuration(totalElapsedMs)}</strong>
        <span className={`timer-status-pill summary-status-pill is-${status}`}>{statusLabel}</span>
      </div>
      <div className="summary-result-facts">
        {renderSummaryStat(translate(language, 'common.status'), statusLabel)}
        {renderSummaryStat(translate(language, 'companion.completedActs'), `${completedActCount} / ${getCampaignActCount(profile)}`)}
        {renderSummaryStat(translate(language, 'companion.currentAct'), currentActLabel, currentActElapsedLabel)}
        {renderSummaryStat(
          translate(language, 'companion.longestZone'),
          longestZone ? formatDuration(longestZone.elapsedMs) : '—',
          longestZone ? getDisplayZoneName(longestZone.zone_ru, language, names) : translate(language, 'companion.zoneHistoryEmpty'),
          'is-muted'
        )}
      </div>
    </section>
  );
}

function renderFinishedResults(summary: RunSummary | null, bestRun: SavedRunHistoryEntry | null, language: AppLanguage, guides: GuideEntry[], profile: CampaignProfile, names?: GameNamesLanguage) {
  if (!summary) {
    return <p className="helper-text">{translate(language, 'companion.summaryEmpty')}</p>;
  }

  const actTimeRows = getActTimeRowsFromSplits(summary.actSplits, summary.totalElapsedMs);
  const completedActCount = getCompletedActCount(actTimeRows, profile);
  const slowestAct = getSlowestActRow(actTimeRows);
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
          <span className="eyebrow">{translate(language, 'companion.summaryResultTitle')}</span>
          <strong>{formatDuration(summary.totalElapsedMs)}</strong>
          <small className={summary.isNewPb ? 'delta-good' : ''}>
            {summary.isNewPb ? translate(language, 'companion.newRecord') : translate(language, 'companion.noRecordUpdate')}
          </small>
        </div>
        <div className="summary-result-facts">
          {renderSummaryStat(translate(language, 'companion.completedActs'), `${completedActCount} / ${getCampaignActCount(profile)}`)}
          {renderSummaryStat(translate(language, 'companion.pauses'), String(summary.pauseCount), translate(language, 'companion.pauseCountHint'))}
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
        <h3>{language === 'ru' ? 'Проверка наград и заданий' : 'Rewards and quest verification'}</h3>
        <p className="helper-text">{language === 'ru'
          ? 'По отмеченным локациям. Отсутствие отметки не доказывает пропуск: игровые логи неполные. Время в городах не отслеживается.'
          : 'Based on visited zones. No checkmark does not prove an item was missed: game logs are incomplete. Town time is not tracked.'}</p>
        <div className="run-recap-verification-grid">
          <div><strong>{language === 'ru' ? 'Помечено пропущенным' : 'Marked as missed'}</strong>
            {summary.missedRequiredRewards.length ? <ul>{summary.missedRequiredRewards.map((value, index) => <li key={`${index}-${value}`}>{displayEvidence(value)}</li>)}</ul> : <p className="helper-text">{language === 'ru' ? 'Не зафиксированы' : 'None recorded'}</p>}
          </div>
          <div><strong>{language === 'ru' ? 'Не подтверждено получение' : 'Completion not confirmed'}</strong>
            {summary.unfinishedChecklistItems.length ? <ul>{summary.unfinishedChecklistItems.map((value, index) => <li key={`${index}-${value}`}>{displayEvidence(value)}</li>)}</ul> : <p className="helper-text">{language === 'ru' ? 'Нет записей' : 'No entries'}</p>}
          </div>
        </div>
      </section>

      <div className="summary-breakdown-grid">
        <section className="companion-block summary-act-breakdown-panel">
          <div className="summary-section-heading">
            <h3>{translate(language, 'companion.runBreakdownTitle')}</h3>
            {slowestAct && <span>{translate(language, 'companion.longestActShort', { act: formatActLabel(slowestAct.act, language, profile), time: formatDuration(slowestAct.elapsedMs) })}</span>}
          </div>
          {renderActBreakdownTable(actTimeRows, bestRows, translate(language, 'companion.actTimesEmptyFinished'), language, profile)}
        </section>

        <section className="companion-block summary-longest-card">
          <h3>{translate(language, 'companion.longestZones')}</h3>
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
    } : undefined
  );
  const [navigationState, setNavigationState] = useState<CompanionNavigationState>(() => {
    try {
      const stored = window.localStorage.getItem(COMPANION_NAVIGATION_STORAGE_KEY);
      return normalizeCompanionNavigationState(stored ? JSON.parse(stored) : null);
    } catch {
      return normalizeCompanionNavigationState(null);
    }
  });
  const activeTab = navigationState.activeTab;
  const activeSection = getCompanionSection(activeTab);
  const [selectedAct, setSelectedAct] = useState<ZoneAct | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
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
  const [bonusFeedback, setBonusFeedback] = useState<BonusFeedbackState | null>(null);
  const [timerSplitFeedback, setTimerSplitFeedback] = useState<TimerSplitFeedbackState | null>(null);
  const [expandedRouteCards, setExpandedRouteCards] = useState<Record<string, boolean>>({});
  const focusedRouteZoneTimeoutRef = useRef<number | null>(null);
  const bonusFeedbackTimeoutRef = useRef<number | null>(null);
  const runSaveNoticeTimeoutRef = useRef<number | null>(null);
  const timerSplitFeedbackTimeoutRef = useRef<number | null>(null);
  const previousActSplitRef = useRef<{ act: ZoneAct | null; elapsedMs: number | null } | null>(null);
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
    () => snapshot ? getRouteCardModels(routeZones, snapshot, language) : [],
    [routeZones, snapshot?.campaignBonuses, snapshot?.config.campaignBonusProgress, snapshot?.config.zoneProgress, language, names]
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
  const nearestPowerSpike = useMemo(
    () => snapshot
      ? getNearestPowerSpike(
        snapshot.powerSpikes,
        snapshot.config.currentLevel,
        99
      )
      : null,
    [snapshot?.powerSpikes, snapshot?.config.currentLevel]
  );
  const visibleActiveLevelReminder = useMemo(
    () => {
      const activeLevelReminder = snapshot?.activeLevelReminder ?? null;
      const currentLevel = snapshot?.config.currentLevel ?? null;
      return activeLevelReminder && (currentLevel === null || activeLevelReminder.level >= currentLevel)
        ? activeLevelReminder
        : null;
    },
    [snapshot?.activeLevelReminder, snapshot?.config.currentLevel]
  );
  const upcomingVendorReminders = useMemo(
    () => snapshot ? getUpcomingVendorReminders(snapshot.vendorCheckpoints, snapshot.config.currentLevel) : [],
    [snapshot?.vendorCheckpoints, snapshot?.config.currentLevel]
  );
  const dismissedReminders = useMemo(
    () => snapshot
      ? getDismissedReminderHistory(
        snapshot.vendorCheckpoints,
        snapshot.config.levelRemindersState.dismissed
      )
      : [],
    [snapshot?.vendorCheckpoints, snapshot?.config.levelRemindersState.dismissed]
  );
  const longestZones = useMemo(
    () => getLongestZones(snapshot?.config.zoneTimeHistory ?? []),
    [snapshot?.config.zoneTimeHistory]
  );
  const campaignBonusProgress: Record<string, CampaignBonusProgress> =
    snapshot?.config.campaignBonusProgress ?? EMPTY_CAMPAIGN_BONUS_PROGRESS;
  const campaignBonusTotals = useMemo(
    () => getCampaignBonusTotals(
      (snapshot?.campaignBonuses ?? []).filter((bonus) => isCampaignBonusInProfile(bonus, campaignProfile)),
      campaignBonusProgress
    ),
    [snapshot?.campaignBonuses, campaignBonusProgress, campaignProfile]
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
      ? getActTimeRowsFromSplits(displayRunTimer.actSplits, currentRunElapsed, {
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
  const routeTabActive = activeTab === 'route';
  const routeFeedback = useOverlayEventFeedback(snapshot, ROUTE_FEEDBACK_INPUT, !routeTabActive || !window.poe2Overlay);
  const reminderFlasks = useMemo(
    () => snapshot?.vendorCheckpoints.filter((entry) => entry.type === 'flasks' || entry.type === 'vendor_power_spike') ?? [],
    [snapshot?.vendorCheckpoints]
  );
  const reminderBases = useMemo(
    () => snapshot?.vendorCheckpoints.filter((entry) => entry.type === 'weapon_armor_bases' || entry.type === 'vendor_power_spike') ?? [],
    [snapshot?.vendorCheckpoints]
  );
  const filteredPowerSpikes = useMemo(
    () => snapshot?.powerSpikes ?? [],
    [snapshot?.powerSpikes]
  );
  const nearestReminderItems = useMemo(
    () => getUniqueReminderList([
      ...(visibleActiveLevelReminder ? [visibleActiveLevelReminder] : []),
      ...upcomingVendorReminders,
      ...(nearestPowerSpike ? [nearestPowerSpike] : [])
    ]).slice(0, 3),
    [visibleActiveLevelReminder, upcomingVendorReminders, nearestPowerSpike]
  );
  const bonusGroups = useMemo(
    () => (snapshot?.campaignBonuses ?? []).reduce<Record<string, CampaignBonusDefinition[]>>(
      (groups, bonus) => {
        if (!isCampaignBonusInProfile(bonus, campaignProfile)) return groups;
        const key = getCampaignBonusGroupKey(bonus.act, campaignProfile);
        groups[key] = [...(groups[key] ?? []), bonus];
        return groups;
      },
      {}
    ),
    [snapshot?.campaignBonuses, campaignProfile]
  );
  const bonusGroupOrder = useMemo(
    () => Object.keys(bonusGroups).sort((left, right) => {
      if (left === 'interlude') return 1;
      if (right === 'interlude') return -1;
      return Number(left) - Number(right);
    }),
    [bonusGroups]
  );
  const bonusColumnGroups = useMemo(() => {
    const columns: string[][] = [[], [], []];

    bonusGroupOrder.forEach((groupKey, index) => {
      columns[index % columns.length].push(groupKey);
    });

    return columns.filter((column) => column.length > 0);
  }, [bonusGroupOrder]);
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

  const splitSnapshotAct = snapshot ? getCurrentRouteAct(snapshot) : null;
  const splitNumericAct = typeof splitSnapshotAct === 'number' ? splitSnapshotAct : null;
  const splitRunTimer = liveRunTimer.runTimer ?? snapshot?.config.runTimer ?? null;
  const splitActElapsed = splitRunTimer
    ? getCurrentActElapsedMsForAct(splitRunTimer, splitNumericAct, liveRunTimer.nowMs)
    : null;

  useEffect(() => {
    if (!splitRunTimer) {
      return;
    }

    const previous = previousActSplitRef.current;
    if (!previous) {
      previousActSplitRef.current = { act: splitSnapshotAct, elapsedMs: splitActElapsed };
      return;
    }

    if (previous.act !== null && splitSnapshotAct !== null && previous.act !== splitSnapshotAct) {
      const splitText = translate(language, isLegacyInterludeAct(previous.act, campaignProfile) ? 'companion.interludeSplitFeedback' : 'companion.actSplitFeedback', {
        act: formatActTitle(previous.act, language, campaignProfile),
        time: previous.elapsedMs === null ? translate(language, 'common.notAvailable') : formatDuration(previous.elapsedMs)
      });

      setTimerSplitFeedback({
        id: Date.now(),
        text: splitText
      });

      if (timerSplitFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(timerSplitFeedbackTimeoutRef.current);
      }

      timerSplitFeedbackTimeoutRef.current = window.setTimeout(() => {
        setTimerSplitFeedback(null);
        timerSplitFeedbackTimeoutRef.current = null;
      }, 2400);
    }

    previousActSplitRef.current = { act: splitSnapshotAct, elapsedMs: splitActElapsed };
  }, [splitRunTimer, splitSnapshotAct, splitActElapsed, language]);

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

    if (bonusFeedbackTimeoutRef.current !== null) {
      window.clearTimeout(bonusFeedbackTimeoutRef.current);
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
    try {
      setBusy(name);
      return await action();
    } finally {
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
    await runTask('save-run', async () => {
      await window.poe2Overlay.saveCurrentRunToHistory(label);
    });
    showRunSaveNotice(t('companion.runSavedNotice'));
  };

  const resetRunWithoutSaving = async () => {
    await runTask('reset-run', async () => {
      await window.poe2Overlay.resetRunTimer();
    });
    showRunSaveNotice(t('companion.runResetNotice'));
  };

  const saveAndResetRun = async () => {
    const defaultLabel = createDefaultRunLabel();
    await runTask('save-and-reset-run', async () => {
      await window.poe2Overlay.saveCurrentRunToHistory(defaultLabel);
      await window.poe2Overlay.resetRunTimer();
    });
    showRunSaveNotice(t('companion.runSavedAndResetNotice'));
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
    await runTask('restore-run', async () => {
      await window.poe2Overlay.restoreSavedRun(runId);
    });
    showRunSaveNotice(t('companion.runRestoredNotice'));
  };

  const confirmDeleteSavedRun = async (runId: string) => {
    await runTask('delete-run', async () => {
      await window.poe2Overlay.deleteSavedRun(runId);
    });
    showRunSaveNotice(t('companion.runDeletedNotice'));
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
    snapshot.currentGuideEntry.act >= 1 && snapshot.currentGuideEntry.act <= 5 &&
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
      nearestReminder={nearestReminderItems[0] ?? null}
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

  const latestActRow = actTimeRows[actTimeRows.length - 1] ?? null;
  const slowestActRow = getSlowestActRow(actTimeRows);
  const activeZoneLabel = guideView?.zoneName ?? sceneName;
  const timerTab = activeTab === 'timer' ? (
    <div className="companion-tab-layout timer-rework-layout">
      <section className="companion-block timer-cockpit-card">
        <div className="timer-main-readout">
          <p className="eyebrow">{t('companion.timerTitle')}</p>
          <h3>{formatDuration(currentRunElapsed)}</h3>
          <span className={`timer-status-pill is-${activeDisplayRunTimer.status}`}>
            {formatRunStatus(activeDisplayRunTimer.status, language)}
          </span>
        </div>
        <div className="timer-cockpit-details">
          <div>
            <span>{t('companion.currentAct')}</span>
            <strong>{nowAct === null ? '—' : formatActTitle(nowAct, language, campaignProfile)}</strong>
            <small>{currentActElapsed === null ? t('common.notAvailable') : formatDuration(currentActElapsed)}</small>
          </div>
          <div>
            <span>{t('common.currentZone')}</span>
            <strong>{activeZoneLabel || '—'}</strong>
            <small>{zoneRecognition.sceneLabel}</small>
          </div>
          <div>
            <span>{t('companion.pauses')}</span>
            <strong>{activeDisplayRunTimer.pauseCount}</strong>
            <small>{t('companion.pauseCountHint')}</small>
          </div>
          <div>
            <span>{t('settings.countdown')}</span>
            <strong>{countdownMs === null ? '—' : formatDuration(countdownMs)}</strong>
            <small>{countdownMs === null ? t('common.notAvailable') : t('settings.countdown')}</small>
          </div>
        </div>
        {timerSplitFeedback ? (
          <p key={timerSplitFeedback.id} className="timer-split-feedback" role="status" aria-live="polite">
            {timerSplitFeedback.text}
          </p>
        ) : null}
      </section>

      <section className="companion-block timer-segment-card">
        <div className="summary-section-heading">
          <h3>{t('companion.timerNowTitle')}</h3>
          <span>{activeDisplayRunTimer.status === 'finished' ? t('common.finish') : formatRunStatus(activeDisplayRunTimer.status, language)}</span>
        </div>
        <div className="timer-segment-list">
          <div>
            <span>{t('companion.lastRecordedSplit')}</span>
            <strong>{latestActRow ? `${formatActLabel(latestActRow.act, language, campaignProfile)} · ${formatDuration(latestActRow.elapsedMs)}` : '—'}</strong>
          </div>
          <div>
            <span>{t('companion.longestAct')}</span>
            <strong>{slowestActRow ? `${formatActLabel(slowestActRow.act, language, campaignProfile)} · ${formatDuration(slowestActRow.elapsedMs)}` : '—'}</strong>
          </div>
          <div>
            <span>{t('companion.longestZone')}</span>
            <strong>{longestZones[0] ? `${getDisplayZoneName(longestZones[0].zone_ru, language, names)} · ${formatDuration(longestZones[0].elapsedMs)}` : '—'}</strong>
          </div>
        </div>
      </section>

      <section className="companion-block timer-action-bar">
        <div>
          <h3>{t('companion.runControlsTitle')}</h3>
          <p className="helper-text">{t('companion.runControlsIntro')}</p>
        </div>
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
              {t('common.pause')}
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
              {t('common.resume')}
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
              {t('common.start')}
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
            {t('common.finish')}
          </button>
          <button
            type="button"
            className="button-danger timer-action-button"
            disabled={busy !== null}
            onClick={resetRunWithOptionalSave}
          >
            {t('common.reset')}
          </button>
        </div>
      </section>
    </div>
  ) : null;

  const actTimesTab = activeTab === 'actTimes' ? (
    <div className="companion-tab-layout">
      {renderActTimesDashboard(
        actTimeRows,
        currentRunElapsed,
        activeDisplayRunTimer.status === 'finished'
          ? t('companion.actTimesEmptyFinished')
          : t('companion.actTimesEmptyRunning'),
        language,
        campaignProfile
      )}
      <section className="companion-block run-save-card">
        <div>
          <h3>{t('companion.runSaveTitle')}</h3>
          <p className="helper-text">{t('companion.runSaveIntro')}</p>
        </div>
        <div className="run-save-actions">
          <div className="button-row">
            <button
              type="button"
              className="button-primary"
              disabled={busy !== null || !hasRunDataToSave}
              onClick={saveCurrentRun}
            >
              {busy === 'save-run' ? t('common.saving') : t('companion.saveCurrentRun')}
            </button>
            <button type="button" className="button-danger" disabled={busy !== null} onClick={resetRunWithOptionalSave}>
              {t('overlay.resetTimer')}
            </button>
          </div>
          {runSaveNotice ? <p className="helper-text run-save-notice">{runSaveNotice}</p> : null}
        </div>
      </section>
    </div>
  ) : null;

  const remindersTab = activeTab === 'reminders' ? (
    <div className="companion-tab-layout reminders-tab-layout">
      <section className="companion-block reminders-next-card">
        <div className="summary-section-heading">
          <h3>{t('companion.nearest')}</h3>
          {config.currentLevel !== null && <span>{t('common.level')} {config.currentLevel}</span>}
        </div>
        {renderCompactReminderList(nearestReminderItems, language, config.currentLevel, 3, visibleActiveLevelReminder?.id ?? nearestPowerSpike?.id ?? null)}
      </section>

      <div className="reminders-rework-grid">
        <section className="companion-block vendor-roadmap-card">
          <h3>{t('companion.vendorRoadmap')}</h3>
          <div className="vendor-roadmap-section">
            <div className="summary-section-heading">
              <h4>{t('companion.flasks')}</h4>
            </div>
            {renderVendorCheckpointGrid(reminderFlasks, language, config.currentLevel)}
          </div>
          <div className="vendor-roadmap-section">
            <div className="summary-section-heading">
              <h4>{t('companion.gearBases')}</h4>
            </div>
            {renderVendorCheckpointGrid(reminderBases, language, config.currentLevel)}
          </div>
        </section>

        <section className="companion-block reminders-power-roadmap-card">
          <h3>{t('companion.powerSpikes')}</h3>
          {renderPowerSpikeTimeline(filteredPowerSpikes, language, config.currentLevel, nearestPowerSpike?.id ?? null)}
        </section>
      </div>

      {dismissedReminders.length > 0 && (
        <section className="companion-block reminders-dismissed-card">
          <h3>{t('companion.dismissedReminders')}</h3>
          {renderCompactReminderList(dismissedReminders, language, config.currentLevel)}
        </section>
      )}
    </div>
  ) : null;

  const bonusesTab = activeTab === 'bonuses' ? (
    <div className="companion-tab-layout bonuses-tab-layout">
      <section className="companion-block bonuses-summary-card">
        <h3>{t('companion.bonusesTitle')}</h3>
        <dl className="info-grid companion-info-grid bonuses-summary-grid">
          <div className="info-cell">
            <dt>{t('companion.bonusCategories.weapon_set_passive')}</dt>
            <dd>{campaignBonusTotals.weaponSetPassivePoints} / 24</dd>
          </div>
          <div className="info-cell">
            <dt>{t('common.cold')}</dt>
            <dd>{campaignBonusTotals.coldResistance}%</dd>
          </div>
          <div className="info-cell">
            <dt>{t('common.fire')}</dt>
            <dd>{campaignBonusTotals.fireResistance}%</dd>
          </div>
          <div className="info-cell">
            <dt>{t('common.lightning')}</dt>
            <dd>{campaignBonusTotals.lightningResistance}%</dd>
          </div>
          <div className="info-cell">
            <dt>{t('companion.bonusCategories.spirit')}</dt>
            <dd>{campaignBonusTotals.spirit} / 100</dd>
          </div>
          <div className="info-cell">
            <dt>{t('companion.bonusCategories.life')}</dt>
            <dd>{t('companion.lifeSummary', {
              flat: campaignBonusTotals.flatLife,
              percent: campaignBonusTotals.increasedLife
            })}</dd>
          </div>
          <div className="info-cell">
            <dt>{t('companion.bonusCategories.mana')}</dt>
            <dd>{t('companion.manaSummary', {
              percent: campaignBonusTotals.increasedMana
            })}</dd>
          </div>
          <div className={`info-cell${bonusFeedback ? ' is-bonus-count-bump' : ''}`}>
            <dt>{t('common.summary')}</dt>
            <dd>{campaignBonusTotals.done} / {campaignBonusTotals.total}</dd>
          </div>
        </dl>
        <p className="helper-text">{t('companion.bonusSummaryHelp')}</p>
        <p className="helper-text">{t('companion.bonusAttributeTotals', { strength: campaignBonusTotals.strength, intelligence: campaignBonusTotals.intelligence, dexterity: campaignBonusTotals.dexterity })}</p>
        {campaignBonusTotals.choiceUnknown > 0 && <p className="helper-text">{t('companion.bonusChoicesPending', { count: campaignBonusTotals.choiceUnknown })}</p>}
        <div className="button-row">
          <button
            type="button"
            className="button-secondary"
            disabled={busy !== null}
            onClick={() =>
              runTask('reset-campaign-bonuses', async () => {
                await window.poe2Overlay.resetCampaignBonuses();
              })
            }
          >
            {t('companion.resetBonusMarks')}
          </button>
        </div>
      </section>

      <div className="bonuses-act-grid">
        {bonusColumnGroups.map((column, columnIndex) => (
          <div key={`bonus-column-${columnIndex}`} className="bonuses-act-column">
            {column.map((groupKey) => {
              const bonuses = bonusGroups[groupKey] ?? [];
              const title = formatCampaignActLabel(groupKey === 'interlude' ? 'interlude' : Number(groupKey), language, campaignProfile);

              return (
                <section key={groupKey} className="companion-block bonuses-act-card">
                  <h3>{title}</h3>
                  <div className="bonuses-list">
                    {bonuses.map((bonus) => {
                      const progress = campaignBonusProgress[bonus.id], done = Boolean(progress);
                      const bonusView = getCampaignBonusView(bonus, language, names), isBonusFeedback = bonusFeedback?.id === bonus.id;
                      const bonusTitle = bonusView?.displayTitle ?? bonus.title;
                      const bonusZoneName = bonusView?.displayZoneName ?? bonus.zone_ru;
                      const bonusSource = bonusView?.displaySource ?? bonus.source;
                      const bonusDetails = bonusView?.displayDetails ?? bonus.details;
                      const provenance = getCampaignBonusProvenanceView(progress, language);
                      const choiceOptions = getCampaignBonusChoiceOptions(bonus.id);

                      return (
                        <article
                          key={bonus.id}
                          className={`bonus-row ${done ? 'is-done' : 'is-pending'}${isBonusFeedback ? ` is-bonus-toggle-feedback is-feedback-${bonusFeedback.tone}` : ''}`}
                        >
                          <div className="bonus-status-marker" aria-hidden="true">
                            <UiIcon name={done ? 'check' : 'circle'} className="ui-status-icon" />
                          </div>
                          <div className="bonus-main">
                            <div className="bonus-title-line">
                              <strong>{bonusTitle}</strong>
                              <span className="bonus-category-pill">{getBonusCategoryLabel(choiceOptions.length > 0 ? 'choice' : bonus.category, language)}</span>
                              {bonus.needsVerification && <span className="bonus-verify-pill">{t('companion.verify')}</span>}
                            </div>
                            <p className="bonus-meta">{bonusZoneName} · {bonusSource}</p>
                            {bonusDetails.length > 0 && (
                              <ul className="bonus-details-list">
                                {bonusDetails.slice(0, 2).map((detail) => (
                                  <li key={`${bonus.id}-${detail}`}>{detail}</li>))}
                              </ul>
                            )}
                            {done && choiceOptions.length > 0 && (
                              <label className="bonus-choice-control">
                                <span>{t('companion.bonusChoiceLabel')}</span>
                                <select
                                  value={getSelectedCampaignBonusChoice(bonus.id, progress)?.value ?? ''}
                                  disabled={busy !== null}
                                  onChange={(event) => {
                                    const choice = event.currentTarget.value;
                                    runTask(`campaign-choice-${bonus.id}`, async () => {
                                      await window.poe2Overlay.setCampaignBonusChoice(bonus.id, choice);
                                    });
                                  }}
                                >
                                  <option value="">{t('companion.bonusChoiceUnknown')}</option>
                                  {choiceOptions.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {language === 'ru' ? option.ru : option.en}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            {provenance && <p className={`bonus-detected-line is-${provenance.source}`}>{provenance.line}</p>}
                          </div>
                          <button
                            type="button"
                            className={done ? 'button-secondary bonus-toggle-button' : 'button-primary bonus-toggle-button'}
                            disabled={busy !== null}
                            onClick={() =>
                              runTask(`campaign-bonus-${bonus.id}`, async () => {
                                if (bonusFeedbackTimeoutRef.current !== null) {
                                  window.clearTimeout(bonusFeedbackTimeoutRef.current);
                                }

                                setBonusFeedback({
                                  id: bonus.id,
                                  tone: done ? 'pending' : 'done'
                                });
                                bonusFeedbackTimeoutRef.current = window.setTimeout(() => {
                                  setBonusFeedback(null);
                                  bonusFeedbackTimeoutRef.current = null;
                                }, 1200);
                                await window.poe2Overlay.setCampaignBonusDone(bonus.id, !done);
                              })
                            }
                          >
                            {done ? t('companion.clearMark') : t('companion.markDone')}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  ) : null;

  const summaryContent = activeTab === 'summary' && activeDisplayRunTimer.status === 'finished' ? (
    renderFinishedResults(config.lastRunSummary, bestSavedRun, language, snapshot.guideEntries, campaignProfile, names)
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
          <h3>{t('companion.longestZones')}</h3>
          <span>{t('companion.summaryDiagnostic')}</span>
        </div>
        {renderLongestZoneList(longestZones, language, t('companion.zoneHistoryEmpty'), names)}
      </section>
    </div>
  ) : null;

  const summaryTab = activeTab === 'summary' ? (
    <div className="companion-tab-layout companion-summary-layout">
      <div className="summary-scroll-body summary-scroll-body--full">
        {summaryContent}
        {renderBestComparison(runHistory, currentRunElapsed, actTimeRows, language, campaignProfile)}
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
    <main className={`settings-page companion-page fx-${config.visualFxIntensity} ${getAppThemeClassName(config.theme)}`}>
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
          onSectionChange={selectSection}
          onTabChange={selectTab}
        >
          <div
            className={`companion-tab-body${activeTab === 'zone' ? ' is-zone-run-hub' : ''}`}
            key={activeTab}
          >
            {tabContent[activeTab]}
          </div>
        </CompanionNavigation>
      </section>
      {renderRunConfirmDialog()}
    </main>
  );
}
