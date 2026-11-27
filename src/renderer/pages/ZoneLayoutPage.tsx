import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { findZoneLayout, layoutImageUrl, ZONE_LAYOUTS, type ZoneLayout } from '../zone-layout-data';
import { resolveLayoutZoneId, type ZoneLayoutSnapshot } from '../../shared/zone-layout';
import { rotateLayoutAngle, getLayoutImageTransform, type LayoutRotation } from '../zone-layout-view';
import './zone-layout.css';

function LayoutGallery({ layout, lang }: { layout: ZoneLayout; lang: 0 | 1 }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState<LayoutRotation>(0);
  const [mirrored, setMirrored] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<'loading' | 'loaded' | 'error'>('loading');
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const zoomAnchor = useRef<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const count = layout.images.length;
  const canPan = zoom > 100 && result === 'loaded';
  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!canPan || event.button !== 0 || !event.isPrimary || drag.current) return;
    const el = event.currentTarget;
    if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return;
    event.preventDefault();
    el.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop };
    setDragging(true);
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const el = event.currentTarget;
    if ((event.buttons & 1) === 0) { finishDrag(event); return; }
    el.scrollLeft = start.left + start.x - event.clientX;
    el.scrollTop = start.top + start.y - event.clientY;
  };
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    if (drag.current) {
      const id = drag.current.id;
      drag.current = null;
      setDragging(false);
      if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    }
    const anchor = zoomAnchor.current ?? { x: .5, y: .5 };
    zoomAnchor.current = null;
    el.scrollLeft = zoom === 100 ? 0 : anchor.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = zoom === 100 ? 0 : anchor.y * el.scrollHeight - el.clientHeight / 2;
  }, [zoom, rotation, mirrored, index, result]);
  const move = (step: number) => {
    if (count < 2) return;
    zoomAnchor.current = null;
    setRotation(0);
    setMirrored(false);
    setIndex(i => (i + step + count) % count);
    setResult('loading');
  };
  const changeZoom = (next: number) => {
    const value = Math.max(100, Math.min(300, next));
    if (value === zoom) return;
    const el = viewport.current;
    if (el && result === 'loaded') {
      zoomAnchor.current = {
        x: (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth),
        y: (el.scrollTop + el.clientHeight / 2) / Math.max(1, el.scrollHeight)
      };
    }
    setZoom(value);
  };
  const rotate = (step: -90 | 90) => {
    zoomAnchor.current = null;
    setRotation(angle => rotateLayoutAngle(angle, step));
  };
  const flip = () => {
    const el = viewport.current;
    if (el && result === 'loaded') {
      // Keep the same part of the image in view after reflecting it.
      zoomAnchor.current = {
        x: 1 - (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth),
        y: (el.scrollTop + el.clientHeight / 2) / Math.max(1, el.scrollHeight)
      };
    }
    setMirrored(value => !value);
  };
  const resetView = () => {
    zoomAnchor.current = null;
    setRotation(0);
    setMirrored(false);
    setZoom(100);
    if (viewport.current) {
      viewport.current.scrollLeft = 0;
      viewport.current.scrollTop = 0;
    }
  };
  const rotateLeftLabel = lang ? 'Rotate left 90°' : 'Повернуть влево на 90°';
  const rotateRightLabel = lang ? 'Rotate right 90°' : 'Повернуть вправо на 90°';
  const resetLabel = lang ? 'Reset view' : 'Сбросить вид';
  const mirrorLabel = lang ? 'Mirror horizontally' : 'Отразить по горизонтали';
  const filename = layout.images[index];
  return <>
    <div className="zl-toolbar">
      <div className="zl-toolbar-group">
        <button disabled={count < 2} onClick={() => move(-1)} aria-label={lang ? 'Previous image' : 'Предыдущая карта'}>‹</button>
        <span>{index + 1} / {count}</span>
        <button disabled={count < 2} onClick={() => move(1)} aria-label={lang ? 'Next image' : 'Следующая карта'}>›</button>
      </div>
      <span className="zl-spacer" />
      <div className="zl-toolbar-group">
        <button className="zl-icon-button" disabled={result !== 'loaded'} onClick={() => rotate(-90)} title={rotateLeftLabel} aria-label={rotateLeftLabel}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/></svg>
        </button>
        <button className="zl-icon-button" disabled={result !== 'loaded'} onClick={() => rotate(90)} title={rotateRightLabel} aria-label={rotateRightLabel}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11a9 9 0 1 0-3 8M21 4v7h-7"/></svg>
        </button>
        <button className="zl-icon-button" disabled={result !== 'loaded'} onClick={flip} aria-pressed={mirrored} title={mirrorLabel} aria-label={mirrorLabel}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 6l6 6-6 6zM21 6l-6 6 6 6z"/></svg>
        </button>
        <button className="zl-icon-button" onClick={resetView} title={resetLabel} aria-label={resetLabel}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><circle cx="12" cy="12" r="2"/></svg>
        </button>
      </div>
      <div className="zl-toolbar-group">
        <button disabled={zoom === 100} onClick={() => changeZoom(zoom - 25)} aria-label={lang ? 'Zoom out' : 'Уменьшить'}>−</button>
        <button onClick={() => changeZoom(100)} title={lang ? 'Fit image' : 'Вместить карту'}>{zoom}%</button>
        <button disabled={zoom === 300} onClick={() => changeZoom(zoom + 25)} aria-label={lang ? 'Zoom in' : 'Увеличить'}>+</button>
      </div>
    </div>
    <div ref={viewport} className={`zl-viewport${canPan ? ' zl-pannable' : ''}${dragging ? ' zl-panning' : ''}`}
      aria-busy={result === 'loading'} onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>
      {result === 'error' ? <div className="zl-empty" role="alert">
        <span>{lang ? 'Could not load image' : 'Не удалось загрузить карту'}</span>
        <button onClick={() => { setResult('loading'); setRetry(r => r + 1); }}>{lang ? 'Retry' : 'Повторить'}</button>
      </div> : <div className="zl-image-frame" style={{ width: `${zoom}%`, height: `${zoom}%` }}>
        {result === 'loading' && <div className="zl-loading" role="status">{lang ? 'Loading…' : 'Загрузка…'}</div>}
        <img key={`${filename}:${retry}`} src={layoutImageUrl(filename)} alt={layout.title[lang]} draggable={false} referrerPolicy="no-referrer"
          style={getLayoutImageTransform(rotation, mirrored)}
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
  const [lockPending, setLockPending] = useState(false);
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
  const locked = snapshot?.locked === true;
  const lockLabel = locked ? (lang ? 'Unlock window' : 'Открепить окно') : (lang ? 'Lock window' : 'Закрепить окно');
  const toggleLock = async () => {
    if (!snapshot || lockPending) return;
    setLockPending(true);
    try {
      if (!await window.poe2Overlay.setZoneLayoutLocked(!locked)) setFailed(true);
    } catch { setFailed(true); } finally { setLockPending(false); }
  };
  return <main className={`zl-page ${snapshot?.theme === 'dark_fantasy' ? 'zl-fantasy' : ''}`}>
    <header className={`zl-header${locked ? ' zl-locked' : ''}`}>
      <h1 title={title}>{title}</h1>
      {manualPreview && <span className="zl-preview-mark" title={lang ? 'Manual preview' : 'Ручной просмотр'}>DEV</span>}
      <button className="zl-icon-button" disabled={!snapshot || lockPending} onClick={() => void toggleLock()} aria-pressed={locked} title={lockLabel} aria-label={lockLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 9V4h-8v5l-3 5v2h14v-2zM12 16v5"/></svg>
      </button>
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
