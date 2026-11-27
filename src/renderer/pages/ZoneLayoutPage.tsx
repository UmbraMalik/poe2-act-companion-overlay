import { useEffect, useState } from 'react';
import { findZoneLayout, ZONE_LAYOUTS, type ZoneLayout, type LayoutVariant } from '../zone-layout-data';
import type { ZoneLayoutSnapshot } from '../../shared/zone-layout';
import './zone-layout.css';

function Diagram({ variant, lang }: { variant: LayoutVariant; lang: 0 | 1 }) {
  return <svg className="zl-diagram" viewBox="0 0 320 250" role="img" aria-label={variant.name[lang]}>
    <rect className="zl-map-area" x="5" y="5" width="310" height="240" rx="10" />
    {variant.edges.map(([a,b]) => <line key={`${a}-${b}`} className="zl-path" x1={variant.nodes[a].x} y1={variant.nodes[a].y} x2={variant.nodes[b].x} y2={variant.nodes[b].y} />)}
    {variant.nodes.map((node,i) => <g key={i} className={`zl-node zl-${node.kind}`}>
      <circle cx={node.x} cy={node.y} r="10" />
      <text x={node.x} y={node.y+4} className="zl-symbol">{node.kind === 'start' ? '•' : node.kind === 'exit' ? '›' : node.kind === 'boss' ? '!' : '◆'}</text>
      <text x={node.x} y={node.y+25} className="zl-label">{node.label[lang]}</text>
    </g>)}
  </svg>;
}
function LayoutContent({ layout, lang, verifiedProfile }: { layout: ZoneLayout; lang: 0 | 1; verifiedProfile: boolean }) {
  const [variantId,setVariantId] = useState('');
  const variant = layout.variants.find(v => v.id === variantId);
  return <>
    <div className="zl-warning">{verifiedProfile ? (lang ? '0.5.5 research · in-game validation pending' : 'Исследование 0.5.5 · игровая проверка не выполнена') : (lang ? '0.5.5 research · not verified for 1.0' : 'Исследование 0.5.5 · для 1.0 не проверено')}</div>
    {layout.variants.length > 0 && <label className="zl-field">{lang ? 'Observed layout' : 'Наблюдаемая форма'}<select value={variantId} onChange={e => setVariantId(e.target.value)}>
      <option value="">{lang ? 'Unknown — use landmarks' : 'Не знаю — по ориентирам'}</option>
      {layout.variants.map(v => <option key={v.id} value={v.id}>{v.name[lang]}</option>)}
    </select></label>}
    {variant && <><Diagram variant={variant} lang={lang}/><p className="zl-hint">{variant.hint[lang]}</p><p className="zl-note">{lang ? 'Schematic search hypothesis, not live minimap or exact geometry.' : 'Условная схема поиска, не мини-карта и не точная геометрия.'}</p></>}
    {variant && <div className="zl-legend"><span className="zl-legend-entry">{lang ? 'Green — entrance/exit' : 'Зелёный — вход/выход'}</span><span className="zl-legend-boss">{lang ? 'Red — boss' : 'Красный — босс'}</span><span>{lang ? 'Gold — landmark' : 'Золотой — ориентир'}</span></div>}
    <h2>{lang ? 'Navigation clues' : 'Ориентиры'}</h2>
    <ol className="zl-clues">{layout.hints.map((hint,i) => <li key={i}>{hint[lang]}</li>)}</ol>
    <p className="zl-note">{lang ? 'If the layout differs, explore other branches. No player position is tracked.' : 'Если форма не совпадает, проверь другие ветки. Позиция персонажа не отслеживается.'}</p>
    <details className="zl-sources"><summary>{lang ? 'Research sources' : 'Источники исследования'}</summary>{layout.sources.map(url => <p key={url}>{url}</p>)}</details>
  </>;
}
export function ZoneLayoutPage() {
  const [snapshot,setSnapshot] = useState<ZoneLayoutSnapshot | null>(null);
  const [failed,setFailed] = useState(false);
  const [preview,setPreview] = useState('');
  const [opacity,setOpacity] = useState(1);
  useEffect(() => {
    let active = true; let received = false;
    const api = window.poe2Overlay;
    if (!api) { setFailed(true); return; }
    const apply = (s: ZoneLayoutSnapshot) => { if (active) { setSnapshot(s); setOpacity(s.opacity); setFailed(false); } };
    const unsubscribe = api.onZoneLayoutChanged(s => { received = true; apply(s); });
    void api.getZoneLayout().then(s => { if (!received) apply(s); }).catch(() => { if (active && !received) setFailed(true); });
    return () => { active = false; unsubscribe(); };
  }, []);
  const lang = snapshot?.language === 'en' ? 1 : 0;
  const layout = findZoneLayout(preview || snapshot?.zoneId || null);
  return <main className={`zl-page ${snapshot?.theme === 'dark_fantasy' ? 'zl-fantasy' : ''}`}>
    <header className="zl-header"><div><div className="zl-eyebrow">{lang ? 'ZONE LAYOUT · PREVIEW' : 'СХЕМА ЛОКАЦИИ · ПРОТОТИП'}</div><h1>{layout?.title[lang] ?? snapshot?.zoneName ?? (lang ? 'Zone Layout' : 'Схема локации')}</h1></div><button onClick={() => window.close()} aria-label={lang ? 'Close' : 'Закрыть'}>×</button></header>
    <div className="zl-controls"><label className="zl-field">{lang ? 'Mode' : 'Режим'}<select value={preview} onChange={e => setPreview(e.target.value)}><option value="">{lang ? 'Current zone (auto)' : 'Текущая зона (авто)'}</option>{ZONE_LAYOUTS.map(z => <option key={z.id} value={z.id}>{lang ? 'Preview: ' : 'Просмотр: '}{z.title[lang]}</option>)}</select></label>
    <label className="zl-field">{lang ? 'Opacity' : 'Непрозрачность'} · {Math.round(opacity*100)}%<input type="range" min="45" max="100" value={Math.round(opacity*100)} disabled={!snapshot} onChange={e => setOpacity(Number(e.target.value)/100)} onPointerUp={e => { void window.poe2Overlay.setZoneLayoutOpacity(Number(e.currentTarget.value)/100).catch(() => setFailed(true)); }} onKeyUp={e => { void window.poe2Overlay.setZoneLayoutOpacity(Number(e.currentTarget.value)/100).catch(() => setFailed(true)); }} onBlur={e => { void window.poe2Overlay.setZoneLayoutOpacity(Number(e.currentTarget.value)/100).catch(() => setFailed(true)); }}/></label></div>
    {preview && <div className="zl-warning">{lang ? 'Manual preview — not your current zone' : 'Ручной просмотр — не текущая зона'}</div>}
    {failed && <p role="alert">{lang ? 'Could not connect to the app.' : 'Не удалось связаться с приложением.'}</p>}
    {layout ? <LayoutContent key={`${preview ? 'preview' : 'live'}:${layout.id}:${snapshot?.profile}`} layout={layout} lang={lang} verifiedProfile={snapshot?.profile === 'legacy-0.5'}/>
      : <p className="zl-empty">{!snapshot && !failed ? '…' : lang ? (snapshot?.zoneId ? 'No layout research for this zone yet.' : 'Waiting for a recognised gameplay zone.') : (snapshot?.zoneId ? 'Для этой зоны пока нет схемы.' : 'Ожидание распознанной игровой зоны.')}</p>}
  </main>;
}
