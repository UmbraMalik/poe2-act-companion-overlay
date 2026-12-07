import { useMemo, useRef, useState } from 'react';
import { formatCampaignBonusGroupLabel, getCampaignBonusGroupKey } from '../i18n/campaign-labels';
import { getCampaignBonusView } from '../i18n/data';
import { translate } from '../i18n/translations';
import { isProvisionalCampaignBonus } from '../shared/campaign-profile';
import { getCampaignBonusProvenanceView } from '../shared/campaign-bonus-provenance';
import type { AppLanguage, AppSnapshot, CampaignBonusDefinition, GameNamesLanguage, ZoneAct } from '../shared/types';
import { ANCIENT_VOWS_ID, buildCompanionBonusModel, matchesBonusFilter, type BonusFilter } from './companion-bonus-model';
import { UiIcon, type UiIconName } from './UiIcon';

type Props = {
  snapshot: AppSnapshot; language: AppLanguage; names: GameNamesLanguage | undefined; nowAct: ZoneAct | null;
  busy: boolean; pulseIds: readonly string[];
  onMark: (id: string, done: boolean) => Promise<unknown>;
  onChoice: (id: string, value: string) => Promise<unknown>;
  onReset: () => Promise<unknown>;
};

function rewardVisual(bonus: CampaignBonusDefinition): { icon: UiIconName; tone: string } {
  switch (bonus.reward.type) {
    case 'cold_resistance': return { icon: 'snowflake', tone: 'cold' };
    case 'fire_resistance': return { icon: 'flame', tone: 'fire' };
    case 'lightning_resistance': return { icon: 'zap', tone: 'lightning' };
    case 'charm_slots': return { icon: 'shield', tone: 'green' };
    case 'spirit': return { icon: 'diamond', tone: 'spirit' };
    case 'flat_life': case 'increased_life': return { icon: 'heart', tone: 'life' };
    case 'increased_mana': return { icon: 'droplet', tone: 'mana' };
    case 'weapon_set_passive_points': case 'passive_points': return { icon: 'swords', tone: 'gold' };
    case 'choice': return { icon: 'branch', tone: 'spirit' };
    case 'utility': return { icon: 'settings', tone: 'gold' };
    default: return { icon: 'gift', tone: 'gold' };
  }
}
function Progress({ value, total, label }: { value: number; total: number; label: string }) {
  return <div className="cb-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total || 1} aria-valuenow={Math.min(value, total || 1)}>
    <i style={{ width: `${total ? Math.min(100, Math.max(0, value / total * 100)) : 0}%` }} />
  </div>;
}

