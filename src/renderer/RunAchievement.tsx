import { memo, useId, useState } from 'react';
import type { AppLanguage, VisualFxIntensity } from '../shared/types';

export type AchievementKind = 'launch' | 'act' | 'record' | 'reward' | 'diamond';
const labels: Record<AchievementKind, [string, string]> = {
  launch: ['POE2 ACT COMPANION', 'POE2 ACT COMPANION'], act: ['Акт завершён', 'Act completed'],
  record: ['Личный рекорд', 'Personal best'], reward: ['Бонус отмечен', 'Bonus marked'], diamond: ['Diamond Edition', 'Diamond Edition']
};
const palettes: Record<AchievementKind, [string, string, string]> = {
  launch: ['#fff2c2', '#d6aa62', '#56341d'], act: ['#ffe9af', '#c99c58', '#63401e'],
  record: ['#fff8db', '#f2c66b', '#8b501b'], reward: ['#e1ffd8', '#90c99c', '#285b48'],
  diamond: ['#f1faff', '#a7d5ff', '#4c4393']
};
const runePaths = ['M-3 4V-4L3 0V4', 'M-4 4L0 -4 4 4M-2 1H2', 'M-3 -4V4H3L-3 -1', 'M-4 0L0 -4 4 0 0 4Z', 'M-3 4L3 -4M-3 -4V1H3'];

function Insignia({ kind, metal, facet }: { kind: AchievementKind; metal: string; facet: string }) {
  const fill = `url(#${metal})`, crystal = `url(#${facet})`;
  switch (kind) {
    case 'launch': return <g stroke={fill} strokeLinejoin="round"><path d="M80 53L120 37 160 53 154 107 120 136 86 107Z" fill="#110e16" strokeWidth="2"/><path d="M89 60L120 48 151 60 145 103 120 122 95 103Z" fill="none" opacity=".7"/><path d="M102 108V68H117Q135 68 135 82T117 96H102M138 91L147 108H130" fill="none" strokeWidth="5" strokeLinecap="square"/><path d="M120 42V52M120 123V131" strokeWidth="2"/></g>;
    case 'act': return <g stroke={fill} strokeLinejoin="round"><path d="M81 113V82Q81 45 120 39Q159 45 159 82V113H146V81Q146 58 120 53Q94 58 94 81V113Z" fill={fill} fillOpacity=".35" strokeWidth="2"/><path d="M73 117H167M79 124H161M105 113V78L120 65 135 78V113" fill="none" strokeWidth="2"/><path d="M120 69V110M106 91H134" opacity=".55"/><path d="M120 37L125 46 120 54 115 46Z" fill={fill}/><path d="M101 119H139" strokeWidth="4"/></g>;
    case 'record': return <g stroke={fill} strokeLinejoin="round"><path d="M99 59H141L137 85Q134 99 120 102Q106 99 103 85Z" fill={fill} fillOpacity=".75" strokeWidth="2"/><path d="M100 66H85Q85 89 105 90M140 66H155Q155 89 135 90" fill="none" strokeWidth="3"/><path d="M120 102V117M108 118H132L138 125H102Z" fill={fill} strokeWidth="3"/><path d="M115 66H125L122 77 130 85 120 82 110 85 118 77Z" fill="#392219" strokeWidth="1"/>{[-1,1].map(side=><g key={side} transform={`translate(120 89) scale(${side} 1)`}><path d="M-40 -14Q-48 14 -18 34" fill="none" strokeWidth="1.8"/>{[0,1,2,3].map(i=><path key={i} d="M-42 -9Q-53 -16 -52 -27Q-40 -24 -42 -9Z" transform={`translate(${i*i*1.5} ${i*10}) rotate(${-i*12} -42 -9)`} fill={fill} strokeWidth=".6"/>)}</g>)}</g>;
    case 'reward': return <g stroke={fill} strokeLinejoin="round"><path d="M120 40L147 68 140 105 120 132 100 105 93 68Z" fill={crystal} strokeWidth="2"/><path d="M120 40V132M93 68L120 82 147 68M100 105L120 82 140 105" fill="none" strokeWidth="1.5"/><path d="M120 47L103 69 120 80Z" fill="#fff" opacity=".45" stroke="none"/><path d="M77 91H93M147 91H163M120 30V38M120 134V142" strokeWidth="2"/></g>;
    case 'diamond': return <g stroke={fill} strokeLinejoin="round"><path d="M80 68L99 48H141L160 68 120 129Z" fill={crystal} strokeWidth="2"/><path d="M80 68H160M99 48L110 68 120 129 130 68 141 48M99 48L120 68 141 48" fill="none" strokeWidth="1.5"/><path d="M99 48L110 68H80Z" fill="#fff" fillOpacity=".5"/><path d="M130 68L160 68 120 129Z" fill="#5343b0" fillOpacity=".42"/><path d="M120 30V42M78 48L86 55M162 48L154 55" strokeWidth="2"/></g>;
  }
}

