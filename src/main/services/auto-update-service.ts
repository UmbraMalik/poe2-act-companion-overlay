import { translate } from '../../i18n/translations';
import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { AutoUpdateState, AutoUpdateProgress } from '../../shared/types';
import { checkForUpdates as checkGitHubReleaseUpdates } from './update-service';


const GITHUB_UPDATE_FEED = {
  provider: 'github' as const,
  owner: 'UmbraMalik',
  repo: 'poe2-act-companion-overlay',
  // The release workflow requires bare package-version tags (e.g. 0.9.0).
  vPrefixedTagName: false
};

const GENERIC_AUTO_UPDATE_ERROR =
  translate('en', 'system.autoUpdate.generic');
const LATEST_YML_AUTO_UPDATE_ERROR =
  translate('en', 'system.autoUpdate.latestYml');
const INSTALLER_FALLBACK_ERROR =
  translate('en', 'system.autoUpdate.installerFallback');

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return '';
}

function getUserFacingUpdateError(error: unknown, fallback = GENERIC_AUTO_UPDATE_ERROR): string {
  const message = getErrorMessage(error);
  const lowerMessage = message.toLowerCase();

  if (lowerMessage.includes('latest.yml')) {
    return LATEST_YML_AUTO_UPDATE_ERROR;
  }

  if (lowerMessage.includes('404')) {
    return translate('en', 'system.autoUpdate.github404');
  }

  if (lowerMessage.includes('net::') || lowerMessage.includes('network') || lowerMessage.includes('timeout')) {
    return GENERIC_AUTO_UPDATE_ERROR;
  }

  return fallback;
}

function normalizeReleaseNotes(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (typeof entry === 'string') {
          return entry;
        }

        if (entry && typeof entry === 'object') {
          const note = entry as { note?: unknown };
          return typeof note.note === 'string' ? note.note : '';
        }

        return '';
      })
      .filter(Boolean)
      .join('\n');
  }

  return '';
}

function toProgress(progress: {
  percent?: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
}): AutoUpdateProgress {
  return {
    percent: Number.isFinite(progress.percent) ? Math.max(0, Math.min(100, progress.percent ?? 0)) : 0,
    transferred: Number.isFinite(progress.transferred) ? progress.transferred ?? 0 : 0,
    total: Number.isFinite(progress.total) ? progress.total ?? 0 : 0,
    bytesPerSecond: Number.isFinite(progress.bytesPerSecond) ? progress.bytesPerSecond ?? 0 : 0
  };
}

export class AutoUpdateService {
  private state: AutoUpdateState;
  private listeners = new Set<(state: AutoUpdateState) => void>();
  private operation: 'check' | 'download' | null = null;
  private checkPromise: Promise<AutoUpdateState> | null = null;
  private isInstalling = false;

