import { useEffect, useState } from 'react';
import { findZoneLayout, AVAILABLE_ZONE_LAYOUTS, type ZoneLayout } from '../zone-layout-data';
import { resolveLayoutView } from '../zone-layout-engine';
import { ZoneLayoutDiagram, ZoneLandmarks } from './ZoneLayoutDiagram';
import type { ZoneLayoutSnapshot } from '../../shared/zone-layout';
import './zone-layout.css';

function LayoutContent({ layout, lang, legacyProfile }: { layout: ZoneLayout; lang: 0 | 1; legacyProfile: boolean }) {
  const [variantId,setVariantId] = useState('');
  const [pageId,setPageId] = useState('');
  const { page, variants, variant, hints } = resolveLayoutView(layout,pageId,variantId);
  const verified = (variant?.verification ?? layout.verification) === 'game-verified';
  return <>
    <div className="zl-warning">{legacyProfile
      ? `${layout.gameVersion} · ${verified ? (lang ? 'Verified for research version' : 'Проверено для версии исследования') : (lang ? 'Research · in-game validation pending' : 'Исследование · игровая проверка не выполнена')}`
      : `${layout.gameVersion} · ${lang ? 'Not verified for 1.0' : 'Для 1.0 не проверено'}`}</div>
    {layout.pages?.length ? <label className="zl-field">{lang ? 'Floor / section (manual)' : 'Этаж / участок (вручную)'}<select value={pageId} onChange={e => {setPageId(e.target.value);setVariantId('');}}>
      <option value="">{lang ? 'Unknown — use landmarks' : 'Не знаю — по ориентирам'}</option>
      {layout.pages.map(p => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}
    </select></label> : null}
    {variants.length > 0 && <label className="zl-field">{lang ? 'Observed layout' : 'Наблюдаемая форма'}<select value={variantId} onChange={e => setVariantId(e.target.value)}>
      <option value="">{lang ? 'Unknown — use landmarks' : 'Не знаю — по ориентирам'}</option>
      {variants.map(v => <option key={v.id} value={v.id}>{v.name[lang]}</option>)}
    </select></label>}
    {variant && <><ZoneLayoutDiagram variant={variant} lang={lang}/><p className="zl-hint">{variant.verification === 'hypothesis' && !/^(Гипотеза|Зеркальная гипотеза|Hypothesis|Mirrored hypothesis):/i.test(variant.hint[lang]) && <strong>{lang ? 'Hypothesis: ' : 'Гипотеза: '}</strong>}{variant.hint[lang]}</p><p className="zl-note">{lang ? 'Schematic search, not live minimap or exact geometry.' : 'Условная схема поиска, не мини-карта и не точная геометрия.'}</p><button type="button" className="zl-fallback" onClick={() => setVariantId('')}>{lang ? 'Layout differs — return to landmarks' : 'Не совпадает — вернуться к ориентирам'}</button></>}
    {layout.steps?.length ? <><h2>{lang ? 'Action sequence (not geometry)' : 'Порядок действий (не геометрия)'}</h2><ol className="zl-clues">{layout.steps.map((step,i) => <li key={i}>{step[lang]}</li>)}</ol></> : null}
    <h2>{lang ? 'Navigation clues' : 'Ориентиры'}</h2>
    {layout.landmarks?.length ? <><p className="zl-note">{lang ? 'Clue → target, not spatial positions.' : 'Ориентир → цель, без привязки к координатам.'}</p><ZoneLandmarks landmarks={layout.landmarks} lang={lang}/></> : null}
    {(!layout.landmarks?.length || page || layout.mode === 'pattern' || layout.steps?.length) && <ol className="zl-clues">{hints.map((hint,i) => <li key={i}>{hint[lang]}</li>)}</ol>}
    {layout.physicalExits?.length ? <><h2>{lang ? 'Known direct connections' : 'Известные прямые переходы'}</h2><ul className="zl-clues">{layout.physicalExits.map(exit => <li key={exit.zoneId}>{exit.label[lang]}</li>)}</ul><p className="zl-note">{lang ? 'Some passages require quest progress; this is not the next recommended goal.' : 'Некоторые проходы открываются по сюжету; это не список следующих целей.'}</p></> : null}
    <p className="zl-note">{layout.fallback[lang]} {lang ? 'No player position is tracked.' : 'Позиция персонажа не отслеживается.'}</p>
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
    <div className="zl-controls"><label className="zl-field">{lang ? 'Mode' : 'Режим'}<select value={preview} onChange={e => setPreview(e.target.value)}><option value="">{lang ? 'Current zone (auto)' : 'Текущая зона (авто)'}</option>{AVAILABLE_ZONE_LAYOUTS.map(z => <option key={z.id} value={z.id}>{lang ? 'Preview: ' : 'Просмотр: '}{z.title[lang]}</option>)}</select></label>
    <label className="zl-field">{lang ? 'Opacity' : 'Непрозрачность'} · {Math.round(opacity*100)}%<input type="range" min="45" max="100" value={Math.round(opacity*100)} disabled={!snapshot} onChange={e => setOpacity(Number(e.target.value)/100)} onPointerUp={e => { void window.poe2Overlay.setZoneLayoutOpacity(Number(e.currentTarget.value)/100).catch(() => setFailed(true)); }} onKeyUp={e => { void window.poe2Overlay.setZoneLayoutOpacity(Number(e.currentTarget.value)/100).catch(() => setFailed(true)); }} onBlur={e => { void window.poe2Overlay.setZoneLayoutOpacity(Number(e.currentTarget.value)/100).catch(() => setFailed(true)); }}/></label></div>
    {preview && <div className="zl-warning">{lang ? 'Manual preview — not your current zone' : 'Ручной просмотр — не текущая зона'}</div>}
    {failed && <p role="alert">{lang ? 'Could not connect to the app.' : 'Не удалось связаться с приложением.'}</p>}
    {layout ? <LayoutContent key={`${preview ? 'preview' : 'live'}:${layout.id}:${snapshot?.profile}`} layout={layout} lang={lang} legacyProfile={snapshot?.profile === 'legacy-0.5'}/>
      : <p className="zl-empty">{!snapshot && !failed ? '…' : lang ? (snapshot?.zoneId ? 'No layout research for this zone yet.' : 'Waiting for a recognised gameplay zone.') : (snapshot?.zoneId ? 'Для этой зоны пока нет схемы.' : 'Ожидание распознанной игровой зоны.')}</p>}
  </main>;
}