export function CompanionBonuses({ snapshot, language, names, nowAct, busy, pulseIds, onMark, onChoice, onReset }: Props) {
  const { config } = snapshot;
  const profile = config.campaignProfile;
  const tr = (ru: string, en: string) => language === 'ru' ? ru : en;
  const t = (key: string, args?: Record<string, string | number>) => translate(language, key, args);
  const [selection, setSelection] = useState('all');
  const [filter, setFilter] = useState<BonusFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const controlsRef = useRef<HTMLElement>(null);
  const model = useMemo(() => buildCompanionBonusModel(snapshot.campaignBonuses, config.campaignBonusProgress,
    profile, new Set(config.visitedZones.map((zone) => zone.zoneId)), snapshot.currentGuideEntry?.id ?? null),
    [snapshot.campaignBonuses, config.campaignBonusProgress, config.visitedZones, profile, snapshot.currentGuideEntry?.id]);
  const { totals } = model;
  const currentKey = nowAct === null ? null : getCampaignBonusGroupKey(nowAct, profile);
  const selected = selection === 'current' ? (model.groups.some((group) => group.key === currentKey) ? currentKey ?? 'all' : 'all') : model.groups.some((group) => group.key === selection) ? selection : 'all';
  const visible = model.groups.filter((group) => selected === 'all' || selected === group.key);
  const chooseAct = (key: string) => { setSelection(key); setConfirmReset(false); };
  const selectFilter = (value: BonusFilter) => { setFilter(value); setConfirmReset(false); };
  const attention = (value: BonusFilter) => { chooseAct('all'); selectFilter(value); controlsRef.current?.scrollIntoView({ block: 'start' }); };
  const metrics: { label: string; value: string; icon: UiIconName; tone: string; count?: number; total?: number }[] = [
    { label: t('companion.bonusCategories.weapon_set_passive'), value: `${totals.weaponSetPassivePoints} / ${model.passiveTarget}`, icon: 'swords', tone: 'gold', count: totals.weaponSetPassivePoints, total: model.passiveTarget },
    { label: t('companion.bonusCategories.spirit'), value: `${totals.spirit} / ${model.spiritTarget}`, icon: 'diamond', tone: 'spirit', count: totals.spirit, total: model.spiritTarget },
    { label: t('common.cold'), value: `+${totals.coldResistance}%`, icon: 'snowflake', tone: 'cold' },
    { label: t('common.fire'), value: `+${totals.fireResistance}%`, icon: 'flame', tone: 'fire' },
    { label: t('common.lightning'), value: `+${totals.lightningResistance}%`, icon: 'zap', tone: 'lightning' },
    { label: t('companion.bonusCategories.life'), value: t('companion.lifeSummary', { flat: totals.flatLife, percent: totals.increasedLife }), icon: 'heart', tone: 'life' },
    { label: t('companion.bonusCategories.mana'), value: t('companion.manaSummary', { percent: totals.increasedMana }), icon: 'droplet', tone: 'mana' },
    { label: tr('Ячейки оберегов', 'Charm slots'), value: `+${model.charmSlots}`, icon: 'shield', tone: 'green' }
  ];
  return <div className="companion-tab-layout cb-dashboard" data-cb-fx={config.overlayEffectsEnabled ? config.visualFxIntensity : 'off'}>
    <section className="companion-block cb-summary">
      <div className="cb-heading"><div><h3><UiIcon name="gift" /> {tr('Бонусы кампании', 'Campaign bonuses')}</h3><p>{tr('Прогресс по известным наградам выбранного профиля', 'Progress through known rewards in the selected profile')}</p></div><strong>{totals.done} / {totals.total}</strong></div>
      <Progress value={totals.done} total={totals.total} label={tr('Прогресс наград', 'Reward progress')} />
      <div className="cb-metric-grid">{metrics.map((metric) => <div key={metric.tone} className="cb-metric" data-tone={metric.tone}>
        <span><UiIcon name={metric.icon} /> {metric.label}</span><strong>{metric.value}</strong>
        {metric.total !== undefined && <Progress value={metric.count ?? 0} total={metric.total} label={metric.label} />}
      </div>)}</div>
      <div className="cb-attributes">{([{ label: tr('Сила','Strength'), value: totals.strength, tone: 'life' }, { label: tr('Ловкость','Dexterity'), value: totals.dexterity, tone: 'green' }, { label: tr('Интеллект','Intelligence'), value: totals.intelligence, tone: 'mana' }]).map((item) => <div key={item.tone} data-tone={item.tone}><span>{item.label}</span><strong>+{item.value}</strong></div>)}</div>
      <p className="cb-help">{t('companion.bonusSummaryHelp')}</p>
      <div className="cb-attention"><button type="button" className="button-secondary" onClick={() => attention('review')}><UiIcon name="alert-triangle" /> {tr('Проверить посещённые зоны', 'Review visited zones')} <strong>{model.reviewCount}</strong></button><button type="button" className="button-secondary" onClick={() => attention('choice')}><UiIcon name="branch" /> {tr('Уточнить выбор', 'Confirm choices')} <strong>{model.choiceCount}</strong></button></div>
    </section>
    <section className="companion-block cb-controls" ref={controlsRef}>
      <h3><UiIcon name="map" /> {tr('Бонусы по актам', 'Bonuses by act')}</h3>
      <div className="cb-act-grid" role="group" aria-label={tr('Выбор акта','Select act')}>
        {model.groups.map((group) => <button key={group.key} type="button" className="button-secondary cb-act" data-act={config.overlayActColorsEnabled ? group.key : undefined} aria-pressed={selected === group.key} onClick={() => chooseAct(group.key)}>
          <span>{formatCampaignBonusGroupLabel(group.act, language, profile)}<b>{group.items.length ? `${group.done}/${group.items.length}` : '—'}</b></span>
          <span className="cb-mini" aria-hidden="true"><i style={{width: `${group.items.length ? group.done / group.items.length * 100 : 0}%`}} /></span>
        </button>)}
      </div>
      <div className="cb-filters"><div role="group" aria-label={tr('Область просмотра','Act scope')}><button type="button" className="button-secondary" aria-pressed={selection === 'all' || selected === 'all' && selection !== 'current'} onClick={() => chooseAct('all')}>{tr('Все акты','All acts')}</button><button type="button" className="button-secondary" disabled={!currentKey || !model.groups.some((g) => g.key === currentKey)} aria-pressed={selection === 'current'} onClick={() => chooseAct('current')}>{tr('Текущий акт','Current act')}</button></div>
      <div role="group" aria-label={tr('Фильтр наград','Reward filter')}>{([{id:'all',label:tr('Все','All')},{id:'pending',label:tr('Не получено','Unclaimed')},{id:'done',label:tr('Получено','Marked')},{id:'attention',label:tr('Проверить','Review')},{id:'review',label:tr('Посещённые','Visited, unmarked')},{id:'choice',label:tr('Уточнить выбор','Unconfirmed choices')} ] as {id: BonusFilter; label: string}[]).map((item) => <button key={item.id} type="button" className="button-secondary" aria-pressed={filter === item.id} onClick={() => selectFilter(item.id)}>{item.label}</button>)}</div></div>
    </section>
    <div className="cb-groups">{visible.map((group) => {
      const rows = group.items.filter((row) => matchesBonusFilter(row, filter));
      if (!rows.length && selected === 'all' && filter !== 'all') return null;
      return <section className="companion-block cb-act-section" key={group.key} data-act={config.overlayActColorsEnabled ? group.key : undefined}>
        <div className="cb-heading"><h3>{formatCampaignBonusGroupLabel(group.act, language, profile)}</h3><span>{group.done} / {group.items.length}</span></div>
        {group.items.length > 0 && <Progress value={group.done} total={group.items.length} label={formatCampaignBonusGroupLabel(group.act, language, profile)} />}
        {!rows.length ? <p className="cb-empty">{group.items.length ? tr('Нет наград по выбранному фильтру.', 'No rewards match this filter.') : tr('Данные о наградах пока не добавлены.', 'Reward data has not been added yet.')}</p> : <div className="cb-card-grid">{rows.map((row) => {
          const { bonus, done, mark, choices, selected: choice, choicePending, needsReview } = row;
          const view = getCampaignBonusView(bonus, language, names);
          const visual = rewardVisual(bonus);
          const details = view?.displayDetails ?? bonus.details;
          const provenance = getCampaignBonusProvenanceView(mark, language);
          const state = choicePending ? 'choice' : done ? 'done' : needsReview ? 'review' : 'pending';
          const status = choicePending ? tr('Нужно подтвердить выбор', 'Choice needs confirmation') : done ? tr('Получено / отмечено', 'Received / marked') : needsReview ? tr('Зона посещена — проверь награду', 'Visited zone — review reward') : tr('Предстоит получить', 'Not marked yet');
          return <article className={`cb-reward${done && pulseIds.includes(bonus.id) ? ' cb-pulse' : ''}`} key={bonus.id} data-state={state}>
            <div className="cb-reward-head"><div className="cb-reward-icon" data-tone={visual.tone}><UiIcon name={visual.icon} /></div><div><h4>{view?.displayTitle ?? bonus.title}</h4><p>{view?.displayZoneName ?? bonus.zone_ru} · {view?.displaySource ?? bonus.source}</p><small className="cb-category">{t(`companion.bonusCategories.${choices.length ? 'choice' : ['weapon_set_passive','resistance','spirit','life','mana','utility'].includes(bonus.category) ? bonus.category : 'default'}`)}</small></div></div>
            <div className="cb-reward-status"><UiIcon name={choicePending ? 'branch' : done ? 'check' : needsReview ? 'alert-triangle' : 'circle'} /> {status}</div>
            {isProvisionalCampaignBonus(bonus, profile) && <small className="cb-verification">{tr('Предварительная награда: источник и условия в 1.0 не подтверждены. Пока только ручная отметка.', 'Provisional reward: source and conditions in 1.0 are unconfirmed. Manual marking only for now.')}</small>}
            {bonus.needsVerification && <small className="cb-verification">{t('companion.verify')}</small>}
            {details.length > 0 && (done ? <details className="cb-instructions"><summary>{tr('Инструкция', 'Instructions')}</summary><ul>{details.map((line, index) => <li key={index}>{line}</li>)}</ul></details> : <ul className="cb-instructions">{details.map((line, index) => <li key={index}>{line}</li>)}</ul>)}
            {bonus.id === ANCIENT_VOWS_ID && <div className="cb-shared-reward"><UiIcon name="shield" /> {tr('+1 ячейка оберега — общая награда', '+1 Charm slot — shared reward')}</div>}
            {done && choices.length > 0 && <div className="cb-choice" role="group" aria-label={t('companion.bonusChoiceLabel')}><strong>{t('companion.bonusChoiceLabel')}</strong>{choices.map((option) => <button type="button" className="button-secondary" key={option.value} aria-pressed={choice?.value === option.value} disabled={busy} onClick={() => { void onChoice(bonus.id, option.value); }}><UiIcon name={choice?.value === option.value ? 'check' : 'circle'} /><span>{language === 'ru' ? option.ru : option.en}</span></button>)}<button type="button" className="button-secondary cb-choice-clear" aria-pressed={!choice} disabled={busy} onClick={() => { void onChoice(bonus.id, ''); }}>{t('companion.bonusChoiceUnknown')}</button></div>}
            <div className="cb-reward-footer">{provenance && <small className={`cb-provenance is-${provenance.source}`}>{provenance.line}</small>}<button type="button" className="button-secondary cb-mark" disabled={busy} onClick={() => { void onMark(bonus.id, !done); }}>{done ? t('companion.clearMark') : t('companion.markDone')}</button></div>
          </article>;
        })}</div>}
      </section>;
    })}{!visible.some((group) => group.items.some((row) => matchesBonusFilter(row, filter))) && selected === 'all' && filter !== 'all' && <p className="cb-empty">{tr('Нет наград по выбранному фильтру.', 'No rewards match this filter.')}</p>}</div>
    <section className="cb-reset">{confirmReset ? <><p role="alert">{tr('Сбросить все сохранённые отметки бонусов и выбранные варианты во всех профилях?', 'Reset all saved bonus marks and recorded choices across profiles?')}</p><button type="button" className="button-secondary" disabled={busy} onClick={() => { void onReset().then(() => setConfirmReset(false)); }}>{tr('Подтвердить сброс','Confirm reset')}</button><button type="button" className="button-secondary" onClick={() => setConfirmReset(false)}>{tr('Отмена','Cancel')}</button></> : <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmReset(true)}>{t('companion.resetBonusMarks')}</button>}</section>
  </div>;
}
