import { useState, type ReactNode } from 'react';
import { UiIcon, type UiIconName } from '../UiIcon';
import type { SettingsSectionId } from '../settings-search';
import type { AppLanguage, AppTheme } from '../../shared/types';
import { getCampaignXpGap } from '../../shared/campaign-xp';
import { formatAppTheme } from '../pages/settings-formatters';
import type { SettingsSelectOption } from './SettingsSelect';

export const SETTINGS_SECTION_ICONS: Record<SettingsSectionId, UiIconName> = {
  'settings-first-run': 'play',
  'settings-language': 'branch',
  'settings-campaign': 'map',
  'settings-updates': 'arrow-right',
  'settings-log-file': 'panel',
  'settings-live-update': 'zap',
  'settings-timer': 'timer',
  'settings-level-reminders': 'bell',
  'settings-overlay': 'panel',
  'settings-detail-panel': 'chart',
  'settings-simulate': 'compass',
  'settings-local-progress': 'shield',
  'settings-discord': 'panel',
  'settings-advanced': 'zap',
  'settings-developer': 'settings',
};

export function SettingsSectionTitle({ id, children }: { id: SettingsSectionId; children: ReactNode }) {
  return <h2 className="settings-section-title sp-section-title"><UiIcon name={SETTINGS_SECTION_ICONS[id]} size={16} /><span>{children}</span></h2>;
}

export function SettingsOverview({ items }: { items: Array<{ label: string; value: ReactNode; icon: UiIconName; tone?: string }> }) {
  return <dl className="sp-overview">{items.map(({ label, value, icon, tone }) => <div key={label} className={`sp-overview-item ${tone ?? ''}`}><dt><UiIcon name={icon} size={14} />{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function SettingsSegments<T extends string | number>({ ariaLabel, value, options, onChange }: {
  ariaLabel: string; value: T; options: Array<SettingsSelectOption<T>>; onChange: (value: T) => void;
}) {
  return <div className="sp-segments" role="group" aria-label={ariaLabel}>{options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => { if (value !== option.value) onChange(option.value); }}>{option.label}</button>)}</div>;
}

export function SettingsThemeChoices({ language, value, onChange }: { language: AppLanguage; value: AppTheme; onChange: (theme: AppTheme) => void }) {
  const ru = language === 'ru';
  return <div className="sp-choice-grid" role="group" aria-label={ru ? 'Тема' : 'Theme'}>{(['classic', 'dark_fantasy'] as AppTheme[]).map(theme => <button key={theme} type="button" className="sp-theme-choice" data-theme={theme} aria-pressed={value === theme} onClick={() => onChange(theme)}>
    <span className="sp-choice-heading"><UiIcon name={theme === 'classic' ? 'sun' : 'moon'} /><strong>{formatAppTheme(theme, language)}</strong><UiIcon name={value === theme ? 'check' : 'circle'} /></span>
    <span className="sp-theme-sample" aria-hidden="true"><span>{ru ? 'АКТ 1 · КЛИРФЕЛЛ' : 'ACT 1 · CLEARFELL'}</span><b>0:28:14</b><span className="sp-sample-task"><UiIcon name="compass" />{ru ? 'Что в локации' : 'Zone tasks'}</span><span className="sp-sample-bonus"><UiIcon name="gift" />{ru ? 'Бонусы зоны' : 'Zone bonuses'}</span></span>
    <small>{value === theme ? (ru ? 'Выбрано' : 'Selected') : (ru ? 'Выбрать тему' : 'Select theme')}</small>
  </button>)}</div>;
}

export function SettingsActColors({ enabled }: { enabled: boolean }) {
  return <div className="sp-act-strip sp-act-preview" data-enabled={enabled} aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i} data-act={i + 1}>{i + 1}</span>)}</div>;
}

/** Local calculator, no IPC, log writes or run mutations. */
export function SettingsXpSandbox({ language }: { language: AppLanguage }) {
  const ru = language === 'ru';
  const [character, setCharacter] = useState('3');
  const [area, setArea] = useState('11');
  const result = getCampaignXpGap(Number(character), Number(area));
  return <div className="sp-xp-sandbox settings-subsection">
    <h3 className="settings-subtitle"><UiIcon name="chart" /> {ru ? 'Проверка штрафа XP' : 'XP penalty test'}</h3>
    <p className="helper-text">{ru ? 'Локальный расчёт для уровней 1–65. Не меняет лог, персонажа и прогресс забега.' : 'Local calculation for levels 1–65. Does not change the log, character or run progress.'}</p>
    <div className="settings-grid"><label className="settings-field"><span>{ru ? 'Уровень персонажа' : 'Character level'}</span><input type="number" min={1} max={65} step={1} value={character} onChange={e => setCharacter(e.target.value)} /></label><label className="settings-field"><span>{ru ? 'Уровень области' : 'Area level'}</span><input type="number" min={1} max={65} step={1} value={area} onChange={e => setArea(e.target.value)} /></label></div>
    <div className="sp-notice" role="status" data-tone={result ? (result.excess ? 'warning' : 'ok') : 'neutral'}><UiIcon name={result && !result.excess ? 'check' : 'alert-triangle'} /><span>{result ? `${ru ? 'Без штрафа' : 'No-penalty range'}: ${result.minimumAreaLevel}–${result.maximumAreaLevel} · ${result.excess ? `${ru ? 'Превышение порога' : 'Excess'}: +${result.excess}` : (ru ? 'XP: без штрафа' : 'XP: no penalty')}` : (ru ? 'Введи два целых уровня от 1 до 65.' : 'Enter two integer levels from 1 to 65.')}</span></div>
  </div>;
}
