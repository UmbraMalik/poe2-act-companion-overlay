import { app, dialog } from 'electron';
import type { ConfigStore } from './services/config-store';
import type { AppLanguage } from '../shared/types';
import { diagnosticWarn } from './diagnostic-logger';

/** Recovery is exceptional startup UI, before the overlay or log watcher start. */
export async function showConfigRecoveryNotice(store: ConfigStore, language: AppLanguage): Promise<void> {
  const recovery = store.getRecoveryStatus();
  if (!recovery) return;
  const ru = language === 'ru';
  await dialog.showMessageBox({
    type: 'warning', title: 'POE2 Act Companion Overlay',
    message: recovery === 'restored'
      ? (ru ? 'Конфигурация восстановлена из резервной копии.' : 'Configuration recovered from backup.')
      : (ru ? 'Не удалось восстановить конфигурацию.' : 'Configuration could not be recovered.'),
    detail: recovery === 'restored'
      ? (ru ? 'Восстановлена последняя доступная исправная запись. Самое последнее изменение могло не сохраниться.' : 'The last available valid commit was restored. The most recent change may be missing.')
      : (ru ? 'Запускается чистый профиль. Повреждённые файлы сохранены в папке данных приложения. Не удаляй их, если хочешь попробовать ручное восстановление.' : 'Starting with defaults. Damaged files were preserved in the application data folder. Keep them if you want to attempt manual recovery.'),
    buttons: ['OK']
  });
}

/** A failed constructor (including an inaccessible config or a newer schema)
 * must not start the watcher or initialize a replacement profile. */
export async function startApplicationSafely(create: () => { bootstrap(): Promise<void> }): Promise<void> {
  let instance: { bootstrap(): Promise<void> };
  try {
    instance = create();
  } catch (error) {
    diagnosticWarn('startup', 'Application initialization failed', { error: String(error) });
    dialog.showErrorBox('POE2 Act Companion Overlay', 'Не удалось запустить приложение. Проверь доступ к файлам конфигурации и версию приложения.\nCould not start the application. Check configuration file access and application version.');
    app.quit();
    return;
  }
  await instance.bootstrap();
}
