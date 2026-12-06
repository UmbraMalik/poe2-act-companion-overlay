import { RunSharePanel } from './RunSharePanel';
import { isComparableSavedRun } from '../shared/run-completion';
import type { GameNamesLanguage } from '../shared/types';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDisplayZoneName } from '../i18n/data';
import { translate } from '../i18n/translations';
import { formatCampaignActLabel } from '../i18n/campaign-labels';
import { getConfirmedActSplits } from '../shared/run-completion';
import { countRecordedCampaignActs, getCampaignActCount } from '../shared/campaign-profile';
import type { AppLanguage, SavedRunHistoryEntry } from '../shared/types';
import { formatDuration } from './utils';
import { UiIcon } from './UiIcon';
import {
  buildRunHistoryDetailModel,
  formatRunHistoryDelta,
  getRunHistoryDeltaClass,
  type RunHistoryDetailModel
} from './run-history-detail';

type RunHistoryDetailPanelProps = {
  history: SavedRunHistoryEntry[];
  historySignature: string;
  language: AppLanguage;
  names?: GameNamesLanguage;
  onRestore: (runId: string) => void;
  onDelete: (runId: string) => void;
};

const DETAIL_MODEL_CACHE_LIMIT = 8;

function getDetailModelCacheKey(historySignature: string, runId: string): string {
  return `${historySignature}\u0000${runId}`;
}

function trimDetailModelCache(cache: Map<string, RunHistoryDetailModel>): void {
  while (cache.size > DETAIL_MODEL_CACHE_LIMIT) {
    const firstKey = cache.keys().next().value;
    if (typeof firstKey !== 'string') {
      return;
    }

    cache.delete(firstKey);
  }
}

function formatSavedRunDate(timestamp: number, language: AppLanguage): string {
  return new Date(timestamp).toLocaleString(language === 'en' ? 'en-US' : 'ru-RU');
}

function formatNullableDate(timestamp: number | null, language: AppLanguage): string {
  return timestamp === null ? '—' : formatSavedRunDate(timestamp, language);
}

function formatActLabel(act: number, language: AppLanguage, profile: SavedRunHistoryEntry['campaignProfile']): string {
  return formatCampaignActLabel(act, language, profile);
}

function getCompletedActCount(entry: SavedRunHistoryEntry): number {
  return countRecordedCampaignActs(Array.isArray(entry.actSplits) ? getConfirmedActSplits(entry.runTimer, entry.actSplits) : [], entry.campaignProfile);
}

function getLongestZoneLabel(entry: SavedRunHistoryEntry, language: AppLanguage, names?: GameNamesLanguage): string {
  const longestZone = (Array.isArray(entry.longestZones) ? entry.longestZones : [])[0] ?? null;
  return longestZone
    ? `${getDisplayZoneName(longestZone.zone_ru, language, names)} · ${formatDuration(longestZone.elapsedMs)}`
    : '—';
}

function renderDeltaCell(deltaMs: number | null) {
  return (
    <small className={getRunHistoryDeltaClass(deltaMs)}>
      {formatRunHistoryDelta(deltaMs)}
    </small>
  );
}

function RunHistoryDetailPlaceholder({ language }: { language: AppLanguage }) {
  return (
    <div className="run-history-detail-placeholder">
      <strong>{translate(language, 'companion.runHistoryDetailEmptyTitle')}</strong>
      <span>{translate(language, 'companion.runHistoryDetailEmptyText')}</span>
    </div>
  );
}

