import { useEffect, useState } from 'react';
import { findZoneLayout, layoutImageUrl, ZONE_LAYOUTS, type ZoneLayout } from '../zone-layout-data';
import { resolveLayoutZoneId, type ZoneLayoutSnapshot } from '../../shared/zone-layout';
import './zone-layout.css';

function LayoutGallery({ layout, lang }: { layout: ZoneLayout; lang: 0 | 1 }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<'loading' | 'loaded' | 'error'>('loading');
  const count = layout.images.length;
  const move = (step: number) => {
    if (count < 2) return;
    setIndex(i => (i + step + count) % count);
    setResult('loading');
  };
  const changeZoom = (step: number) => setZoom(z => Math.max(100, Math.min(300, z + step)));
  const filename = layout.images[index];
  return <>
    <div className="zl-toolbar">
      <button disabled={count < 2} onClick={() => move(-1)} aria-label={lang ? 'Previous image' : 'Предыдущая карта'}>‹</button>
      <span>{index + 1} / {count}</span>
      <button disabled={count < 2} onClick={() => move(1)} aria-label={lang ? 'Next image' : 'Следующая карта'}>›</button>
      <span className="zl-spacer" />
      <button disabled={zoom === 100} onClick={() => changeZoom(-25)} aria-label={lang ? 'Zoom out' : 'Уменьшить'}>−</button>
      <button onClick={() => setZoom(100)} title={lang ? 'Fit image' : 'Вместить карту'}>{zoom}%</button>
      <button disabled={zoom === 300} onClick={() => changeZoom(25)} aria-label={lang ? 'Zoom in' : 'Увеличить'}>+</button>
    </div>
    <div className="zl-viewport" aria-busy={result === 'loading'}>
      {result === 'error' ? <div className="zl-empty" role="alert">
        <span>{lang ? 'Could not load image' : 'Не удалось загрузить карту'}</span>
        <button onClick={() => { setResult('loading'); setRetry(r => r + 1); }}>{lang ? 'Retry' : 'Повторить'}</button>
      </div> : <div className="zl-image-frame" style={{ width: `${zoom}%`, height: `${zoom}%` }}>
        {result === 'loading' && <div className="zl-loading" role="status">{lang ? 'Loading…' : 'Загрузка…'}</div>}
        <img key={`${filename}:${retry}`} src={layoutImageUrl(filename)} alt={layout.title[lang]} draggable={false} referrerPolicy="no-referrer"
          onLoad={() => setResult('loaded')} onError={() => setResult('error')} />
      </div>}
    </div>
  </>;
}

export function ZoneLayoutPage() {
  const [snapshot,setSnapshot] = useState<ZoneLayoutSnapshot | null>(null);
  const [failed,setFailed] = useState(false);
  const [preview,setPreview] = useState('');
  const [opacity,setOpacity] = useState(1);
  const [settings,setSettings] = useState(false);
  useEffect(() => {
    let active = true; let received = false;
    const api = window.poe2Overlay;
    if (!api) { setFailed(true); return; }
    const apply = (s: ZoneLayoutSnapshot) => { if (active) { setSnapshot(s); setOpacity(s.opacity); setFailed(false); if (!s.debugEnabled) setPreview(''); } };
    const unsubscribe = api.onZoneLayoutChanged(s => { received = true; apply(s); });
    void api.getZoneLayout().then(s => { if (!received) apply(s); }).catch(() => { if (active && !received) setFailed(true); });
    return () => { active = false; unsubscribe(); };
  }, []);
  const lang = snapshot?.language === 'en' ? 1 : 0;
  const debugEnabled = snapshot?.debugEnabled === true;
  const manualPreview = debugEnabled && Boolean(preview);
  const layout = findZoneLayout(resolveLayoutZoneId(snapshot, preview));
  const title = layout?.title[lang] ?? snapshot?.zoneName ?? '';
  const saveOpacity = (value: number) => { void window.poe2Overlay.setZoneLayoutOpacity(value).catch(() => setFailed(true)); };
  return <main className={`zl-page ${snapshot?.theme === 'dark_fantasy' ? 'zl-fantasy' : ''}`}>
    <header className="zl-header">
      <h1 title={title}>{title}</h1>
      {manualPreview && <span className="zl-preview-mark" title={lang ? 'Manual preview' : 'Ручной просмотр'}>DEV</span>}
      <button onClick={() => setSettings(s => !s)} aria-expanded={settings} aria-label={lang ? 'Settings' : 'Настройки'}>⚙</button>
      <button onClick={() => window.close()} aria-label={lang ? 'Close' : 'Закрыть'}>×</button>
    </header>
    {settings && debugEnabled && <select className="zl-zone" aria-label={lang ? 'Zone preview' : 'Просмотр локации'} value={preview} onChange={e => setPreview(e.target.value)}>
      <option value="">{lang ? 'Current zone (auto)' : 'Текущая зона (авто)'}</option>
      {ZONE_LAYOUTS.map(z => <option key={z.id} value={z.id}>{z.title[lang]}</option>)}
    </select>}
    {settings && <label className="zl-opacity">{lang ? 'Opacity' : 'Непрозрачность'} · {Math.round(opacity*100)}%
      <input type="range" min="45" max="100" value={Math.round(opacity*100)} disabled={!snapshot} onChange={e => setOpacity(Number(e.target.value)/100)} onPointerUp={e => saveOpacity(Number(e.currentTarget.value)/100)} onKeyUp={e => saveOpacity(Number(e.currentTarget.value)/100)} onBlur={e => saveOpacity(Number(e.currentTarget.value)/100)}/></label>}
    {failed && <div role="alert" className="zl-status">{lang ? 'Connection to the app failed' : 'Нет связи с приложением'}</div>}
    {layout ? <LayoutGallery key={`${manualPreview ? 'preview' : 'live'}:${layout.id}:${snapshot?.profile}`} layout={layout} lang={lang}/>
      : <div className="zl-viewport zl-empty">{!snapshot && !failed ? '…' : lang ? 'No map available' : 'Карта пока недоступна'}</div>}
    <footer className="zl-footer"><span>{lang ? 'Example · unverified' : 'Пример · версия не проверена'}</span><span title="https://github.com/Lailloken/Exile-UI">Exile-UI · MIT</span></footer>
  </main>;
}