  constructor() {
    this.state = {
      status: 'idle',
      currentVersion: app.getVersion()
    };

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;

    // Be explicit: repo must be just the repository name, without /releases.
    autoUpdater.setFeedURL(GITHUB_UPDATE_FEED as any);

    autoUpdater.on('checking-for-update', () => {
      if (this.operation !== 'check') return;
      this.setState({
        status: 'checking',
        currentVersion: app.getVersion(),
        errorMessage: undefined,
        downloadProgress: undefined
      });
    });

    autoUpdater.on('update-available', (info) => {
      if (this.operation !== 'check') return;
      this.setState({
        status: 'available',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        releaseName: info.releaseName || `POE2 Act Companion Overlay ${info.version}`,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes),
        releaseDate: info.releaseDate,
        errorMessage: undefined,
        downloadProgress: undefined
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      if (this.operation !== 'check') return;
      this.setState({
        status: 'not_available',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        releaseName: info.releaseName || undefined,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes),
        releaseDate: info.releaseDate,
        errorMessage: undefined,
        downloadProgress: undefined
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      if (this.operation !== 'download' || this.state.status !== 'downloading') return;
      this.setState({
        ...this.state,
        status: 'downloading',
        currentVersion: app.getVersion(),
        downloadProgress: toProgress(progress),
        errorMessage: undefined
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      if (this.operation !== 'download') return;
      this.setState({
        status: 'downloaded',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        releaseName: info.releaseName || this.state.releaseName,
        releaseNotes: normalizeReleaseNotes(info.releaseNotes) || this.state.releaseNotes,
        releaseDate: info.releaseDate || this.state.releaseDate,
        downloadProgress: {
          percent: 100,
          transferred: this.state.downloadProgress?.total ?? 0,
          total: this.state.downloadProgress?.total ?? 0,
          bytesPerSecond: 0
        },
        errorMessage: undefined
      });
    });

    autoUpdater.on('error', (error) => {
      console.error('[AutoUpdate] electron-updater error.', error);
      // Check failures are resolved by the check/fallback promise, not by
      // an intermediate error event that could expose a stale download action.
      if (this.operation === 'check') return;
      if (this.operation !== 'download' && !this.isInstalling) return;
      this.isInstalling = false;
      this.setState({
        ...this.state,
        status: 'error',
        currentVersion: app.getVersion(),
        errorMessage: getUserFacingUpdateError(
          error,
          translate('en', 'system.autoUpdate.checkOrDownload')
        )
      });
    });
  }

  getState(): AutoUpdateState {
    return {
      ...this.state,
      downloadProgress: this.state.downloadProgress ? { ...this.state.downloadProgress } : undefined,
      manualUpdateInfo: this.state.manualUpdateInfo ? { ...this.state.manualUpdateInfo } : undefined
    };
  }

  onStateChanged(callback: (state: AutoUpdateState) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  checkForUpdates(): Promise<AutoUpdateState> {
    if (this.checkPromise) return this.checkPromise;
    // A manual check from Settings must not interrupt a download or discard
    // an already downloaded installer. Keep a single flight across windows.
    if (this.operation !== null || this.state.status === 'downloaded' || this.isInstalling) {
      return Promise.resolve(this.getState());
    }
    this.operation = 'check';
    this.checkPromise = Promise.resolve().then(() => this.performCheck()).finally(() => {
      this.operation = null;
      this.checkPromise = null;
    });
    return this.checkPromise;
  }

  private async performCheck(): Promise<AutoUpdateState> {
    this.setState({
      status: 'checking',
      currentVersion: app.getVersion(),
      errorMessage: undefined,
      downloadProgress: undefined
    });

    try {
      const result = await autoUpdater.checkForUpdates();
      // Unpackaged runs can resolve without emitting a terminal updater event.
      if (result == null || this.getState().status === 'checking') {
        await this.applyGitHubReleaseFallback(new Error('Auto-update check returned no result.'));
      }
    } catch (error) {
      console.error('[AutoUpdate] Failed to check auto updates.', error);
      await this.applyGitHubReleaseFallback(error);
    }

    return this.getState();
  }

  async downloadUpdate(): Promise<AutoUpdateState> {
    if (this.operation !== null || this.isInstalling || this.state.status !== 'available') {
      return this.getState();
    }

    this.operation = 'download';
    this.setState({
      ...this.state,
      status: 'downloading',
      currentVersion: app.getVersion(),
      downloadProgress: {
        percent: 0,
        transferred: 0,
        total: 0,
        bytesPerSecond: 0
      },
      errorMessage: undefined
    });

    try {
      await autoUpdater.downloadUpdate();
      if (this.getState().status === 'downloading') {
        throw new Error('Auto-update download completed without a downloaded event.');
      }
    } catch (error) {
      console.error('[AutoUpdate] Failed to download update.', error);
      this.setState({
        ...this.state,
        status: 'error',
        currentVersion: app.getVersion(),
        errorMessage: getUserFacingUpdateError(error, translate('en', 'system.autoUpdate.downloadFailed'))
      });
    } finally {
      this.operation = null;
    }

    return this.getState();
  }

  private async applyGitHubReleaseFallback(error: unknown): Promise<void> {
    const fallbackMessage = getUserFacingUpdateError(error);

    try {
      const fallbackResult = await checkGitHubReleaseUpdates(app.getVersion());

      if (fallbackResult.status === 'none') {
        this.setState({
          status: 'not_available',
          currentVersion: app.getVersion(),
          latestVersion: fallbackResult.latestVersion,
          errorMessage: undefined,
          downloadProgress: undefined
        });
        return;
      }

      if (fallbackResult.status === 'available' && fallbackResult.update) {
        this.setState({
          status: 'error',
          currentVersion: app.getVersion(),
          latestVersion: fallbackResult.latestVersion ?? fallbackResult.update.latestVersion,
          releaseName: fallbackResult.update.releaseName,
          releaseNotes: fallbackResult.update.body,
          releaseDate: fallbackResult.update.publishedAt,
          manualUpdateInfo: fallbackResult.update,
          downloadProgress: undefined,
          errorMessage: fallbackMessage === LATEST_YML_AUTO_UPDATE_ERROR
            ? `${LATEST_YML_AUTO_UPDATE_ERROR} ${INSTALLER_FALLBACK_ERROR}`
            : INSTALLER_FALLBACK_ERROR
        });
        return;
      }
    } catch (fallbackError) {
      console.error('[AutoUpdate] GitHub Releases fallback failed.', fallbackError);
    }

    this.setState({
      ...this.state,
      status: 'error',
      currentVersion: app.getVersion(),
      errorMessage: fallbackMessage
    });
  }

  quitAndInstall(): boolean {
    if (this.isInstalling || this.operation !== null || this.state.status !== 'downloaded') return false;
    this.isInstalling = true;
    try {
      autoUpdater.quitAndInstall(false, true);
      // The native updater can report a failure synchronously via its event.
      return this.isInstalling;
    } catch (error) {
      this.isInstalling = false;
      console.error('[AutoUpdate] Failed to launch installer.', error);
      this.setState({ ...this.state, status: 'error', errorMessage: getUserFacingUpdateError(error) });
      return false;
    }
  }

  private setState(nextState: AutoUpdateState): void {
    this.state = {
      ...nextState,
      currentVersion: app.getVersion()
    };

    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
