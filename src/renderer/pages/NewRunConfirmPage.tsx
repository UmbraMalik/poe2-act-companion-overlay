import { useEffect, useRef, useState } from 'react';
import type { NewRunConfirmationDetails } from '../../shared/types';
import { formatDuration } from '../../shared/timers';
import { UiIcon } from '../UiIcon';
import { getAppThemeClassName } from '../theme';

export function NewRunConfirmPage() {
  const [details, setDetails] = useState<NewRunConfirmationDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  const stay = useRef<HTMLButtonElement>(null);
  const ru = details?.language !== 'en';
  const text = (r: string, e: string) => ru ? r : e;
  const answer = (accept: boolean) => {
    if (submitted.current || (accept && !details)) return;
    submitted.current = true;
    setBusy(true);
    void window.poe2Overlay.resolveNewRunConfirmation(accept).catch(() => {
      submitted.current = false;
      setBusy(false);
    });
  };
  useEffect(() => {
    let alive = true;
    void window.poe2Overlay.getNewRunConfirmation().then(value => {
      if (alive && value) setDetails(value);
    }).catch(() => { /* No details means the destructive action stays disabled. */ });
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void window.poe2Overlay.resolveNewRunConfirmation(false).catch(() => {});
      }
    };
    window.addEventListener('keydown', escape);
    return () => { alive = false; window.removeEventListener('keydown', escape); };
  }, []);
  useEffect(() => {
    document.documentElement.lang = details?.language ?? 'ru';
    document.title = ru ? 'Новый забег' : 'New run';
    stay.current?.focus();
  }, [details, ru]);

  return <main className={`close-confirm-page new-run-confirm-page ${getAppThemeClassName(details?.theme)}`}>
    <section className="close-confirm-shell new-run-confirm-shell" role="dialog" aria-labelledby="new-run-title" aria-describedby="new-run-note">
      <header className="close-confirm-header">
        <div className="new-run-confirm-mark"><UiIcon name="flag" size={25}/></div>
        <div className="close-confirm-header-copy">
          <p className="eyebrow">POE2 ACT COMPANION OVERLAY</p>
          <h1 id="new-run-title">{text('Начать новый забег?', 'Start a new run?')}</h1>
        </div>
        <button type="button" className="button-secondary close-confirm-close no-drag" aria-label={text('Продолжить текущий', 'Keep current run')} disabled={busy} onClick={() => answer(false)}><UiIcon name="close"/></button>
      </header>
      <div className="close-confirm-content">
        <p className="close-confirm-message">{text('Обнаружен вход на Берег реки после подключения к игре.', 'Riverbank entry detected after logging in.')}</p>
        <div className="new-run-confirm-time">
          <div><UiIcon name="timer"/><span>{text('Текущий забег', 'Current run')}</span></div>
          <strong>{details ? formatDuration(details.elapsedMs) : '—'}</strong>
        </div>
        <div className="new-run-confirm-safe"><UiIcon name="shield"/><span>{text('Старый забег и его прогресс сохранятся в истории. Новый забег начнётся с чистого листа.', 'Your previous run and progress will be saved to history. The new run starts fresh.')}</span></div>
        <p className="close-confirm-note" id="new-run-note">{text('Если ты вернулся на прежнем персонаже, продолжи текущий забег. Без подтверждения сброса не будет.', 'If you returned on the same character, keep the current run. Nothing is reset without confirmation.')}</p>
      </div>
      <div className="button-row close-confirm-actions no-drag">
        <button ref={stay} className="button-secondary" type="button" disabled={busy} onClick={() => answer(false)}>{text('Продолжить текущий', 'Keep current run')}</button>
        <button className="button-primary" type="button" disabled={busy || !details} onClick={() => answer(true)}><UiIcon name="play"/>{text('Сохранить и начать новый', 'Save and start new')}</button>
      </div>
    </section>
  </main>;
}
