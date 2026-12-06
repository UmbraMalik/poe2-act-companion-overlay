import { useEffect, useRef, useState } from 'react';
import type { RunShareData } from '../shared/run-share';
import type { AppLanguage } from '../shared/types';
import { drawRunShareCard, type ShareCardTheme } from './run-share-art';

export function RunShareCard({ data, language }: { data: RunShareData; language: AppLanguage }) {
  const ru = language === 'ru';
  const canvas = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState<ShareCardTheme>('gold');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (canvas.current) drawRunShareCard(canvas.current, data, language, theme);
  }, [data, language, theme]);
  async function exportCard(action: 'copy' | 'save') {
    if (!canvas.current || busy) return;
    setBusy(true); setMessage('');
    try {
      const ok = await window.poe2Overlay.exportRunShareCard(canvas.current.toDataURL('image/png'), action);
      setMessage(ok ? (action === 'copy' ? (ru ? 'PNG в буфере обмена' : 'PNG copied') : (ru ? 'PNG сохранён' : 'PNG saved')) : (ru ? 'Отменено или недоступно' : 'Cancelled or unavailable'));
    } catch { setMessage(ru ? 'Не удалось экспортировать PNG' : 'PNG export failed'); }
    finally { setBusy(false); }
  }
  return <div className="run-share-card">
    <canvas ref={canvas} aria-label={ru ? 'Предпросмотр PNG результата' : 'Run result PNG preview'} role="img" />
    <div className="run-share-actions button-row">
      <button type="button" className="button-secondary" aria-pressed={theme === 'gold'} onClick={() => setTheme('gold')}>{ru ? 'Золото' : 'Gold'}</button>
      <button type="button" className="button-secondary" aria-pressed={theme === 'violet'} onClick={() => setTheme('violet')}>{ru ? 'Аметист' : 'Amethyst'}</button>
      <button type="button" className="button-secondary" disabled={busy} onClick={() => void exportCard('copy')}>{ru ? 'Копировать PNG' : 'Copy PNG'}</button>
      <button type="button" className="button-secondary" disabled={busy} onClick={() => void exportCard('save')}>{ru ? 'Сохранить PNG' : 'Save PNG'}</button>
    </div>
    <p className="helper-text" role="status">{message}</p>
  </div>;
}

export function RunSharePanel({ runId, language }: { runId: string | null; language: AppLanguage }) {
  const ru = language === 'ru';
  const [data, setData] = useState<RunShareData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);
  async function open() {
    const request = ++generation.current;
    setBusy(true); setError(false);
    try {
      const result = await window.poe2Overlay.getRunShareData(runId);
      if (request === generation.current) { setData(result); setError(!result); }
    } catch { if (request === generation.current) setError(true); }
    finally { if (request === generation.current) setBusy(false); }
  }
  return <div className="run-share-panel">
    <button type="button" className="button-secondary" disabled={busy} aria-expanded={data !== null} onClick={() => data ? setData(null) : void open()}>{data ? (ru ? 'Закрыть карточку' : 'Close card') : (ru ? 'Поделиться результатом' : 'Share your run')}</button>
    {error && <p className="helper-text" role="status">{ru ? 'Нет доступных данных для карточки' : 'No shareable run data'}</p>}
    {data && <><p className="helper-text">{ru ? 'Проверь данные перед отправкой. Для текущего забега уровень и бонусы берутся на момент создания карточки.' : 'Review before sharing. For the current run, level and bonuses reflect the state at card creation.'}</p><RunShareCard data={data} language={language} /></>}
  </div>;
}