function RunHistoryDetailCard({
  model,
  language, names
}: {
  model: RunHistoryDetailModel;
  language: AppLanguage;
  names?: GameNamesLanguage;
}) {
  if (!model.selectedRun) {
    return null;
  }
  const campaignProfile = model.selectedRun.campaignProfile;

  return (
    <div className="run-history-detail-card">
      <div className="summary-section-heading">
        <h3><UiIcon name="chart" />{translate(language, 'companion.runHistoryDetailTitle')}</h3>
        <span>{model.selectedRun.label || translate(language, 'companion.savedRunFallback')}</span>
      </div>

      <RunSharePanel key={model.selectedRun.id} runId={model.selectedRun.id} language={language} />
      <div className="run-history-detail-metrics">
        <div>
          <span>{translate(language, 'companion.totalTime')}</span>
          <strong>{formatDuration(model.selectedRun.totalElapsedMs)}</strong>
        </div>
        <div>
          <span>{translate(language, 'companion.savedAt')}</span>
          <strong>{formatSavedRunDate(model.selectedRun.savedAt, language)}</strong>
        </div>
        <div>
          <span>{translate(language, 'companion.startedAt')}</span>
          <strong>{formatNullableDate(model.startedAt, language)}</strong>
        </div>
        <div>
          <span>{translate(language, 'companion.finishedAt')}</span>
          <strong>{formatNullableDate(model.finishedAt, language)}</strong>
        </div>
        <div>
          <span>{translate(language, 'companion.previousRun')}</span>
          <strong>{model.previousRun && isComparableSavedRun(model.selectedRun) && isComparableSavedRun(model.previousRun) ? formatRunHistoryDelta(model.selectedRun.totalElapsedMs - model.previousRun.totalElapsedMs) : '—'}</strong>
        </div>
        <div>
          <span>{translate(language, 'companion.bestSavedRun')}</span>
          <strong>{model.bestRun && isComparableSavedRun(model.selectedRun) ? formatRunHistoryDelta(model.selectedRun.totalElapsedMs - model.bestRun.totalElapsedMs) : '—'}</strong>
        </div>
      </div>

      <p className="recap-note">{model.selectedRun.runTimer?.mixedCampaignProfiles ? (language === 'ru' ? 'Смешанный профиль: номера записанных сплитов сохранены, но могут иметь разный смысл. Сравнение отключено.' : 'Mixed profile: recorded split numbers are preserved but may have different meanings. Comparisons are disabled.') : language === 'ru' ? 'Сравнение сохранений одного профиля. Для зон используется лучший записанный визит в соответствующем забеге; этапы сохранений могут различаться.' : 'Compares saves within one profile. Zones use the best recorded visit in the reference run; saved stages may differ.'}</p>
      <div className="run-history-detail-grid">
        <div className="run-history-detail-table" role="table" aria-label={translate(language, 'companion.actBreakdownTitle')}>
          <h4 className="recap-table-title"><UiIcon name="flag" />{translate(language, 'companion.actBreakdownTitle')}</h4>
          <div className="run-history-detail-table-head" role="row">
            <span role="columnheader">{translate(language, 'companion.actColumn')}</span>
            <span role="columnheader">{translate(language, 'companion.segmentTime')}</span>
            <span role="columnheader">{translate(language, 'companion.previousRunShort')}</span>
            <span role="columnheader">{translate(language, 'companion.bestRunShort')}</span>
          </div>
          {model.actRows.length === 0 ? (
            <p className="helper-text">{translate(language, 'companion.noActSplits')}</p>
          ) : model.actRows.map((row) => (
            <div key={`run-detail-act-${row.act}`} className="run-history-detail-table-row" role="row">
              <strong role="cell">{model.selectedRun?.runTimer?.mixedCampaignProfiles ? `${language === 'ru' ? 'Сплит' : 'Split'} ${row.act}` : formatActLabel(row.act, language, campaignProfile)}</strong>
              <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.segmentTime')}</small>{formatDuration(row.elapsedMs)}</span>
              <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.previousRunShort')}</small>{renderDeltaCell(row.previousDeltaMs)}</span>
              <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.bestRunShort')}</small>{renderDeltaCell(row.bestDeltaMs)}</span>
            </div>
          ))}
        </div>

        <div className="run-history-detail-table" role="table" aria-label={translate(language, 'companion.zoneBreakdownTitle')}>
          <h4 className="recap-table-title"><UiIcon name="compass" />{translate(language, 'companion.zoneBreakdownTitle')}</h4>
          <div className="run-history-detail-table-head" role="row">
            <span role="columnheader">{translate(language, 'companion.zoneColumn')}</span>
            <span role="columnheader">{translate(language, 'companion.segmentTime')}</span>
            <span role="columnheader">{translate(language, 'companion.previousRunShort')}</span>
            <span role="columnheader">{translate(language, 'companion.bestRunShort')}</span>
          </div>
          {model.zoneRows.length === 0 ? (
            <p className="helper-text">{translate(language, 'companion.zoneHistoryEmpty')}</p>
          ) : model.zoneRows.map((row) => (
            <div key={`run-detail-zone-${row.zoneId}-${row.enteredAt}`} className="run-history-detail-table-row" role="row">
              <strong role="cell">{getDisplayZoneName(row.zone_ru, language, names)}</strong>
              <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.segmentTime')}</small>{formatDuration(row.elapsedMs)}</span>
              <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.previousRunShort')}</small>{renderDeltaCell(row.previousDeltaMs)}</span>
              <span role="cell"><small className="recap-mobile-label">{translate(language, 'companion.bestRunShort')}</small>{renderDeltaCell(row.bestDeltaMs)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RunHistoryDetailPanelInner({
  history,
  historySignature,
  language, names,
  onRestore,
  onDelete
}: RunHistoryDetailPanelProps) {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(8);
  const detailModelCacheRef = useRef<Map<string, RunHistoryDetailModel>>(new Map());
  const sortedHistory = useMemo(
    () => [...history].sort((left, right) => right.savedAt - left.savedAt),
    [history]
  );
  const visibleHistoryRows = useMemo(
    () => sortedHistory.slice(0, visibleLimit).map((entry) => ({
      entry,
      completedActCount: getCompletedActCount(entry),
      longestZoneLabel: getLongestZoneLabel(entry, language, names)
    })),
    [sortedHistory, language, names, visibleLimit]
  );
  const model = useMemo(
    () => {
      if (!isDetailOpen || !selectedRunId) {
        return null;
      }

      const cacheKey = getDetailModelCacheKey(historySignature, selectedRunId);
      const cachedModel = detailModelCacheRef.current.get(cacheKey);
      if (cachedModel) {
        return cachedModel;
      }

      const nextModel = buildRunHistoryDetailModel(history, selectedRunId);
      detailModelCacheRef.current.set(cacheKey, nextModel);
      trimDetailModelCache(detailModelCacheRef.current);
      return nextModel;
    },
    [history, historySignature, selectedRunId, isDetailOpen]
  );
  const selectedRunIdFromModel = model?.selectedRun?.id ?? (isDetailOpen ? selectedRunId : null);

  const openRunDetails = useCallback((runId: string) => {
    if (isDetailOpen && selectedRunId === runId) {
      setIsDetailOpen(false);
      return;
    }
    setSelectedRunId(runId);
    setIsDetailOpen(true);
  }, [isDetailOpen, selectedRunId]);

  useEffect(() => {
    for (const cacheKey of detailModelCacheRef.current.keys()) {
      if (!cacheKey.startsWith(`${historySignature}\u0000`)) {
        detailModelCacheRef.current.delete(cacheKey);
      }
    }
  }, [historySignature]);

  useEffect(() => {
    if (selectedRunId !== null && !history.some((entry) => entry.id === selectedRunId)) {
      setSelectedRunId(null);
      setIsDetailOpen(false);
    }
  }, [history, selectedRunId]);

  return (
    <section className={`companion-block summary-history-panel ${isDetailOpen ? 'is-detail-open' : ''}`}>
      <div className="summary-section-heading">
        <h3><UiIcon name="chest" />{translate(language, 'companion.runHistoryTitle')}</h3>
        <span>{translate(language, 'companion.runHistoryCount', { count: history.length })}</span>
      </div>

      {sortedHistory.length === 0 ? (
        <p className="helper-text">{translate(language, 'companion.runHistoryEmpty')}</p>
      ) : (
        <div className="run-history-detail-layout">
          <div className="summary-history-list" aria-label={translate(language, 'companion.runHistoryTitle')}>
            {visibleHistoryRows.map(({ entry, completedActCount, longestZoneLabel }) => {
              const isSelected = isDetailOpen && entry.id === selectedRunIdFromModel;
              return (
                <article key={entry.id} className={`summary-history-row ${isSelected ? 'is-selected' : ''}`}>
                  <div className="summary-history-main">
                    <strong>{entry.label || translate(language, 'companion.savedRunFallback')}</strong>
                    <span>{formatSavedRunDate(entry.savedAt, language)} · {entry.campaignProfile === 'release-1.0' ? '1.0' : '0.5'}{entry.runTimer?.mixedCampaignProfiles ? (language === 'ru' ? ' · смешанный профиль' : ' · mixed profile') : ''}</span>
                  </div>
                  <div className="summary-history-stats">
                    <span><b>{formatDuration(entry.totalElapsedMs)}</b></span>
                    <span className="recap-history-progress"><span>{entry.runTimer?.mixedCampaignProfiles ? '—' : completedActCount} / {getCampaignActCount(entry.campaignProfile)} {language === 'ru' ? 'актов' : 'acts'}</span><span className="recap-duration-track" aria-hidden="true"><span style={{ width: `${Math.min(100, (entry.runTimer?.mixedCampaignProfiles ? 0 : completedActCount) / getCampaignActCount(entry.campaignProfile) * 100)}%` }} /></span></span>
                    <span>{longestZoneLabel}</span>
                  </div>
                  <div className="button-row summary-history-actions">
                    <button
                      type="button"
                      className="button-secondary"
                      aria-expanded={isSelected}
                      onClick={() => openRunDetails(entry.id)}
                    >
                      <UiIcon name={isSelected ? 'chevron-up' : 'chevron-down'} />{isSelected ? (language === 'ru' ? 'Свернуть' : 'Collapse') : translate(language, 'companion.runHistoryDetails')}
                    </button>
                    <button type="button" className="button-secondary" onClick={() => onRestore(entry.id)}>
                      <UiIcon name="play" />{translate(language, 'companion.continueSavedRun')}
                    </button>
                    <button type="button" className="button-danger" onClick={() => onDelete(entry.id)}>
                      <UiIcon name="close" />{translate(language, 'companion.deleteSavedRun')}
                    </button>
                  </div>
                </article>
              );
            })}
            {visibleHistoryRows.length < sortedHistory.length && <button type="button" className="button-secondary recap-more-history" onClick={() => setVisibleLimit((limit) => limit + 8)}><UiIcon name="chevron-down" />{language === 'ru' ? `Показать ещё (${sortedHistory.length - visibleHistoryRows.length})` : `Show more (${sortedHistory.length - visibleHistoryRows.length})`}</button>}
          </div>
          <aside className="run-history-detail-dock" aria-live="polite">
            {model ? <RunHistoryDetailCard model={model} language={language} names={names} /> : <RunHistoryDetailPlaceholder language={language} />}
          </aside>
        </div>
      )}
    </section>
  );
}

function areRunHistoryDetailPanelPropsEqual(
  previous: RunHistoryDetailPanelProps,
  next: RunHistoryDetailPanelProps
): boolean {
  return previous.historySignature === next.historySignature &&
    previous.language === next.language &&
    previous.names === next.names &&
    previous.onRestore === next.onRestore &&
    previous.onDelete === next.onDelete;
}

export const RunHistoryDetailPanel = memo(RunHistoryDetailPanelInner, areRunHistoryDetailPanelPropsEqual);
