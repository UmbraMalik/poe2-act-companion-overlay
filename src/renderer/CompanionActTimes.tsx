import type { ReactNode } from 'react';
import type { AppLanguage, CampaignProfile, RunTimerStatus, ZoneAct } from '../shared/types';
import { getEndgameT15Act, isLegacyInterludeAct } from '../shared/campaign-profile';
import { formatCampaignActLabel } from '../i18n/campaign-labels';
import { translate } from '../i18n/translations';
import { formatDuration } from '../shared/timers';
import type { ActTimeRow } from './companion-helpers';
import { getActTimesPresentation } from './companion-act-times-model';
import { UiIcon, type UiIconName } from './UiIcon';

type Props = {
  language: AppLanguage; profile: CampaignProfile; rows: ActTimeRow[];
  elapsedMs: number; status: RunTimerStatus; nowAct: ZoneAct | null;
  actColors: boolean; effectsEnabled: boolean;
  feedback: { id: number; text: string } | null; actions: ReactNode;
};

export function CompanionActTimes({ language, profile, rows, elapsedMs, status, nowAct, actColors, effectsEnabled, feedback, actions }: Props) {
  const tr = (ru: string, en: string) => language === 'ru' ? ru : en;
  const t = (key: string) => translate(language, key);
  const model = getActTimesPresentation(rows, profile);
  const endgame = getEndgameT15Act(profile);
  const label = (act: ZoneAct) => formatCampaignActLabel(act, language, profile);
  const accent = (act: ZoneAct | null) => !actColors || act === null ? undefined : isLegacyInterludeAct(act, profile) ? 'legacy-interlude' : act === endgame ? 'endgame' : String(act);
  const time = (ms: number | null) => ms === null ? '—' : formatDuration(ms);
  const names = (items: ActTimeRow[]) => items.length ? items.map(row => label(row.act)).join(' · ') : t('companion.noActSplits');
  const liveStatus = status === 'not_started' ? 'idle' : status;
  const metric = (icon: UiIconName, title: string, value: string, note: string, tone?: string) =>
    <div className="cat-metric" data-tone={tone}><span><UiIcon name={icon} />{title}</span><strong>{value}</strong><small>{note}</small></div>;
  const deltaLabel = (ms: number) => ms === 0 ? '±00:00' : `${ms > 0 ? '+' : '−'}${formatDuration(Math.abs(ms))}`;
  function splitRow(act: number, row: ActTimeRow | null, share: number | null, deltaMs: number | null, rank: 'fastest' | 'slowest' | null) {
    const state = row?.status ?? 'missing';
    const stateLabel = state === 'finished' ? t('companion.actStatusFinished') : state === 'current' ? t(`companion.runStatus.${liveStatus}`) : tr('Нет сплита', 'No split');
    const stateIcon: UiIconName = state === 'finished' ? 'check' : state === 'current' ? status === 'paused' ? 'pause' : 'play' : 'circle';
    return <div className="cat-row" role="row" key={act} data-act={accent(act)} data-state={state} data-rank={rank ?? undefined}>
      <div className="cat-act" role="cell"><span className="cat-act-number">{act === endgame ? 'T15' : String(act).padStart(2, '0')}</span><div><strong>{label(act)}</strong>{rank && <small className="cat-rank"><UiIcon name={rank === 'fastest' ? 'zap' : 'timer'} />{rank === 'fastest' ? tr('Самый быстрый', 'Fastest') : tr('Самый долгий', 'Longest')}</small>}</div></div>
      <div className="cat-segment" role="cell"><small className="cat-mobile-label">{t('companion.segmentTime')}</small><strong>{time(row?.elapsedMs ?? null)}</strong>{share !== null && <span className="cat-duration-track" aria-hidden="true"><span style={{ width: `${share}%` }} /></span>}</div>
      <div className="cat-cumulative" role="cell"><small className="cat-mobile-label">{t('companion.cumulativeTime')}</small><strong>{time(row?.totalElapsedMs ?? null)}</strong></div>
      <div className="cat-delta" role="cell" data-delta={deltaMs === null || deltaMs === 0 ? 'neutral' : deltaMs < 0 ? 'under' : 'over'}><small className="cat-mobile-label">{tr('К среднему', 'Vs average')}</small><strong>{deltaMs === null ? '—' : deltaLabel(deltaMs)}</strong></div>
      <div className="cat-state" role="cell"><span><UiIcon name={stateIcon} />{stateLabel}</span></div>
    </div>;
  }
  const tableHead = <div className="cat-table-head" role="row"><span role="columnheader">{t('companion.actColumn')}</span><span role="columnheader">{t('companion.segmentTime')}</span><span role="columnheader">{t('companion.cumulativeTime')}</span><span role="columnheader">{tr('К среднему', 'Vs average')}</span><span role="columnheader">{t('common.status')}</span></div>;
  return <div className="companion-tab-layout cat-dashboard" data-act={accent(nowAct)} data-fx={effectsEnabled ? undefined : 'off'}>
    <section className="companion-block cat-section cat-hero">
      <header className="cat-heading"><div><h3><UiIcon name="chart" />{t('companion.actTimesTitle')}</h3><p>{tr('Хронометрия кампании и отдельный сегмент до T15.', 'Campaign timing and a separate segment to T15.')}</p></div><span className="cat-live"><UiIcon name={status === 'paused' ? 'pause' : status === 'running' ? 'play' : status === 'finished' ? 'check' : 'timer'} />{t(`companion.runStatus.${liveStatus}`)}</span></header>
      <div className="cat-overview">
        {metric('timer', t('companion.totalTime'), time(elapsedMs), t('companion.totalTimeHint'), 'total')}
        <div className="cat-metric cat-completion"><span><UiIcon name="flag" />{t('companion.completedActs')}</span><strong>{model.recorded} / {model.count}</strong><div className="cat-progress" role="progressbar" aria-label={tr('Записанные сплиты кампании', 'Recorded campaign splits')} aria-valuemin={0} aria-valuemax={model.count} aria-valuenow={model.recorded}>{model.acts.map(({act,row}) => <span key={act} data-state={row?.status ?? 'missing'} />)}</div><small>{tr('По записанным сплитам', 'Based on recorded splits')}</small></div>
        {metric('zap', tr('Самый быстрый акт', 'Fastest act'), time(model.fastestMs), names(model.fastest), 'fastest')}
        {metric('timer', t('companion.longestAct'), time(model.slowestMs), names(model.slowest), 'slowest')}
        {metric('chart', t('companion.averageAct'), time(model.averageMs), tr(`Записанных ненулевых сплитов: ${model.comparableCount}`, `Recorded non-zero splits: ${model.comparableCount}`))}
        {metric('flag', t('companion.lastRecordedSplit'), time(model.last?.elapsedMs ?? null), model.last ? label(model.last.act) : t('companion.noActSplits'))}
      </div>
      {feedback && <p key={feedback.id} className="timer-split-feedback" role="status">{feedback.text}</p>}
    </section>
    <section className="companion-block cat-section">
      <header className="cat-heading"><div><h3><UiIcon name="flag" />{t('companion.actSplitCards')}</h3><p>{tr('Длина полосы — время относительно самого долгого записанного акта.', 'Bar length is relative to the longest recorded act.')}</p></div><span className="cat-count">{model.recorded} / {model.count}</span></header>
      <div className="cat-table" role="table" aria-label={t('companion.actSplitCards')}>{tableHead}{model.acts.map(({act,row,share,deltaMs,rank}) => splitRow(act,row,share,deltaMs,rank))}</div>
      <p className="cat-note">{tr('Разница со средним — сравнение внутри текущего забега, не с личным рекордом. Незавершённые и нулевые сегменты не участвуют в сравнении.', 'Difference from average compares splits within this run, not against a personal best. Active and zero-duration segments are excluded.')}</p>
    </section>
    <section className="companion-block cat-section cat-endgame">
      <header className="cat-heading"><div><h3><UiIcon name="compass" />{label(endgame)}</h3><p>{tr('Отдельный сегмент, не входит в среднее и количество актов.', 'Separate segment, excluded from the campaign average and count.')}</p></div></header>
      <div className="cat-table" role="table" aria-label={label(endgame)}>{tableHead}{splitRow(endgame,model.endgame,null,null,null)}</div>
    </section>
    <section className="companion-block cat-section cat-save"><div><h3><UiIcon name="chest" />{t('companion.runSaveTitle')}</h3><p>{t('companion.runSaveIntro')}</p></div>{actions}</section>
  </div>;
}
