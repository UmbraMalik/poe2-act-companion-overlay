import { useState } from 'react';
import type { AppLanguage } from '../../shared/types';
import type { DiscordPresenceSettings, DiscordPresenceStatus } from '../../shared/discord-presence';

export function DiscordPresencePanel({ language, settings, status }: {
  language: AppLanguage; settings: DiscordPresenceSettings; status?: DiscordPresenceStatus;
}) {
  const ru = language === 'ru';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const labels: Record<DiscordPresenceStatus, string> = {
    disabled: ru ? 'Отключено' : 'Disabled',
    connecting: ru ? 'Подключение…' : 'Connecting…',
    waiting: ru ? 'Ожидание Discord' : 'Waiting for Discord',
    connected: ru ? 'Подключено' : 'Connected',
    error: ru ? 'Ошибка подключения; повторная попытка в Windows' : 'Connection error; retrying on Windows'
  };
  const options: [keyof DiscordPresenceSettings, string][] = [
    ['showLocation', ru ? 'Акт и локация' : 'Act and location'],
    ['showLevel', ru ? 'Уровень персонажа' : 'Character level'],
    ['showBonuses', ru ? 'Прогресс бонусов' : 'Bonus progress'],
    ['showTimer', ru ? 'Таймер прохождения' : 'Run timer'],
    ['showCompletion', ru ? 'Отметка завершения T15' : 'T15 completion status'],
    ['showDownload', ru ? 'Кнопка скачивания' : 'Download button']
  ];
  async function update(key: keyof DiscordPresenceSettings, value: boolean) {
    setBusy(true); setError(false);
    try { await window.poe2Overlay.updateSettings({ discordPresence: { [key]: value } }); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="settings-subsection">
    <p className="helper-text">{ru
      ? 'Показывает выбранные данные о прохождении в профиле Discord. Другие пользователи могут их увидеть. Требуется запущенный настольный Discord и разрешение показывать игровую активность.'
      : 'Share selected run details on your Discord profile. Other users may see them. Requires the desktop Discord client and activity sharing permission.'}</p>
    <label className="toggle-card"><input type="checkbox" checked={settings.enabled} disabled={busy} onChange={e => void update('enabled', e.target.checked)} /><span>{ru ? 'Включить Discord Rich Presence' : 'Enable Discord Rich Presence'}</span></label>
    <p className="helper-text" role="status">{ru ? 'Подключение: ' : 'Connection: '}{labels[settings.enabled ? status ?? 'connecting' : 'disabled']}</p>
    {options.map(([key, label]) => <label className="toggle-card" key={key}><input type="checkbox" checked={settings[key]} disabled={!settings.enabled || busy} onChange={e => void update(key, e.target.checked)} /><span>{label}</span></label>)}
    {error && <p className="helper-text" role="alert">{ru ? 'Не удалось сохранить настройки.' : 'Could not save settings.'}</p>}
    <p className="helper-text">{ru ? 'Не передаются имена персонажей, содержимое логов, пути к файлам и токены. При отключении приложение запрашивает очистку активности.' : 'Character names, log contents, file paths and tokens are not sent. Disabling requests that Discord clear the activity.'}</p>
  </div>;
}