/** Shared artwork: same seal in the lab, header, live notices and results. No timers or continuous loops. */
export const AchievementSeal = memo(function AchievementSeal({ kind, intensity = 'normal', compact = false }: { kind: AchievementKind; intensity?: VisualFxIntensity; compact?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [light, mid, dark] = palettes[kind];
  return <svg className="achievement-seal-art" data-kind={kind} data-intensity={intensity} data-compact={compact ? 'yes' : 'no'} viewBox="0 0 240 180" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${id}-metal`} x1="0" y1="0" x2=".8" y2="1"><stop stopColor={light}/><stop offset=".47" stopColor={mid}/><stop offset=".7" stopColor={dark}/><stop offset="1" stopColor={light}/></linearGradient>
      <linearGradient id={`${id}-facet`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={light}/><stop offset=".32" stopColor={mid}/><stop offset=".74" stopColor={dark}/><stop offset="1" stopColor={mid}/></linearGradient>
      <radialGradient id={`${id}-halo`}><stop stopColor={mid} stopOpacity=".25"/><stop offset="1" stopColor={mid} stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="120" cy="90" rx="108" ry="89" fill={`url(#${id}-halo)`}/>
    <g className="achievement-orbit" stroke={mid} fill="none">
      <circle cx="120" cy="90" r="80" opacity=".25"/><circle cx="120" cy="90" r="74" strokeDasharray="1 5" opacity=".65"/><circle cx="120" cy="90" r="63" opacity=".65"/>
      <path d="M120 8L202 90 120 172 38 90Z" opacity=".45"/>
      {Array.from({length:12}, (_,i)=><g key={i} transform={`rotate(${i*30} 120 90)`}><path d="M120 12V19M116 23L120 19 124 23" opacity=".8"/><path d={runePaths[i%runePaths.length]} transform="translate(120 27)" opacity=".7"/></g>)}
    </g>
    <g className="achievement-insignia"><Insignia kind={kind} metal={`${id}-metal`} facet={`${id}-facet`}/></g>
    {intensity !== 'off' && intensity !== 'subtle' && !compact && <g className="achievement-sparks" fill={light}>{Array.from({length:intensity === 'rich' ? 16 : 8},(_,i)=>{
      const a=i*2.399963, r=67+(i%3)*13; return <path key={i} className="achievement-spark" style={{animationDelay:`${180+i*43}ms`}} transform={`translate(${120+Math.cos(a)*r} ${90+Math.sin(a)*r*.85})`} d="M0 -3L1 0 0 3 -1 0Z"/>;
    })}</g>}
    <path className="achievement-flare" d="M32 90H208M120 15V165" fill="none" stroke={light} strokeWidth=".7"/>
  </svg>;
});

export function RunAchievement({ kind, language, effects = true, intensity = 'normal' }: { kind: AchievementKind; language: AppLanguage; effects?: boolean; intensity?: VisualFxIntensity }) {
  const [replay, setReplay] = useState(0);
  const motion = effects ? intensity : 'off';
  return <div className="run-achievement" data-kind={kind} data-motion={motion === 'off' ? 'off' : 'on'}>
    <div className="run-achievement-stage" key={`${kind}-${replay}`}>
      <AchievementSeal kind={kind} intensity={motion}/>
      <strong>{labels[kind][language === 'ru' ? 0 : 1]}</strong>
    </div>
    <button type="button" className="button-secondary" disabled={motion === 'off'} onClick={() => setReplay(value => value + 1)}>{language === 'ru' ? 'Повторить эффект' : 'Replay effect'}</button>
  </div>;
}
