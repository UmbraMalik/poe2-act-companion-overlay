import { useState } from 'react';
import type { AppLanguage } from '../shared/types';

export type AchievementKind = 'launch' | 'act' | 'record' | 'reward' | 'diamond';
const labels: Record<AchievementKind, [string, string]> = {
  launch: ['POE2 ACT COMPANION', 'POE2 ACT COMPANION'], act: ['Акт завершён', 'Act completed'],
  record: ['Личный рекорд', 'Personal best'], reward: ['Бонус получен', 'Bonus unlocked'], diamond: ['Diamond Edition', 'Diamond Edition']
};

export function RunAchievement({ kind, language, effects = true }: { kind: AchievementKind; language: AppLanguage; effects?: boolean }) {
  const [replay, setReplay] = useState(0);
  return <div className="run-achievement" data-kind={kind} data-motion={effects ? 'on' : 'off'}>
    <div className="run-achievement-stage" key={`${kind}-${replay}`}>
      <svg viewBox="0 0 240 160" aria-hidden="true">
        <g className="run-achievement-rays" fill="none" stroke="currentColor" strokeWidth="1"><circle cx="120" cy="80" r="63" strokeDasharray="3 12" /><circle cx="120" cy="80" r="52" />{Array.from({ length: 12 }, (_, i) => <path key={i} d="M120 7V20" transform={`rotate(${i * 30} 120 80)`} />)}</g>
        <g className="run-achievement-seal" stroke="currentColor" fill="none" strokeWidth="2"><path d="M120 27 173 80 120 133 67 80Z"/><path d="M120 38 162 80 120 122 78 80Z"/>{kind === 'diamond' ? <path d="M94 65h52l12 17-38 31-38-31zM94 65l26 48 26-48M82 82h76"/> : kind === 'record' ? <path d="M104 57h32v12c0 15-6 23-16 23s-16-8-16-23zM104 62H94c0 16 7 19 14 20M136 62h10c0 16-7 19-14 20M120 92v12m-14 0h28"/> : kind === 'reward' || kind === 'act' ? <path d="m96 80 16 17 34-39" strokeWidth="5"/> : <path d="M100 60h22a14 14 0 0 1 0 28h-22v20M100 60v28M132 89l14 19"/>}</g>
      </svg>
      <strong>{labels[kind][language === 'ru' ? 0 : 1]}</strong>
    </div>
    <button type="button" className="button-secondary" onClick={() => setReplay(value => value + 1)}>{language === 'ru' ? 'Повторить эффект' : 'Replay effect'}</button>
  </div>;
}
