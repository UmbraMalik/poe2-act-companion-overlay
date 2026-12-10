import { useMemo, useState } from 'react';
import type { AppLanguage, AppSnapshot, ZoneAct } from '../shared/types';
import { translateDataText } from '../i18n/data';
import { translate } from '../i18n/translations';
import { getCompactReminderItem } from './reminder-copy';
import { buildReminderRoadmap, filterReminderRoadmap, getRoadmapLevels, nearestReminders, parseFlaskBase, reminderLevelState, type ReminderCategory, type ReminderFilter, type RoadmapReminder } from './companion-reminders-model';
import { UiIcon, type UiIconName } from './UiIcon';
import { useOverlayEventFeedback } from './use-overlay-event-feedback';

const categoryIcon: Record<ReminderCategory, UiIconName> = { flasks: 'droplet', gear: 'swords', power: 'zap' };
const categoryOf = (row: RoadmapReminder) => row.categories.includes('power') ? 'power' : row.categories.includes('gear') ? 'gear' : 'flasks';

type Props = { snapshot: AppSnapshot; language: AppLanguage; nowAct: ZoneAct | null };

export function CompanionReminders({ snapshot, language, nowAct }: Props) {
  const { config } = snapshot;
  const current = config.currentLevel;
  const tr = (ru: string, en: string) => language === 'ru' ? ru : en;
  const t = (key: string) => translate(language, key);
  const text = (value: string) => translateDataText(value, language, config.gameNamesLanguage);
  const [filter, setFilter] = useState<ReminderFilter>('all');
  const [hidePast, setHidePast] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const rows = useMemo(() => buildReminderRoadmap(snapshot.vendorCheckpoints, snapshot.powerSpikes), [snapshot.vendorCheckpoints, snapshot.powerSpikes]);
  const feedbackInput = useMemo(() => ({ xpGapStatus: null, upcomingOverlayReminders: rows.map((row) => ({ id: row.key, level: row.level })), reminderTrigger: 'reached' as const }), [rows]);
  const feedback = useOverlayEventFeedback(snapshot, feedbackInput, !window.poe2Overlay);
  const visible = filterReminderRoadmap(rows, filter, hidePast, current);
  const next = nearestReminders(visible, current);
  const roadmap = getRoadmapLevels(visible, current);
  const nearestLevel = next[0]?.level;
  const nearestPower = nearestReminders(visible.filter((row) => row.categories.includes('power')), current, 1)[0];
  const reached = visible.filter((row) => feedback.reminders[row.key]);
  const labels: Record<ReminderCategory, string> = { flasks: t('companion.flasks'), gear: t('companion.gearBases'), power: t('companion.powerSpikes') };
  const levelLabel = (level: number) => `${t('common.level')} ${level}`;
  const stateLabel = (level: number) => {
    const state = reminderLevelState(level, current);
    if (state === 'past') return tr('Уровень пройден', 'Level passed');
    if (state === 'current') return tr('Сейчас', 'Now');
    if (state === 'unknown') return tr('Уровень неизвестен', 'Level unknown');
    return tr(`Через ${level - (current ?? level)} ур.`, `In ${level - (current ?? level)} lv.`);
  };
  const pulse = (row: RoadmapReminder) => feedback.reminders[row.key] || undefined;
  const formatNumber = (value: number) => value.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US');
  function advice(row: RoadmapReminder) {
    return <div className="cr-advice">{row.items.map((item, index) => {
      const base = parseFlaskBase(item);
      return base ? <div className="cr-flask-block" key={index}><span>{tr('Без свойств', 'Base, without modifiers')}</span><div className="cr-flask-grid">
        <div data-tone="life"><span><UiIcon name="heart" />{tr('Здоровье', 'Life')}</span><strong>{formatNumber(base.life)}</strong><small>{tr('За', 'Over')} {formatNumber(base.lifeSeconds)} {tr('с', 's')}</small></div>
        <div data-tone="flasks"><span><UiIcon name="droplet" />{tr('Мана', 'Mana')}</span><strong>{formatNumber(base.mana)}</strong><small>{tr('За', 'Over')} {formatNumber(base.manaSeconds)} {tr('с', 's')}</small></div>
      </div></div> : <p key={index} title={text(item)}><UiIcon name="circle" />{getCompactReminderItem(item, language, config.gameNamesLanguage)}</p>;
    })}</div>;
  }
  function card(row: RoadmapReminder, prominent = false) {
    return <article className={`cr-card${prominent ? ' cr-primary' : ''}`} data-tone={categoryOf(row)} data-state={reminderLevelState(row.level, current)} data-pulse={pulse(row)}>
      <div className="cr-card-head"><div className="cr-icon"><UiIcon name={categoryIcon[categoryOf(row)]} /></div><div><small>{levelLabel(row.level)}{prominent && current !== null ? ` · ${tr('Ближайший рубеж', 'Nearest milestone')}` : ''}</small><strong>{text(row.title)}</strong></div><span className="cr-state">{stateLabel(row.level)}</span></div>
      {advice(row)}
    </article>;
  }
  const dismissed = rows.filter((row) => !row.categories.includes('power') && config.levelRemindersState.dismissed.includes(row.id));
  return <div className="companion-tab-layout cr-dashboard" data-act={config.overlayActColorsEnabled ? nowAct ?? undefined : undefined} data-cr-fx={config.overlayEffectsEnabled ? config.visualFxIntensity : 'off'}>
    <section className="companion-block cr-section cr-hero">
      <header className="cr-heading"><div><h3><UiIcon name="chart" /> {tr('Развитие персонажа', 'Character progression')}</h3><p>{tr('Рубежи открывают возможности усиления, но не подтверждают замену экипировки.', 'Milestones indicate upgrade opportunities, not confirmed gear upgrades.')}</p></div><div className="cr-current"><span>{tr('Текущий уровень', 'Current level')}</span><strong>{current ?? '—'}</strong></div></header>
      <div className="cr-roadmap" aria-label={tr('Ближайшие уровни, шаги не в масштабе', 'Nearest levels, not to scale')}>
        {roadmap.map((level) => { const atLevel = visible.filter((row) => row.level === level); const state = reminderLevelState(level, current); return <div className="cr-roadmap-node" data-state={state} key={level}><span className="cr-node-number">{level}</span><strong>{state === 'current' ? tr('Сейчас', 'Now') : state === 'past' ? tr('Пройден', 'Passed') : tr('Рубеж', 'Milestone')}</strong><div className="cr-node-categories">{[...new Set(atLevel.flatMap((row) => row.categories))].map((category) => <span key={category} data-tone={category} title={labels[category]}><UiIcon name={categoryIcon[category]} /></span>)}</div></div>; })}
      </div>
      <div className="cr-roadmap-caption"><span>{tr('Ближайшие рубежи · шаги не в масштабе', 'Nearest milestones · steps not to scale')}</span><strong>{nearestLevel === undefined ? tr('Нет следующих рубежей', 'No upcoming milestones') : stateLabel(nearestLevel)}</strong></div>
    </section>
    <section className="companion-block cr-section cr-controls"><div role="group" aria-label={tr('Фильтр напоминаний', 'Reminder filter')}>{(['all', 'flasks', 'gear', 'power'] as ReminderFilter[]).map((value) => <button type="button" key={value} className="button-secondary" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? tr('Все', 'All') : <><UiIcon name={categoryIcon[value]} />{labels[value]}</>}</button>)}</div><label><input type="checkbox" checked={hidePast} onChange={(event) => setHidePast(event.target.checked)} />{tr('Скрыть пройденные', 'Hide passed levels')}</label></section>
    {reached.length > 0 && <section className="companion-block cr-section cr-reached" aria-live="polite"><h3><UiIcon name="bell" />{tr('Достигнуты рубежи', 'Milestones reached')}</h3><div>{reached.map((row) => <span key={row.key} data-tone={categoryOf(row)} data-pulse={pulse(row)}><UiIcon name={categoryIcon[categoryOf(row)]} />{levelLabel(row.level)} · {text(row.title)}</span>)}</div></section>}
    <section className="companion-block cr-section"><h3><UiIcon name="bell" /> {t('companion.nearest')}</h3>{next.length ? <div className="cr-next-grid">{next.map((row, index) => <div key={row.key}>{card(row, index === 0)}</div>)}</div> : <p>{tr('Нет ближайших рубежей по выбранному фильтру.', 'No upcoming milestones match this filter.')}</p>}</section>
    {(filter !== 'power') && <section className="companion-block cr-section"><h3><UiIcon name="swords" /> {t('companion.vendorRoadmap')}</h3><div className="cr-vendor-grid">{(['flasks','gear'] as const).filter((category) => filter === 'all' || filter === category).map((category) => {
      const group = visible.filter((row) => row.categories.includes(category));
      const upcoming = nearestReminders(group, current, 1)[0];
      const focus = group.find((row) => row.key === selected[category]) ?? upcoming ?? group[group.length - 1];
      return <div className="cr-vendor" data-tone={category} key={category}><h4><UiIcon name={categoryIcon[category]} />{labels[category]}</h4><div className="cr-level-grid" role="group" aria-label={labels[category]}>{group.map((row) => <button key={row.key} data-pulse={pulse(row)} type="button" className="button-secondary cr-level-button" data-state={reminderLevelState(row.level, current)} data-nearest={upcoming?.key === row.key} aria-pressed={focus?.key === row.key} aria-label={`${levelLabel(row.level)} · ${text(row.title)} · ${stateLabel(row.level)}`} onClick={() => setSelected((old) => ({ ...old, [category]: row.key }))}><strong>{row.level}</strong><UiIcon name={row.level === current ? 'compass' : current !== null && row.level < current ? 'check' : upcoming?.key === row.key ? 'arrow-right' : 'circle'} /></button>)}</div>{focus ? <div className="cr-selected-detail" key={focus.key}>{card(focus)}</div> : <p>{t('companion.remindersEmpty')}</p>}</div>;
    })}</div></section>}
    {(filter === 'all' || filter === 'power') && <section className="companion-block cr-section"><h3><UiIcon name="zap" /> {t('companion.powerSpikes')}</h3><div className="cr-power-list">{visible.filter((row) => row.categories.includes('power')).map((row) => <div className="cr-power-row" data-tone="power" data-state={reminderLevelState(row.level,current)} data-nearest={nearestPower?.key === row.key} key={row.key}><span className="cr-power-level">{row.level}</span><details className="cr-power-details" data-pulse={pulse(row)}><summary><UiIcon name="zap" /><span><small>{nearestPower?.key === row.key && current !== null && row.level > current ? `${tr('Ближайший', 'Nearest')} · ` : ''}{stateLabel(row.level)}</small><strong>{text(row.title)}</strong></span><UiIcon name="chevron-down" className="cr-chevron" /></summary>{advice(row)}</details></div>)}</div>{!visible.some((row) => row.categories.includes('power')) && <p>{t('companion.remindersEmpty')}</p>}</section>}
    {dismissed.length > 0 && <section className="companion-block cr-section"><details><summary className="cr-history-summary">{t('companion.dismissedReminders')} · {dismissed.length}</summary><div className="cr-history-grid">{dismissed.map((row) => <div key={row.key}>{card(row)}</div>)}</div></details></section>}
  </div>;
}
