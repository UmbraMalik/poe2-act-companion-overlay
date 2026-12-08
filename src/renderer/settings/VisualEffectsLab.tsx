import { useState } from 'react';
import type { AppLanguage, VisualFxIntensity } from '../../shared/types';
import type { RunShareData } from '../../shared/run-share';
import { RunShareCard } from '../RunSharePanel';
import { AchievementSeal, RunAchievement, type AchievementKind } from '../RunAchievement';
import { RiveDevPreview } from './RiveDevPreview';

const demo: RunShareData = { profile: 'release-1.0', elapsedMs: 20538000, completedActs: 6, totalActs: 6, level: 65, bonuses: { done: 31, total: 31 }, pauses: 3, outcome: 't15', personalBest: true, previousBestDeltaMs: -1104000, recordedAt: Date.UTC(2026, 11, 6, 12), actTimes: [2100000, 2900000, 4100000, 3500000, 2400000, 2300000].map((durationMs, index) => ({ act: index + 1, durationMs })), demo: true };
export default function VisualEffectsLab({ language }: { language: AppLanguage }) {
  const ru = language === 'ru';
  const [mode, setMode] = useState<'record' | 'campaign' | 'saved'>('record');
  const [kind, setKind] = useState<AchievementKind>('record');
  const [effects, setEffects] = useState(true);
  const [intensity, setIntensity] = useState<VisualFxIntensity>('rich');
  const [compactReplay, setCompactReplay] = useState(0);
  const data: RunShareData = mode === 'record' ? demo : mode === 'campaign' ? { ...demo, outcome: 'campaign', personalBest: false, previousBestDeltaMs: null } : { ...demo, elapsedMs: 4903000, completedActs: 2, actTimes: [{ act: 1, durationMs: 2100000 }, { act: 2, durationMs: 2400000 }], level: 34, bonuses: { done: 8, total: 31 }, outcome: 'saved', personalBest: false, previousBestDeltaMs: null };
  return <div className="settings-subsection visual-effects-lab">
    <h3 className="settings-subtitle">Visual Lab · DEV</h3>
    <p className="helper-text">{ru ? 'Тестовые данные не изменяют реальный забег, историю или Discord.' : 'Demo data does not change the actual run, history or Discord.'}</p>
    <div className="button-row">{(['record', 'campaign', 'saved'] as const).map(value => <button type="button" key={value} className="button-secondary" aria-pressed={mode === value} onClick={() => setMode(value)}>{({ record: ru ? 'T15 / рекорд' : 'T15 / PB', campaign: ru ? 'Кампания' : 'Campaign', saved: ru ? 'Незавершённый' : 'Partial run' })[value]}</button>)}</div>
    <RunShareCard key={mode} data={data} language={language} />
    <h4>{ru ? 'Художественные печати · SVG/CSS' : 'Achievement seals · SVG/CSS'}</h4>
    <div className="button-row">{(['launch', 'act', 'record', 'reward', 'diamond'] as const).map(value => <button type="button" key={value} className="button-secondary" aria-pressed={kind === value} onClick={() => setKind(value)}>{({ launch: ru ? 'Эмблема' : 'Logo', act: ru ? 'Акт' : 'Act', record: ru ? 'Рекорд' : 'PB', reward: ru ? 'Награда' : 'Reward', diamond: 'Diamond' })[value]}</button>)}</div>
    <label className="toggle-card"><input type="checkbox" checked={effects} onChange={event => setEffects(event.target.checked)}/>{ru ? 'Анимации' : 'Animations'}</label>
    <div className="button-row">{(['subtle', 'normal', 'rich', 'off'] as const).map(value => <button type="button" key={value} className="button-secondary" aria-pressed={intensity === value} onClick={() => setIntensity(value)}>{({subtle: ru ? 'Мягко' : 'Subtle', normal: ru ? 'Обычно' : 'Normal', rich: ru ? 'Насыщенно' : 'Rich', off: ru ? 'Без эффектов' : 'Off'})[value]}</button>)}</div>
    <RunAchievement kind={kind} language={language} effects={effects} intensity={intensity}/>
    <div className="visual-lab-compact"><AchievementSeal key={`${kind}-${compactReplay}`} kind={kind} intensity={effects ? intensity : 'off'} compact/><span>{ru ? 'Размер реального уведомления' : 'Actual notification size'}</span><button type="button" className="button-secondary" disabled={!effects || intensity === 'off'} onClick={() => setCompactReplay(value => value + 1)}>{ru ? 'Повторить' : 'Replay'}</button></div>
    <p className="helper-text">{ru ? 'Diamond — художественный предпросмотр; Rive ниже остаётся отдельным тестом движка.' : 'Diamond is an artwork preview; Rive below remains a separate runtime test.'}</p>
    <RiveDevPreview language={language}/>
  </div>;
}
