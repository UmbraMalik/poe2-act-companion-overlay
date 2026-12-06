import type { ReactNode } from 'react';
import type { AppLanguage, CampaignProfile, RunTimerState, ZoneAct } from '../shared/types';
import { getEndgameT15Act, isLegacyInterludeAct } from '../shared/campaign-profile';
import { formatDuration } from '../shared/timers';
import { formatCampaignActLabel } from '../i18n/campaign-labels';
import { translate } from '../i18n/translations';
import type { ActTimeRow } from './companion-helpers';
import { getTimerSplitOverview } from './companion-timer-splits';
import { UiIcon, type UiIconName } from './UiIcon';

type Props = {
  language: AppLanguage; profile: CampaignProfile; timer: RunTimerState;
  elapsedMs: number; countdownMs: number | null; nowAct: ZoneAct | null;
  actElapsedMs: number | null; zoneLabel: string; sceneLabel: string;
  rows: ActTimeRow[]; longestZone: { label: string; elapsedMs: number } | null;
  actColors: boolean; effectsEnabled: boolean; feedback: { id: number; text: string } | null;
  actions: ReactNode;
};

export function CompanionTimer({ language, profile, timer, elapsedMs, countdownMs, nowAct, actElapsedMs, zoneLabel, sceneLabel, rows, longestZone, actColors, effectsEnabled, feedback, actions }: Props) {
  const tr = (ru: string, en: string) => language === 'ru' ? ru : en;
  const t = (key: string) => translate(language, key);
  const actLabel = (act: ZoneAct) => formatCampaignActLabel(act, language, profile);
  const split = getTimerSplitOverview(rows, profile);
  const status = timer.status === 'not_started' ? 'idle' : timer.status;
  const statusIcon: UiIconName = status === 'running' ? 'play' : status === 'paused' ? 'pause' : status === 'finished' ? 'check' : 'timer';
  const accent = (act: ZoneAct | null) => actColors && act !== null ? isLegacyInterludeAct(act, profile) ? 'legacy-interlude' : act === getEndgameT15Act(profile) ? 'endgame' : String(act) : undefined;
  const metric = (icon: UiIconName, title: string, value: string | number, note?: string, tone?: string) => <div className="ct-metric" data-tone={tone}><span><UiIcon name={icon} />{title}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>;
  function splitCard(act: number, row: ActTimeRow | null) {
    const state = row?.status ?? 'missing';
    const label = state === 'finished' ? tr('Сплит записан', 'Split recorded') : state === 'current' ? t(`companion.runStatus.${status}`) : tr('Нет сплита', 'No split');
    return <div className="ct-split" key={act} data-state={state} data-act={accent(act)}>
      <div className="ct-split-head"><span>{actLabel(act)}</span><UiIcon name={state === 'finished' ? 'check' : state === 'current' ? statusIcon : 'circle'} /></div>
      <strong>{row ? formatDuration(row.elapsedMs) : '—'}</strong><small>{label}</small>
    </div>;
  }
  return <div className="companion-tab-layout timer-rework-layout ct-dashboard" data-act={accent(nowAct)} data-status={status} data-fx={effectsEnabled ? undefined : 'off'}>
    <section className="companion-block ct-section ct-hero">
      <div className="ct-hero-main">
        <div className="ct-clock">
          <h3><UiIcon name="timer" />{t('companion.timerTitle')}</h3>
          <div className="ct-clock-value">{formatDuration(elapsedMs)}</div>
          <span className="ct-status"><UiIcon name={statusIcon} />{t(`companion.runStatus.${status}`)}</span>
        </div>
        <div className="ct-context">
          {metric('flag', t('companion.currentAct'), nowAct === null ? '—' : actLabel(nowAct), actElapsedMs === null ? undefined : `${tr('Время акта', 'Act time')}: ${formatDuration(actElapsedMs)}`, 'act')}
          {metric('compass', t('common.currentZone'), zoneLabel || '—', sceneLabel, 'zone')}
          {metric('pause', t('companion.pauses'), timer.pauseCount, t('companion.pauseCountHint'), 'pause')}
          {metric('timer', tr('До старта лиги', 'Until league start'), countdownMs === null ? '—' : formatDuration(countdownMs), countdownMs === null ? tr('Дата старта не задана', 'Start date not set') : countdownMs === 0 ? tr('Отсчёт завершён', 'Countdown ended') : tr('Независимо от таймера забега', 'Independent of run timer'), 'countdown')}
        </div>
      </div>
      <div className="ct-controls"><div><h3><UiIcon name="settings" />{t('companion.runControlsTitle')}</h3><p>{t('companion.runControlsIntro')}</p></div>{actions}</div>
      {feedback && <p key={feedback.id} className="timer-split-feedback" role="status" aria-live="polite">{feedback.text}</p>}
    </section>
    <section className="companion-block ct-section">
      <header className="ct-section-head"><h3><UiIcon name="flag" />{tr('Сплиты кампании', 'Campaign splits')}</h3><span>{tr('Записано', 'Recorded')} · <b>{split.recorded} / {split.count}</b></span></header>
      <div className="ct-progress" role="progressbar" aria-label={tr('Записанные сплиты кампании', 'Recorded campaign splits')} aria-valuemin={0} aria-valuemax={split.count} aria-valuenow={split.recorded}>
        {split.acts.map(({act,row}) => <span key={act} data-state={row?.status ?? 'missing'} />)}
      </div>
      <div className="ct-splits">{split.acts.map(({act,row}) => splitCard(act,row))}{split.endgame && splitCard(split.endgame.act,split.endgame)}</div>
      <p className="ct-hint">{tr('Показывает записанное время актов, а не посещённые локации.', 'Shows recorded act times, not visited areas.')}</p>
    </section>
    <section className="companion-block ct-section">
      <header className="ct-section-head"><h3><UiIcon name="chart" />{tr('Статистика забега', 'Run statistics')}</h3></header>
      <div className="ct-stats">
        {metric('flag', t('companion.lastRecordedSplit'), split.last ? formatDuration(split.last.elapsedMs) : '—', split.last ? actLabel(split.last.act) : undefined, 'split')}
        {metric('timer', t('companion.longestAct'), split.longest ? formatDuration(split.longest.elapsedMs) : '—', split.longest ? actLabel(split.longest.act) : undefined, 'longest')}
        {metric('compass', t('companion.longestZone'), longestZone ? formatDuration(longestZone.elapsedMs) : '—', longestZone?.label, 'zone')}
      </div>
    </section>
  </div>;
}
