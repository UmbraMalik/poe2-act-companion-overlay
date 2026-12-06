import { useState } from 'react';
import type { AppLanguage } from '../../shared/types';
import type { RunShareData } from '../../shared/run-share';
import { RunShareCard } from '../RunSharePanel';
import { RunAchievement, type AchievementKind } from '../RunAchievement';
import { RiveDevPreview } from './RiveDevPreview';

const demo: RunShareData = { profile: 'legacy-0.5', elapsedMs: 20538000, completedActs: 5, totalActs: 5, level: 65, bonuses: { done: 25, total: 25 }, pauses: 3, outcome: 't15', personalBest: true, previousBestDeltaMs: -1104000, demo: true };
export default function VisualEffectsLab({ language }: { language: AppLanguage }) {
  const ru = language === 'ru';
  const [mode, setMode] = useState<'record' | 'campaign' | 'saved'>('record');
  const [kind, setKind] = useState<AchievementKind>('record');
  const [effects, setEffects] = useState(true);
  const data: RunShareData = mode === 'record' ? demo : mode === 'campaign' ? { ...demo, outcome: 'campaign', personalBest: false, previousBestDeltaMs: null } : { ...demo, elapsedMs: 4903000, completedActs: 2, level: 34, bonuses: { done: 8, total: 25 }, outcome: 'saved', personalBest: false, previousBestDeltaMs: null };
  return <div className="settings-subsection visual-effects-lab">
    <h3 className="settings-subtitle">Visual Lab · DEV</h3>
    <p className="helper-text">{ru ? 'Тестовые данные не изменяют реальный забег, историю или Discord.' : 'Demo data does not change the actual run, history or Discord.'}</p>
    <div className="button-row">{(['record', 'campaign', 'saved'] as const).map(value => <button type="button" key={value} className="button-secondary" aria-pressed={mode === value} onClick={() => setMode(value)}>{({ record: ru ? 'T15 / рекорд' : 'T15 / PB', campaign: ru ? 'Кампания' : 'Campaign', saved: ru ? 'Незавершённый' : 'Partial run' })[value]}</button>)}</div>
    <RunShareCard data={data} language={language} />
    <h4>{ru ? 'Прототипы эффектов · SVG/CSS' : 'Effect prototypes · SVG/CSS'}</h4>
    <div className="button-row">{(['launch', 'act', 'record', 'reward', 'diamond'] as const).map(value => <button type="button" key={value} className="button-secondary" aria-pressed={kind === value} onClick={() => setKind(value)}>{({ launch: ru ? 'Эмблема' : 'Logo', act: ru ? 'Акт' : 'Act', record: ru ? 'Рекорд' : 'PB', reward: ru ? 'Награда' : 'Reward', diamond: 'Diamond' })[value]}</button>)}</div>
    <label className="toggle-card"><input type="checkbox" checked={effects} onChange={event => setEffects(event.target.checked)}/>{ru ? 'Анимации' : 'Animations'}</label>
    <RunAchievement kind={kind} language={language} effects={effects}/>
    <RiveDevPreview language={language}/>
  </div>;
}
