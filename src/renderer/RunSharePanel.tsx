import { useEffect, useRef, useState } from 'react';
import type { RunShareData } from '../shared/run-share';
import type { AppLanguage } from '../shared/types';
import { drawRunShareCard, SHARE_FIELDS, sharePresetFields, type ShareField, type SharePreset, type ShareCardTheme } from './run-share-art';

type ShareAction = 'copy' | 'save' | 'discord' | 'telegram' | 'reddit';

export function RunShareCard({ data, language }: { data: RunShareData; language: AppLanguage }) {
  const ru = language === 'ru';
  const canvas = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState<ShareCardTheme>('gold');
  const [preset, setPreset] = useState<SharePreset | null>('minimal');
  const [fields, setFields] = useState(() => sharePresetFields('minimal'));
  const [league, setLeague] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const labels: Record<ShareField, string> = {
    time: ru ? 'Время забега' : 'Run time', acts: ru ? 'Прогресс актов' : 'Act progress',
    bonuses: ru ? 'Постоянные бонусы' : 'Permanent bonuses', level: ru ? 'Уровень персонажа' : 'Character level',
    pauses: ru ? 'Количество пауз' : 'Pause count', record: ru ? 'Личный рекорд' : 'Personal best',
    comparison: ru ? 'Разница с предыдущим рекордом' : 'Delta vs previous best', version: ru ? 'Версия кампании' : 'Campaign version',
    date: ru ? 'Дата результата' : 'Result date', splits: ru ? 'Время каждого акта' : 'Individual act times', league: ru ? 'Название лиги' : 'League name'
  };
  const presets: Record<SharePreset, string> = { minimal: ru ? 'Минимализм' : 'Minimal', detailed: ru ? 'Подробная статистика' : 'Detailed stats', speedrunner: 'Speedrunner', diamond: 'Diamond Edition' };
  const themes: Record<ShareCardTheme, string> = { gold: ru ? 'Золото' : 'Gold', violet: ru ? 'Аметист' : 'Amethyst', diamond: 'Diamond' };
  const available = (field: ShareField): boolean => {
    switch (field) {
      case 'acts': return data.completedActs !== null;
      case 'bonuses': return data.bonuses !== null;
      case 'level': return data.level !== null;
      case 'record': return data.personalBest;
      case 'comparison': return data.previousBestDeltaMs !== null;
      case 'date': return Boolean(data.recordedAt);
      case 'splits': return Boolean(data.actTimes?.length);
      default: return true;
    }
  };
  useEffect(() => {
    if (canvas.current) drawRunShareCard(canvas.current, data, language, theme, fields, league);
  }, [data, language, theme, fields, league]);
  function choosePreset(value: SharePreset) {
    setPreset(value); setFields(sharePresetFields(value)); setMessage('');
    if (value === 'diamond') setTheme('diamond');
  }
  async function exportCard(action: ShareAction) {
    if (!canvas.current || busy) return;
    setBusy(true); setMessage('');
    try {
      // Render synchronously with exactly the current selections before encoding.
      drawRunShareCard(canvas.current, data, language, theme, fields, league);
      const save = action === 'save' || action === 'reddit';
      const ok = await window.poe2Overlay.exportRunShareCard(canvas.current.toDataURL('image/png'), save ? 'save' : 'copy');
      if (!ok) { setMessage(ru ? 'Отменено или недоступно' : 'Cancelled or unavailable'); return; }
      const messages: Record<ShareAction, string> = {
        copy: ru ? 'PNG в буфере обмена' : 'PNG copied', save: ru ? 'PNG сохранён' : 'PNG saved',
        discord: ru ? 'PNG скопирован. Открой Discord, выбери чат и нажми Ctrl+V.' : 'PNG copied. Open Discord, choose a chat and press Ctrl+V.',
        telegram: ru ? 'PNG скопирован. Открой Telegram, выбери чат и нажми Ctrl+V.' : 'PNG copied. Open Telegram, choose a chat and press Ctrl+V.',
        reddit: ru ? 'PNG сохранён. Прикрепи файл к публикации на Reddit.' : 'PNG saved. Attach the file to your Reddit post.'
      };
      setMessage(messages[action]);
    } catch { setMessage(ru ? 'Не удалось экспортировать PNG' : 'PNG export failed'); }
    finally { setBusy(false); }
  }
  return <div className="run-share-card">
    <fieldset className="run-share-options" disabled={busy}>
      <legend>{ru ? 'Что показать на карточке' : 'What to include'}</legend>
      <div className="run-share-actions button-row">{(Object.keys(presets) as SharePreset[]).map(value => <button key={value} type="button" className="button-secondary" aria-pressed={preset === value} onClick={() => choosePreset(value)}>{presets[value]}</button>)}</div>
      <div className="run-share-fields">{SHARE_FIELDS.map(field => <label key={field} className="run-share-field"><input type="checkbox" checked={fields[field] && available(field)} disabled={!available(field)} onChange={event => { setFields(old => ({...old, [field]: event.target.checked})); setPreset(null); setMessage(''); }}/><span>{labels[field]}{!available(field) && <small>{ru ? 'Нет данных' : 'Unavailable'}</small>}</span></label>)}</div>
      {fields.league && <label className="run-share-league"><span>{ru ? 'Лига (вручную, только для этой карточки)' : 'League (manual, this card only)'}</span><input type="text" value={league} maxLength={60} placeholder={ru ? 'Название лиги' : 'League name'} onChange={event => { setLeague(event.target.value); setMessage(''); }}/></label>}
      <p className="helper-text">{ru ? 'Статус забега и название приложения остаются на карточке. Неизвестные данные не подставляются.' : 'Run status and app branding remain on the card. Unknown values are not invented.'}</p>
    </fieldset>
    <div className="run-share-actions button-row">{(Object.keys(themes) as ShareCardTheme[]).map(value => <button key={value} type="button" className="button-secondary" aria-pressed={theme === value} disabled={busy} onClick={() => { setTheme(value); setMessage(''); }}>{themes[value]}</button>)}</div>
    <canvas ref={canvas} aria-label={ru ? 'Предпросмотр PNG результата' : 'Run result PNG preview'} role="img" />
    <div className="run-share-destinations">
      <strong>{ru ? 'Куда поделиться' : 'Share to'}</strong>
      <div className="run-share-actions button-row">{(['discord', 'telegram', 'reddit'] as const).map(action => <button key={action} type="button" className="button-secondary run-share-destination" disabled={busy} onClick={() => void exportCard(action)}><span>{{discord:'Discord',telegram:'Telegram',reddit:'Reddit'}[action]}</span><small>{action === 'reddit' ? (ru ? 'Сохранить PNG' : 'Save PNG') : (ru ? 'Копировать PNG' : 'Copy PNG')}</small></button>)}</div>
      <p className="helper-text">{ru ? 'Публикация выполняется вручную. Приложение не отправляет данные в соцсети.' : 'Posting is manual. The app does not send data to social networks.'}</p>
    </div>
    <div className="run-share-actions button-row">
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
