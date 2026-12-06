import {
  useEffect,
  useMemo,
  useRef,
  useState,
  lazy,
  Suspense,
  type ReactNode
} from 'react';
import { DiscordPresencePanel } from '../settings/DiscordPresencePanel';
import { PerformanceMonitorPanel } from '../settings/PerformanceMonitorPanel';
import { SettingsSectionTitle, SettingsOverview, SettingsSegments, SettingsThemeChoices, SettingsActColors, SettingsXpSandbox } from '../settings/SettingsPolish';
import { isGuideInCampaign } from '../../shared/campaign-profile';
import {
  useAppSnapshot,
  useLiveNow,
  useLiveRunTimer
} from '../hooks';
import {
  getLogFileStatus
} from '../log-health';
import {
  useDocumentTitle,
  useI18n
} from '../useI18n';
import {
  getCurrentActElapsedMs,
  getSceneDisplayName
} from '../companion-helpers';
import {
  formatDuration,
  formatFileSize,
  formatGuideLabel,
  getReleaseNoteItems,
  formatTimestamp,
  formatZoneOption
} from '../utils';
import {
  getLevelReminderView
} from '../../i18n/data';
import {
  formatZoneMatcherReason,
  translateSystemText
} from '../../i18n/runtime';
import {
  getAppThemeClassName
} from '../theme';
import {
  SettingsSelect
} from '../settings/SettingsSelect';
import {
  CampaignProfileSelector
} from '../settings/CampaignProfileSelector';
import {
  OverlayLayoutEditor
} from '../settings/OverlayLayoutEditor';
import {
  OverlayLivePreview
} from '../settings/OverlayLivePreview';
import {
  SettingsWindowResizeGrip
} from '../settings/SettingsWindowResizeGrip';
import {
  SettingsWindowShellEffects
} from '../settings/SettingsWindowShellEffects';
import {
  TimerTargetField
} from '../settings/TimerTargetField';
import {
  SettingsQuickNav
} from '../settings/SettingsQuickNav';
import {
  formatTargetRunTimeInput,
  parseTargetRunTimeInput
} from '../run-target';
import {
  buildOverlayPresetPatch,
  formatOverlayPresetLabel,
  formatOverlayPresetState,
  formatOverlayPresetTitle,
  getMatchingOverlayPreset,
  OVERLAY_PRESET_IDS,
  type OverlayPresetId
} from '../overlay-presets';
import {
  getSettingsGroupLabel,
  getSettingsSearchEmptyText,
  getSettingsSearchLabel,
  getSettingsSearchPlaceholder,
  getSettingsSearchResult,
  getSettingsSectionLabel,
  SETTINGS_QUICK_LINKS,
  type SettingsGroupId,
  type SettingsSectionId
} from '../settings-search';
import type {
  AppLanguage,
  HotkeySettings,
  OverlayDensity,
  OverlayScale,
  OverlayTextSize,
  OverlayVisibleSections,
  RunTimerAutoStartMode,
  VisualFxIntensity,
  UpdateCheckResult,
  AutoUpdateState
} from '../../shared/types';
import { formatDateTimeLocalInput, formatRunTimerStatus, formatOverlayDensity, formatOverlayTextSize, formatVisualFxIntensity, formatAppTheme, formatLogSelectionMode, hotkeyFromKeyboardEvent, DEFAULT_HOTKEYS, HOTKEY_LABELS, OVERLAY_SECTION_VISIBILITY_LABELS } from './settings-formatters';

const SHOW_DEVELOPER_SETTINGS = import.meta.env.DEV;
const VisualEffectsLab = import.meta.env.DEV ? lazy(() => import('../settings/VisualEffectsLab')) : null;
function getDefaultDevLine(language: AppLanguage): string {
  return language === 'en'
    ? '2026/05/12 12:00:00 You have entered area: Grelwood'
    : '2026/05/12 12:00:00 Вы вошли в область: Грельвуд';
}

function getDefaultRewardLine(language: AppLanguage): string {
  return language === 'en'
    ? 'Player has received +10% to [Resistances|Cold].'
    : 'Игрок получил +10% к сопротивлению [Resistances|холоду].';
}

function InfoGrid({
  items
}: {
  items: Array<{
    label: string;
    value: ReactNode;
  }>;
}) {
  return (
    <dl className="info-grid">
      {items.map((item) => (
        <div className="info-cell" key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SettingsPage() {
  const snapshot = useAppSnapshot();
  const { t, language } = useI18n(snapshot?.config.appLanguage);
  const liveRunTimer = useLiveRunTimer(
    snapshot?.config.runTimer,
    snapshot?.config.runTimerSettings,
    snapshot?.runtime.timerNowMs,
    32,
    snapshot ? {
      overlayMode: snapshot.runtime.overlayMode,
      zoneName: snapshot.currentGuideEntry?.zone_ru ?? snapshot.currentZone.rawZoneName ?? null,
      act: snapshot.currentGuideEntry?.act ?? snapshot.currentZone.actHint ?? null,
      component: 'settings-live-timer'
    } : undefined
  );
  const logHealthNow = useLiveNow(5000);
  const [autoSearchEmpty, setAutoSearchEmpty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [taskError, setTaskError] = useState(false);
  const [simulateZone, setSimulateZone] = useState('');
  const [simulateAct, setSimulateAct] = useState('');
  const [devLogLine, setDevLogLine] = useState(() => getDefaultDevLine('ru'));
  const [leagueStartDraft, setLeagueStartDraft] = useState('');
  const [targetRunTimeDraft, setTargetRunTimeDraft] = useState('');
  const [hotkeyDrafts, setHotkeyDrafts] = useState<HotkeySettings>(DEFAULT_HOTKEYS);
  const [hotkeySaveStatus, setHotkeySaveStatus] = useState<'idle' | 'saved'>('idle');
  const [appVersion, setAppVersion] = useState('');
  const [updateCheckResult, setUpdateCheckResult] = useState<UpdateCheckResult | null>(null);
  const [autoUpdateState, setAutoUpdateState] = useState<AutoUpdateState | null>(null);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [updateActionBusy, setUpdateActionBusy] = useState<'download' | 'install' | 'release' | null>(null);
  const [settingsSearchQuery, setSettingsSearchQuery] = useState('');

  useDocumentTitle(t('titles.settings'));

  useEffect(() => {
    let isActive = true;

    void window.poe2Overlay.getAppVersion().then((version) => {
      if (isActive) {
        setAppVersion(version);
      }
    });

    void window.poe2Overlay.getCachedUpdateCheckResult().then((result) => {
      if (isActive && result?.status === 'available') {
        setUpdateCheckResult(result);
      }
    });

    void window.poe2Overlay.getAutoUpdateState().then((state) => {
      if (isActive) {
        setAutoUpdateState(state);
      }
    });

    const unsubscribeAutoUpdate = window.poe2Overlay.onAutoUpdateChanged((state) => {
      setAutoUpdateState(state);
      if (state.status === 'error') setUpdateActionBusy(null);
    });

    return () => {
      isActive = false;
      unsubscribeAutoUpdate();
    };
  }, []);

  useEffect(() => {
    if (!snapshot) {
      return;
    }

    setHotkeyDrafts({
      ...DEFAULT_HOTKEYS,
      ...(snapshot.config.hotkeys ?? {})
    });
  }, [
    snapshot?.config.hotkeys?.markChecklistDone,
    snapshot?.config.hotkeys?.undoChecklistMark,
    snapshot?.config.hotkeys?.toggleTimerPause,
    snapshot?.config.hotkeys?.openCompanion,
    snapshot?.config.hotkeys?.toggleOverlayMode
  ]);

  useEffect(() => {
    if (!snapshot) {
      return;
    }

    setLeagueStartDraft(
      formatDateTimeLocalInput(
        snapshot.config.runTimerSettings.leagueStartAt,
        snapshot.config.runTimerSettings.leagueStartTimeLabel
      )
    );
  }, [
    snapshot?.config.runTimerSettings.leagueStartAt,
    snapshot?.config.runTimerSettings.leagueStartTimeLabel
  ]);

  useEffect(() => {
    setTargetRunTimeDraft(formatTargetRunTimeInput(snapshot?.config.runTimerSettings.targetRunTimeMs ?? null));
  }, [snapshot?.config.runTimerSettings.targetRunTimeMs]);

  useEffect(() => { setSimulateAct(''); setSimulateZone(''); }, [snapshot?.config.campaignProfile]);
  const zoneOptions = useMemo(
    () => (snapshot?.guideEntries ?? []).filter((entry) => isGuideInCampaign(entry, snapshot?.config.campaignProfile ?? 'legacy-0.5') && (!simulateAct || String(entry.act) === simulateAct)).map((entry) => ({
      value: entry.id,
      label: formatZoneOption(entry, language, snapshot?.config.campaignProfile ?? 'legacy-0.5', snapshot?.config.gameNamesLanguage)
    })),
    [snapshot?.guideEntries, snapshot?.config.campaignProfile, language, snapshot?.config.gameNamesLanguage, simulateAct]
  );
  const settingsSearch = useMemo(
    () => getSettingsSearchResult(settingsSearchQuery, SHOW_DEVELOPER_SETTINGS),
    [settingsSearchQuery]
  );
  const settingsQuickLinks = useMemo(
    () => SETTINGS_QUICK_LINKS.filter((entry) => settingsSearch.visibleSectionIds.has(entry.id)),
    [settingsSearch.visibleSectionIds]
  );

  if (!snapshot) {
    return <div className="settings-shell">{t('settings.loading')}</div>;
  }

  const { config, currentGuideEntry, currentZone, runtime, activeLevelReminder } = snapshot;
  const appLanguage = language;
  const isSettingsSectionVisible = (id: SettingsSectionId) => settingsSearch.visibleSectionIds.has(id);
  const groupTitle = (groupId: SettingsGroupId) => settingsSearch.visibleGroupIds.has(groupId)
    ? <h2 className="settings-task-group-title">{getSettingsGroupLabel(groupId, appLanguage)}</h2>
    : null;
  const displayRunTimer = liveRunTimer.runTimer ?? config.runTimer;
  const currentGuide = currentGuideEntry;
  const activeLevelReminderView = getLevelReminderView(activeLevelReminder, appLanguage);
  const displayElapsedMs = liveRunTimer.runElapsedMs;
  const currentActElapsedMs = getCurrentActElapsedMs(
    displayRunTimer,
    currentGuide,
    liveRunTimer.nowMs
  );
  const currentCountdownMs = liveRunTimer.countdownMs;
  const sceneName = getSceneDisplayName(snapshot, appLanguage, config.gameNamesLanguage);
  const activeOverlayPreset = getMatchingOverlayPreset(config);
  const overlayPresetTitle = formatOverlayPresetTitle(appLanguage);
  const logHealth = getLogFileStatus(runtime, config.logFilePath, logHealthNow);
  const logFileStatusText = t(logHealth.labelKey);
  const logFileStatusTone = logHealth.tone;
  const autoUpdateStatus = autoUpdateState?.status ?? 'idle';
  const isUpdateChecking = isCheckingUpdates || autoUpdateStatus === 'checking';
  const updateReleaseNoteItems = getReleaseNoteItems(autoUpdateState?.releaseNotes ?? '');
  const updateProgress = autoUpdateState?.downloadProgress ?? null;
  const updateErrorText =
    (autoUpdateState?.errorMessage
      ? translateSystemText(autoUpdateState.errorMessage, appLanguage)
      : null) ??
    t('settings.updateErrorDetails');
  const logWatcherMessage = translateSystemText(runtime.logWatcherMessage, appLanguage);
  const updateStatusText = isUpdateChecking
    ? t('settings.updateChecking')
    : autoUpdateStatus === 'available' && autoUpdateState?.latestVersion
      ? t('settings.updateAvailable', { version: autoUpdateState.latestVersion })
      : autoUpdateStatus === 'downloading'
        ? t('settings.updateDownloading', {
            percent: updateProgress ? Math.round(updateProgress.percent) : '...'
          })
        : autoUpdateStatus === 'downloaded'
          ? t('settings.updateDownloaded')
          : autoUpdateStatus === 'not_available'
            ? t('settings.updateReady')
            : autoUpdateStatus === 'error'
              ? t('settings.updateError')
              : t('settings.updateIdle');
  const updateStatusTone = isUpdateChecking
    ? 'is-pending'
    : autoUpdateStatus === 'available' || autoUpdateStatus === 'downloaded' || autoUpdateStatus === 'downloading'
      ? 'is-warning'
      : autoUpdateStatus === 'not_available'
        ? 'is-success'
        : autoUpdateStatus === 'error'
        ? 'is-warning'
          : 'is-pending';
  const runTask = async (name: string, action: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setTaskError(false);
    try {
      setBusy(name);
      await action();
    } catch {
      setTaskError(true);
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const applyOverlayPreset = async (presetId: OverlayPresetId) => {
    await runTask(`overlay-preset-${presetId}`, async () => {
      await window.poe2Overlay.updateSettings(buildOverlayPresetPatch(presetId));
    });
  };

  const checkForUpdates = async () => {
    try {
      setIsCheckingUpdates(true);
      const state = await window.poe2Overlay.checkAutoUpdate();
      setAutoUpdateState(state);
      setAppVersion(state.currentVersion);
    } catch {
      setAutoUpdateState({
        status: 'error',
        currentVersion: appVersion || autoUpdateState?.currentVersion || ''
      });
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const downloadAutoUpdate = async () => {
    try {
      setUpdateActionBusy('download');
      const state = await window.poe2Overlay.downloadAutoUpdate();
      setAutoUpdateState(state);
    } finally {
      setUpdateActionBusy(null);
    }
  };

  const installAutoUpdate = async () => {
    try {
      setUpdateActionBusy('install');
      const started = await window.poe2Overlay.installAutoUpdate();
      if (!started) {
        setUpdateActionBusy(null);
      }
    } catch {
      setUpdateActionBusy(null);
    }
  };

  const openReleasePage = async (url: string) => {
    try {
      setUpdateActionBusy('release');
      await window.poe2Overlay.openReleasePage(url);
    } finally {
      setUpdateActionBusy(null);
    }
  };

  const updateHotkeyDraft = (key: keyof HotkeySettings, value: string) => {
    setHotkeySaveStatus('idle');
    setHotkeyDrafts((current) => ({
      ...current,
      [key]: value
    }));
  };

  const saveHotkeys = async () => {
    await runTask('save-hotkeys', async () => {
      const normalizedHotkeys: HotkeySettings = {
        markChecklistDone: String(hotkeyDrafts.markChecklistDone ?? '').trim(),
        undoChecklistMark: String(hotkeyDrafts.undoChecklistMark ?? '').trim(),
        toggleTimerPause: String(hotkeyDrafts.toggleTimerPause ?? '').trim(),
        openCompanion: String(hotkeyDrafts.openCompanion ?? '').trim(),
        toggleOverlayMode: String(hotkeyDrafts.toggleOverlayMode ?? '').trim()
      };
      setHotkeyDrafts(normalizedHotkeys);
      await window.poe2Overlay.updateSettings({
        hotkeys: normalizedHotkeys
      });
      setHotkeySaveStatus('saved');
    });
  };

  const resetHotkeys = () => {
    setHotkeySaveStatus('idle');
    setHotkeyDrafts(DEFAULT_HOTKEYS);
  };

  const resetAndSaveHotkeys = async () => {
    setHotkeyDrafts(DEFAULT_HOTKEYS);
    await runTask('reset-hotkeys', async () => {
      await window.poe2Overlay.updateSettings({
        hotkeys: DEFAULT_HOTKEYS
      });
      setHotkeySaveStatus('saved');
    });
  };

  const chooseLogFile = () => runTask('choose-log-file', async () => {
    setAutoSearchEmpty(false);
    await window.poe2Overlay.chooseLogFile();
  });

  const autoDetectLogFile = () => runTask('auto-detect-log-file', async () => {
    setAutoSearchEmpty(false);
    setAutoSearchEmpty(!(await window.poe2Overlay.autoDetectLogFile()));
  });

  const saveLeagueStartSettings = async () => {
    const leagueStartAt = leagueStartDraft ? new Date(leagueStartDraft).getTime() : null;
    const targetRunTimeMs = parseTargetRunTimeInput(targetRunTimeDraft);
    await window.poe2Overlay.updateSettings({
      runTimerSettings: {
        leagueStartAt: Number.isFinite(leagueStartAt ?? Number.NaN) ? leagueStartAt : null,
        leagueStartTimeLabel: leagueStartDraft || null,
        targetRunTimeMs: Number.isNaN(targetRunTimeMs) ? config.runTimerSettings.targetRunTimeMs : targetRunTimeMs
      }
    });
  };

  const timerButtons = (() => {
    if (displayRunTimer.status === 'not_started') {
      return (
        <>
          {config.runTimerSettings.autoStartMode === 'scheduled_time' && (
            <button
              type="button"
              className="button-secondary"
              disabled={busy !== null || !leagueStartDraft}
              onClick={() =>
                runTask('arm-run-timer', async () => {
                  await saveLeagueStartSettings();
                  await window.poe2Overlay.armRunTimer();
                })
              }
            >
              {t('settings.armTimer')}
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            disabled={busy !== null}
            onClick={() =>
              runTask('start-run-timer', async () => {
                await window.poe2Overlay.startRunTimer();
              })
            }
            >
            {t('common.start')}
          </button>
        </>
      );
    }

    if (displayRunTimer.status === 'armed') {
      return (
        <>
          <button
            type="button"
            className="button-primary"
            disabled={busy !== null}
            onClick={() =>
              runTask('start-run-timer', async () => {
                await window.poe2Overlay.startRunTimer();
              })
            }
          >
            {t('common.start')}
          </button>
          <button
            type="button"
            className="button-secondary"
            disabled={busy !== null}
            onClick={() =>
              runTask('reset-run-timer', async () => {
                await window.poe2Overlay.resetRunTimer();
              })
            }
          >
            {t('common.reset')}
          </button>
        </>
      );
    }

    if (displayRunTimer.status === 'running') {
      return (
        <>
          <button
            type="button"
            className="button-secondary"
            disabled={busy !== null}
            onClick={() =>
              runTask('pause-run-timer', async () => {
                await window.poe2Overlay.pauseRunTimer();
              })
            }
          >
            {t('common.pause')}
          </button>
          <button
            type="button"
            className="button-secondary"
            disabled={busy !== null}
            onClick={() =>
              runTask('finish-run-timer', async () => {
                await window.poe2Overlay.finishRunTimer();
              })
            }
          >
            {t('common.finish')}
          </button>
          <button
            type="button"
            className="button-danger"
            disabled={busy !== null}
            onClick={() =>
              runTask('reset-run-timer', async () => {
                await window.poe2Overlay.resetRunTimer();
              })
            }
          >
            {t('common.reset')}
          </button>
        </>
      );
    }

    if (displayRunTimer.status === 'paused') {
      return (
        <>
          <button
            type="button"
            className="button-primary"
            disabled={busy !== null}
            onClick={() =>
              runTask('resume-run-timer', async () => {
                await window.poe2Overlay.resumeRunTimer();
              })
            }
          >
            {t('common.resume')}
          </button>
          <button
            type="button"
            className="button-danger"
            disabled={busy !== null}
            onClick={() =>
              runTask('reset-run-timer', async () => {
                await window.poe2Overlay.resetRunTimer();
              })
            }
          >
            {t('common.reset')}
          </button>
        </>
      );
    }

    return (
      <button
        type="button"
        className="button-danger"
        disabled={busy !== null}
        onClick={() =>
          runTask('reset-run-timer', async () => {
            await window.poe2Overlay.resetRunTimer();
          })
        }
      >
        {t('common.reset')}
      </button>
    );
  })();

  return (
    <main className={`settings-page settings-polish fx-${config.overlayEffectsEnabled ? config.visualFxIntensity : 'off'} ${getAppThemeClassName(config.theme)}`}>
      {taskError && <p className="helper-text" role="alert">{language === 'ru' ? 'Не удалось выполнить действие. Повтори попытку.' : 'Action failed. Please try again.'}</p>}
      <header className="settings-header window-drag-strip">
        <div className="settings-header-copy">
          <p className="eyebrow">{t('common.appName')}</p>
          <h1>{t('settings.title')}</h1>
          <p className="helper-text settings-intro">{t('settings.intro')}</p>
        </div>
        <button
          className="button-secondary no-drag"
          type="button"
          onClick={() => window.close()}
        >
          {t('common.close')}
        </button>
        <SettingsOverview items={[
          { label: t('settings.currentVersion'), value: appVersion || autoUpdateState?.currentVersion || '—', icon: 'chest' },
          { label: getSettingsSectionLabel('settings-campaign', appLanguage), value: config.campaignProfile === 'release-1.0' ? '1.0 · ' + (appLanguage === 'ru' ? 'Заготовка' : 'Preview') : '0.5', icon: 'map' },
          { label: t('settings.logFileTitle'), value: logFileStatusText, icon: 'panel', tone: logFileStatusTone },
          { label: t('settings.theme'), value: formatAppTheme(config.theme, appLanguage), icon: 'settings' }
        ]} />
      </header>

      <section className="settings-shell">
        <SettingsQuickNav
          entries={settingsQuickLinks}
          language={appLanguage}
          title={t('settings.quickLinksTitle')}
          searchLabel={getSettingsSearchLabel(appLanguage)}
          searchPlaceholder={getSettingsSearchPlaceholder(appLanguage)}
          searchQuery={settingsSearchQuery}
          onSearchQueryChange={setSettingsSearchQuery}
        />

        <div className="settings-content">
        {settingsSearch.isFiltering && settingsSearch.visibleSectionIds.size === 0 && (
          <section className="settings-card settings-search-empty">
            <p className="helper-text">{getSettingsSearchEmptyText(appLanguage)}</p>
          </section>
        )}

        {groupTitle('first_run')}
        <section id="settings-first-run" className="settings-card first-run-card" hidden={!isSettingsSectionVisible('settings-first-run')}>
          <div className="settings-card-header">
            <SettingsSectionTitle id="settings-first-run">{t('settings.firstRunTitle')}</SettingsSectionTitle>
            <span className={`settings-status-pill ${logFileStatusTone}`}>{logFileStatusText}</span>
          </div>
          <p className="helper-text">{t('settings.firstRunWizardDescription')}</p>
          <div className="button-row">
            <button type="button" className="button-primary" disabled={busy !== null} onClick={() => {
              void runTask('open-setup-wizard', async () => {
                await window.poe2Overlay.updateSettings({ setupWizardCompleted: false });
                window.close();
              });
            }}>{t('settings.openSetupWizard')}</button>
            <button type="button" className="button-secondary" disabled={busy !== null} onClick={() => { void chooseLogFile(); }}>
              {t('settings.chooseLogFile')}
            </button>
          </div>
        </section>

        <section id="settings-language" className="settings-card i18n-language-card" data-i18n-language-card="true" hidden={!isSettingsSectionVisible('settings-language')}>
          <SettingsSectionTitle id="settings-language">{t('settings.languageTitle')}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.languageDescription')}</p>
          <div className="settings-grid">
            <div className="settings-field">
              <span>{t('settings.languageField')}</span>
              <SettingsSegments
                ariaLabel={t('settings.languageField')}
                value={appLanguage}
                options={[
                  { value: 'ru', label: t('common.russian') },
                  { value: 'en', label: t('common.english') }
                ]}
                onChange={(nextLanguage) => {
                  void window.poe2Overlay.updateSettings({
                    appLanguage: nextLanguage === 'en' ? 'en' : 'ru'
                  });
                }}
              />
            </div>
            <div className="settings-field">
              <span>{t('settings.gameNamesLanguageField')}</span>
              <SettingsSegments
                ariaLabel={t('settings.gameNamesLanguageField')}
                value={config.gameNamesLanguage ?? 'auto'}
                options={[
                  { value: 'auto', label: t('settings.gameNamesLanguageAuto') },
                  { value: 'ru', label: t('common.russian') },
                  { value: 'en', label: t('common.english') }
                ]}
                onChange={(value) => {
                  void window.poe2Overlay.updateSettings({ gameNamesLanguage: value === 'ru' || value === 'en' ? value : 'auto' });
                }}
              />
              <small className="helper-text">{t('settings.gameNamesLanguageDescription')}</small>
            </div>
          </div>
        </section>
        <section id="settings-campaign" className="settings-card" hidden={!isSettingsSectionVisible('settings-campaign')}>
          <SettingsSectionTitle id="settings-campaign">{getSettingsSectionLabel('settings-campaign', appLanguage)}</SettingsSectionTitle>
          <CampaignProfileSelector language={appLanguage} value={config.campaignProfile} disabled={busy !== null}
            onChange={(campaignProfile) => { void runTask('change-campaign-profile', () => window.poe2Overlay.updateSettings({ campaignProfile })); }} />
        </section>
        <section id="settings-updates" className="settings-card" hidden={!isSettingsSectionVisible('settings-updates')}>
          <div className="settings-card-header">
            <div>
              <SettingsSectionTitle id="settings-updates">{t('settings.updateTitle')}</SettingsSectionTitle>
              <p className="helper-text">{t('settings.updateDescription')}</p>
              <details className="sp-disclosure"><summary>{appLanguage === 'ru' ? 'Если обновление не работает' : 'If updates fail'}</summary><p className="helper-text">{t('update.vpnHint')}</p></details>
            </div>
            <span className={`settings-status-pill ${updateStatusTone}`}>{updateStatusText}</span>
          </div>

          <div className="update-summary-grid">
            <div className="value-box">
              <strong>{t('settings.currentVersion')}: </strong>
              <span>{appVersion || autoUpdateState?.currentVersion || '—'}</span>
            </div>
            <div className="value-box">
              <strong>{t('common.status')}: </strong>
              <span>{updateStatusText}</span>
            </div>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="button-primary"
              disabled={isUpdateChecking || autoUpdateStatus === 'downloading'}
              onClick={() => {
                void checkForUpdates();
              }}
            >
              {isUpdateChecking ? t('settings.updateChecking') : t('settings.checkUpdates')}
            </button>
          </div>

          {autoUpdateStatus === 'not_available' && (
            <p className="update-inline-message is-success">{t('settings.updateReady')}</p>
          )}

          {autoUpdateStatus === 'error' && (
            <div className="update-inline-message is-warning">
              <p>{updateErrorText}</p>
              <p className="update-vpn-hint">{t('update.vpnHint')}</p>
              <div className="button-row update-error-actions">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={updateActionBusy !== null}
                  onClick={() => {
                    void openReleasePage('https://github.com/UmbraMalik/poe2-act-companion-overlay/releases/latest');
                  }}
                >
                  {updateActionBusy === 'release' ? t('settings.openingRelease') : t('settings.releasePage')}
                </button>
              </div>
            </div>
          )}

          {(autoUpdateStatus === 'available' || autoUpdateStatus === 'downloading' || autoUpdateStatus === 'downloaded') && (
            <section className="update-result-card">
              <div className="settings-card-header settings-card-header-compact">
                <div>
                  <h3>{t('settings.updateAvailableTitle', { version: autoUpdateState?.latestVersion ?? '—' })}</h3>
                  <p className="helper-text">{autoUpdateState?.releaseName ?? 'POE2 Act Companion Overlay'}</p>
                </div>
              </div>

              <InfoGrid
                items={[
                  { label: t('settings.currentVersion'), value: autoUpdateState?.currentVersion ?? appVersion ?? '—' },
                  { label: t('settings.releaseVersion'), value: autoUpdateState?.latestVersion ?? '—' },
                  { label: t('update.release'), value: autoUpdateState?.releaseName ?? '—' },
                  { label: t('settings.releasePublished'), value: formatTimestamp(autoUpdateState?.releaseDate ?? null, appLanguage) }
                ]}
              />

              {autoUpdateStatus === 'downloading' && updateProgress && (
                <section className="update-progress-card">
                  <div className="update-progress-header">
                    <strong>{t('update.downloadTitle')}</strong>
                    <span>{Math.round(updateProgress.percent)}%</span>
                  </div>
                  <div className="update-progress-track" aria-label={t('update.progress')}>
                    <span style={{ width: `${Math.max(0, Math.min(100, updateProgress.percent))}%` }} />
                  </div>
                  <p className="helper-text">
                    {formatFileSize(updateProgress.transferred)} / {formatFileSize(updateProgress.total)}
                  </p>
                </section>
              )}

              {autoUpdateStatus === 'downloaded' && (
                <p className="update-inline-message is-success">
                  {t('settings.updateDownloaded')}
                </p>
              )}

              <div className="settings-subsection">
                <h3 className="settings-subtitle">{t('settings.releaseNotes')}</h3>
                {updateReleaseNoteItems.length > 0 ? (
                  <div className="update-note-list">
                    {updateReleaseNoteItems.map((item, index) => (
                      <p
                        className={`update-note-item is-${item.kind}`}
                        key={`${item.kind}-${index}-${item.text}`}
                      >
                        {item.kind === 'item' ? <span aria-hidden="true">—</span> : null}
                        <span>{item.text}</span>
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="helper-text">{t('settings.emptyReleaseNotes')}</p>
                )}
              </div>

              <div className="button-row">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={updateActionBusy !== null}
                  onClick={() => {
                    void openReleasePage('https://github.com/UmbraMalik/poe2-act-companion-overlay/releases/latest');
                  }}
                >
                  {updateActionBusy === 'release' ? t('settings.openingRelease') : t('settings.releasePage')}
                </button>

                {autoUpdateStatus === 'available' && (
                  <button
                    type="button"
                    className="button-primary"
                    disabled={updateActionBusy !== null}
                    onClick={() => {
                      void downloadAutoUpdate();
                    }}
                  >
                    {updateActionBusy === 'download' ? t('update.autoDownloadBusy') : t('settings.downloadUpdate')}
                  </button>
                )}

                {autoUpdateStatus === 'downloaded' && (
                  <button
                    type="button"
                    className="button-primary"
                    disabled={updateActionBusy !== null}
                    onClick={() => {
                      void installAutoUpdate();
                    }}
                  >
                    {updateActionBusy === 'install' ? t('update.installBusy') : t('settings.installUpdate')}
                  </button>
                )}
              </div>
            </section>
          )}
        </section>
        {groupTitle('log_detection')}
        <section id="settings-log-file" className="settings-card" hidden={!isSettingsSectionVisible('settings-log-file')}>
          <SettingsSectionTitle id="settings-log-file">{t('settings.logFileTitle')}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.logFileDescription')}</p>
          <div className="sp-log-path value-box">{config.logFilePath ?? t('settings.logFileNotSelected')}</div>
          <InfoGrid
            items={[
              { label: t('settings.selectedMode'), value: formatLogSelectionMode(config.logFileSelectionMode, appLanguage) },
              { label: t('settings.selectedPath'), value: runtime.watchedLogPath ?? t('common.notAvailable') },
              { label: t('settings.fileAvailable'), value: runtime.logFileExists ? t('common.yes') : t('common.no') },
              { label: t('settings.fileSize'), value: formatFileSize(runtime.logFileSize) },
              { label: t('settings.readOffset'), value: `${runtime.currentLogOffset} B` },
              { label: t('common.status'), value: logFileStatusText },
              { label: t('settings.watcherStatus'), value: logWatcherMessage },
              { label: t('settings.logLastActivity'), value: formatTimestamp(runtime.lastActivityAt, appLanguage) },
              { label: t('settings.logLiveZone'), value: formatTimestamp(runtime.lastLiveZoneAt, appLanguage) },
              { label: t('settings.lastKnownLevel'), value: config.currentLevel ?? '—' },
              { label: appLanguage === 'ru' ? 'Уровень области' : 'Area level', value: currentZone.areaLevel ?? '—' },
              { label: t('settings.lastMatchReason'), value: formatZoneMatcherReason(runtime.lastMatcherReason, appLanguage) }
            ]}
          />
          <div className="button-row">
            <button type="button" className="button-primary" disabled={busy !== null} onClick={() => void chooseLogFile()}>
              {t('settings.chooseLogFile')}
            </button>
            <button type="button" className="button-secondary" disabled={busy !== null} onClick={() => void autoDetectLogFile()}>
              {t('settings.autoDetectLogFile')}
            </button>
          </div>
          {!logHealth.active && <p className="helper-text">{t('settings.logActivityHint')}</p>}
          {autoSearchEmpty && <p className="helper-text">{t('settings.autoDetectLogFileEmpty')}</p>}
        </section>

        {SHOW_DEVELOPER_SETTINGS && (
        <section id="settings-live-update" className="settings-card" hidden={!isSettingsSectionVisible('settings-live-update')}>
          <SettingsSectionTitle id="settings-live-update">{t('settings.liveUpdateTitle')}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.liveUpdateDescription')}</p>
          <p className="sp-notice">{appLanguage === 'ru' ? 'Добавление тестовой строки записывает её в выбранный лог и может изменить текущий прогресс. Используй отдельный тестовый файл.' : 'Appending a test line writes to the selected log and may change run progress. Use a separate test file.'}</p>
          <textarea
            className="dev-log-textarea"
            value={devLogLine}
            onChange={(event) => setDevLogLine(event.target.value)}
            rows={3}
            placeholder={t('settings.liveUpdatePlaceholder')}
          />
          <div className="button-row">
            <button
              type="button"
              className="button-primary"
              disabled={busy !== null || !config.logFilePath}
              onClick={() =>
                runTask('append-line', async () => {
                  await window.poe2Overlay.appendDevLogLine(devLogLine);
                })
              }
            >
              {t('settings.appendLogLine')}
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={busy !== null}
              onClick={() => setDevLogLine(getDefaultDevLine(appLanguage))}
            >
              {t('settings.exampleZone')}
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={busy !== null}
              onClick={() => setDevLogLine(getDefaultRewardLine(appLanguage))}
            >
              {t('settings.exampleReward')}
            </button>
            <button type="button" className="button-secondary" disabled={busy !== null} onClick={() => setDevLogLine(appLanguage === 'ru' ? ': Umbra (Witch) достигает 3 уровня' : ': Umbra (Witch) is now level 3')}>{appLanguage === 'ru' ? 'Пример уровня' : 'Level example'}</button>
            <button type="button" className="button-secondary" disabled={busy !== null} onClick={() => setDevLogLine('Generating level 11 area "G1_11" with seed 123')}>{appLanguage === 'ru' ? 'Пример генерации области' : 'Area generation example'}</button>
          </div>
        </section>

        )}

        {groupTitle('timer')}
        <section id="settings-timer" className="settings-card" hidden={!isSettingsSectionVisible('settings-timer')}>
          <SettingsSectionTitle id="settings-timer">{t('settings.timerTitle')}</SettingsSectionTitle>
          <InfoGrid
            items={[
              { label: t('settings.timerStatus'), value: formatRunTimerStatus(displayRunTimer.status, appLanguage) },
              { label: t('settings.totalTime'), value: formatDuration(displayElapsedMs) },
              { label: t('settings.actTime'), value: currentActElapsedMs === null ? t('common.notAvailable') : formatDuration(currentActElapsedMs) },
              { label: t('settings.countdown'), value: currentCountdownMs === null ? t('common.notAvailable') : formatDuration(currentCountdownMs) },
              { label: t('settings.targetRunTime'), value: config.runTimerSettings.targetRunTimeMs === null ? t('common.notAvailable') : formatDuration(config.runTimerSettings.targetRunTimeMs) }
            ]}
          />

          <div className="settings-grid">
            <label className="settings-field">
              <span>{t('settings.autoStartMode')}</span>
              <SettingsSelect
                ariaLabel={t('settings.autoStartMode')}
                value={config.runTimerSettings.autoStartMode}
                options={[
                  { value: 'scheduled_time', label: t('settings.autoStartScheduled') },
                  { value: 'manual', label: t('settings.autoStartManual') }
                ]}
                onChange={(autoStartMode) => {
                  void window.poe2Overlay.updateSettings({
                    runTimerSettings: {
                      autoStartMode: autoStartMode as RunTimerAutoStartMode
                    }
                  });
                }}
              />
            </label>

            <label className="settings-field">
              <span>{t('settings.leagueStartLabel')}</span>
              <input
                type="datetime-local"
                value={leagueStartDraft}
                onChange={(event) => setLeagueStartDraft(event.target.value)}
              />
            </label>

            <TimerTargetField
              label={t('settings.targetRunTime')} hint={t('settings.targetRunTimeHint')}
              placeholder={t('settings.targetRunTimePlaceholder')} value={targetRunTimeDraft}
              invalid={Number.isNaN(parseTargetRunTimeInput(targetRunTimeDraft))} onChange={setTargetRunTimeDraft}
            />
          </div>

          <div className="checkbox-grid">
            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.runTimerSettings.autoStart}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({
                    runTimerSettings: {
                      autoStart: event.target.checked
                    }
                  });
                }}
              />
              <span>{t('settings.autoStartEnabled')}</span>
            </label>

            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.runTimerSettings.showCountdownBeforeStart}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({
                    runTimerSettings: {
                      showCountdownBeforeStart: event.target.checked
                    }
                  });
                }}
              />
              <span>{t('settings.showCountdown')}</span>
            </label>

            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.runTimerSettings.showActTimer}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({
                    runTimerSettings: {
                      showActTimer: event.target.checked
                    }
                  });
                }}
              />
              <span>{t('settings.showActTimer')}</span>
            </label>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="button-primary"
              disabled={busy !== null || Number.isNaN(parseTargetRunTimeInput(targetRunTimeDraft))}
              onClick={() =>
                runTask('save-league-start', async () => {
                  await saveLeagueStartSettings();
                })
              }
            >
              {t('settings.saveTimerSettings')}
            </button>
            {timerButtons}
          </div>
        </section>

        <section id="settings-level-reminders" className="settings-card" hidden={!isSettingsSectionVisible('settings-level-reminders')}>
          <SettingsSectionTitle id="settings-level-reminders">{t('settings.levelReminderTitle')}</SettingsSectionTitle>
          <InfoGrid
            items={[
              { label: t('settings.currentLevel'), value: config.currentLevel ?? t('common.notAvailable') },
              { label: t('settings.lastLevelUp'), value: formatTimestamp(runtime.lastLevelUpDetectedAt, appLanguage) },
              { label: t('settings.activeReminder'), value: activeLevelReminderView?.displayTitle ?? t('common.notAvailable') },
              { label: t('settings.dismissed'), value: config.levelRemindersState.dismissed.length || '0' }
            ]}
          />
          <div className="button-row">
            <button
              type="button"
              className="button-secondary"
              disabled={busy !== null || !activeLevelReminder}
              onClick={() =>
                runTask('dismiss-reminder', async () => {
                  await window.poe2Overlay.dismissActiveLevelReminder();
                })
              }
            >
              {t('settings.dismissCurrentReminder')}
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={busy !== null}
              onClick={() =>
                runTask('reset-level-reminders', async () => {
                  await window.poe2Overlay.resetLevelReminders();
                })
              }
            >
              {t('settings.resetLevelReminders')}
            </button>
          </div>
        </section>

        {groupTitle('overlay')}
        <section id="settings-overlay" className="settings-card" hidden={!isSettingsSectionVisible('settings-overlay')}>
          <SettingsSectionTitle id="settings-overlay">{t('settings.overlayTitle')}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.overlayDescription')}</p>
          <div className="settings-overlay-live-layout">
            <div className="settings-overlay-live-controls">
          <div className="settings-subsection overlay-presets-subsection">
            <div className="settings-card-header settings-card-header-compact">
              <div>
                <h3>{overlayPresetTitle}</h3>
                <p className="helper-text">{formatOverlayPresetState(activeOverlayPreset, appLanguage)}</p>
              </div>
            </div>
            <div className="button-row overlay-preset-row" role="group" aria-label={overlayPresetTitle}>
              {OVERLAY_PRESET_IDS.map((presetId) => {
                const isActivePreset = activeOverlayPreset === presetId;

                return (
                  <button
                    key={presetId}
                    type="button"
                    className={isActivePreset ? 'button-primary' : 'button-secondary'}
                    aria-pressed={isActivePreset}
                    disabled={busy !== null}
                    onClick={() => {
                      void applyOverlayPreset(presetId);
                    }}
                  >
                    {formatOverlayPresetLabel(presetId, appLanguage)}
                  </button>
                );
              })}
            </div>
          </div>

          <OverlayLayoutEditor config={config} language={appLanguage} />

          <div className="settings-grid">
            <label className="settings-field settings-field-full">
              <span>{t('settings.overlayOpacity', { value: Math.round(config.overlayOpacity * 100) })}</span>
              <input
                type="range"
                min={35}
                max={100}
                value={Math.round(config.overlayOpacity * 100)}
                onChange={(event) => {
                  const value = Number(event.target.value) / 100;
                  void window.poe2Overlay.updateSettings({
                    overlayOpacity: value
                  });
                }}
              />
            </label>

            <label className="settings-field">
              <span>{t('settings.overlayScale')}</span>
              <SettingsSelect
                ariaLabel={t('settings.overlayScale')}
                value={config.overlayScale}
                options={[
                  { value: 70, label: '70%' },
                  { value: 80, label: '80%' },
                  { value: 90, label: '90%' },
                  { value: 100, label: '100%' },
                  { value: 110, label: '110%' },
                  { value: 120, label: '120%' }
                ]}
                onChange={(overlayScale) => {
                  void window.poe2Overlay.updateSettings({
                    overlayScale: Number(overlayScale) as OverlayScale
                  });
                }}
              />
            </label>

            <label className="settings-field">
              <span>{t('settings.overlayTextSize')}</span>
              <SettingsSelect
                ariaLabel={t('settings.overlayTextSize')}
                value={config.overlayTextSize}
                options={[
                  { value: 0, label: formatOverlayTextSize(0, appLanguage) },
                  { value: 1, label: formatOverlayTextSize(1, appLanguage) },
                  { value: 2, label: formatOverlayTextSize(2, appLanguage) },
                  { value: 3, label: formatOverlayTextSize(3, appLanguage) }
                ]}
                onChange={(overlayTextSize) => {
                  void window.poe2Overlay.updateSettings({
                    overlayTextSize: Number(overlayTextSize) as OverlayTextSize
                  });
                }}
              />
            </label>

            <div className="settings-field">
              <span>{t('settings.overlayDensity')}</span>
              <SettingsSegments
                ariaLabel={t('settings.overlayDensity')}
                value={config.overlayDensity}
                options={[
                  { value: 'compact', label: formatOverlayDensity('compact', appLanguage) },
                  { value: 'normal', label: formatOverlayDensity('normal', appLanguage) },
                  { value: 'detailed', label: formatOverlayDensity('detailed', appLanguage) }
                ]}
                onChange={(overlayDensity) => {
                  void window.poe2Overlay.updateSettings({
                    overlayDensity: overlayDensity as OverlayDensity
                  });
                }}
              />
            </div>

            <div className="settings-field visual-fx-intensity-field">
              <span>{t('settings.visualFxIntensity')}</span>
              <SettingsSegments
                ariaLabel={t('settings.visualFxIntensity')}
                value={config.visualFxIntensity}
                options={[
                  { value: 'off', label: formatVisualFxIntensity('off', appLanguage) },
                  { value: 'subtle', label: formatVisualFxIntensity('subtle', appLanguage) },
                  { value: 'normal', label: formatVisualFxIntensity('normal', appLanguage) },
                  { value: 'rich', label: formatVisualFxIntensity('rich', appLanguage) }
                ]}
                onChange={(visualFxIntensity) => {
                  void window.poe2Overlay.updateSettings({
                    visualFxIntensity: visualFxIntensity as VisualFxIntensity
                  });
                }}
              />
            </div>
            <div className="settings-field settings-field-full app-theme-field">
              <span>{t('settings.theme')}</span>
              <SettingsThemeChoices language={appLanguage} value={config.theme} onChange={(theme) => { void window.poe2Overlay.updateSettings({ theme, themePreferencePrompted: true }); }} />
              <p className="helper-text">{t('settings.themeDescription')}</p>
            </div>
          </div>

          <div className="settings-subsection">
            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.overlayEffectsEnabled}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({
                    overlayEffectsEnabled: event.target.checked
                  });
                }}
              />
              <span>{t('settings.overlayEffectsEnabledTitle')}</span>
            </label>
            <p className="helper-text">{t('settings.overlayEffectsEnabledDescription')}</p>
            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.overlayActColorsEnabled}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({ overlayActColorsEnabled: event.target.checked });
                }}
              />
              <span>{t('settings.overlayActColorsTitle')}</span>
            </label>
            <p className="helper-text">{t('settings.overlayActColorsDescription')}</p>
            <SettingsActColors enabled={config.overlayActColorsEnabled} />
          </div>

          <div className="settings-subsection">
            <h3 className="settings-subtitle">{t('settings.overlayShowTitle')}</h3>
            <div className="checkbox-grid">
              {OVERLAY_SECTION_VISIBILITY_LABELS.map(([key, labelKey]) => (
                <label className="toggle-card" key={key}>
                  <input
                    type="checkbox"
                    checked={config.overlayVisibleSections[key]}
                    onChange={(event) => {
                      void window.poe2Overlay.updateSettings({
                        overlayVisibleSections: {
                          [key]: event.target.checked
                        } as Partial<OverlayVisibleSections>
                      });
                    }}
                  />
                  <span>{t(labelKey)}</span>
                </label>
              ))}
              <label className="toggle-card">
                <input
                  type="checkbox"
                  checked={config.mainOverlaySettings.showOverlayXpStatus}
                  onChange={(event) => {
                    void window.poe2Overlay.updateSettings({ mainOverlaySettings: { showOverlayXpStatus: event.target.checked } });
                  }}
                />
                <span>{t('settings.overlayShowXp')}</span>
              </label>
              <label className="toggle-card">
                <input
                  type="checkbox"
                  checked={config.mainOverlaySettings.overlayTimerOnlyMode}
                  onChange={(event) => {
                    void window.poe2Overlay.updateSettings({
                      mainOverlaySettings: {
                        overlayTimerOnlyMode: event.target.checked
                      }
                    });
                  }}
                />
                <span>{t('settings.overlayTimerOnly')}</span>
              </label>
            </div>
          </div>

          <div className="settings-subsection">
            <div className="settings-card-header settings-card-header-compact">
              <div>
                <h3>{t('settings.hotkeysTitle')}</h3>
                <p className="helper-text">{t('settings.hotkeysDescription')}</p>
                {hotkeySaveStatus === 'saved' && (
                  <p className="helper-text hotkey-save-status">{t('settings.hotkeysSaved')}</p>
                )}
              </div>
              <div className="button-row hotkey-actions">
                <button
                  type="button"
                  className="button-primary"
                  disabled={busy !== null}
                  onClick={() => {
                    void saveHotkeys();
                  }}
                >
                  {t('settings.saveHotkeys')}
                </button>
                <button type="button" className="button-secondary" disabled={busy !== null} onClick={resetHotkeys}>
                  {t('settings.resetFields')}
                </button>
                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy !== null}
                  onClick={() => {
                    void resetAndSaveHotkeys();
                  }}
                >
                  {t('settings.defaults')}
                </button>
              </div>
            </div>

            <label className="toggle-card">
              <input type="checkbox" checked={config.manualHotkeysEnabled}
                onChange={(event) => void window.poe2Overlay.updateSettings({ manualHotkeysEnabled: event.target.checked })} />
              <span>{t('settings.manualChecklistHotkeys')}</span>
            </label>
            <div className="hotkey-grid">
              {HOTKEY_LABELS.map((item) => (
                <label className="hotkey-field" key={item.key}>
                  <span className="hotkey-field-title">{t(item.labelKey)}</span>
                  <input
                    type="text"
                    value={hotkeyDrafts[item.key] || ''}
                    placeholder={t('settings.hotkeyPlaceholder')}
                    onChange={(event) => {
                      updateHotkeyDraft(item.key, event.target.value);
                    }}
                    onBlur={(event) => updateHotkeyDraft(item.key, event.target.value.trim())}
                    onKeyDown={(event) => {
                      const nextHotkey = hotkeyFromKeyboardEvent(event);
                      if (nextHotkey === null) {
                        return;
                      }
                      event.preventDefault();
                      updateHotkeyDraft(item.key, nextHotkey);
                    }}
                  />
                  <small>{t(item.noteKey)}</small>
                </label>
              ))}
            </div>
          </div>
            </div>
            <OverlayLivePreview config={config} settingsLanguage={appLanguage} overlayMode={runtime.overlayMode} />
          </div>
        </section>
        <section id="settings-detail-panel" className="settings-card" hidden={!isSettingsSectionVisible('settings-detail-panel')}>
          <SettingsSectionTitle id="settings-detail-panel">{t('settings.detailPanelTitle')}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.detailPanelDescription')}</p>

          <div className="checkbox-grid">
            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.companionAlwaysOnTop}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({
                    companionAlwaysOnTop: event.target.checked
                  });
                }}
              />
              <span>{t('settings.companionAlwaysOnTop')}</span>
            </label>
          </div>

          <div className="button-row">
            <button
              type="button"
              className="button-primary"
              disabled={busy !== null}
              onClick={() =>
                runTask('open-companion', async () => {
                  await window.poe2Overlay.openCompanionPanel();
                })
              }
            >
              {t('settings.openCompanion')}
            </button>
          </div>
        </section>

        {groupTitle('troubleshooting')}
        {SHOW_DEVELOPER_SETTINGS && (
        <section id="settings-simulate" className="settings-card" hidden={!isSettingsSectionVisible('settings-simulate')}>
          <SettingsSectionTitle id="settings-simulate">{t('settings.simulateTitle')}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.simulateDescription')}</p>
          <div className="settings-grid settings-grid-actions">
            <div className="settings-field settings-field-full"><span>{appLanguage === 'ru' ? 'Акт' : 'Act'}</span><SettingsSegments ariaLabel={appLanguage === 'ru' ? 'Акт' : 'Act'} value={simulateAct} options={[{ value: '', label: appLanguage === 'ru' ? 'Все' : 'All' }, ...Array.from({ length: config.campaignProfile === 'release-1.0' ? 6 : 4 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })), ...(config.campaignProfile === 'legacy-0.5' ? [{ value: 'interlude', label: appLanguage === 'ru' ? 'Инт.' : 'Int.' }] : [])]} onChange={act => { setSimulateAct(act); setSimulateZone(''); }} /></div>
            <label className="settings-field settings-field-full">
              <span>{t('settings.selectZone')}</span>
              <SettingsSelect
                ariaLabel={t('settings.selectZone')}
                value={simulateZone}
                options={[
                  { value: '', label: t('settings.selectZonePlaceholder') },
                  ...zoneOptions
                ]}
                onChange={setSimulateZone}
              />
            </label>
            <div className="button-row">
              <button
                type="button"
                className="button-primary"
                disabled={!simulateZone || !zoneOptions.some(option => option.value === simulateZone) || busy !== null}
                onClick={() =>
                  runTask('simulate-zone', async () => {
                    await window.poe2Overlay.simulateZone(simulateZone);
                  })
                }
              >
                {t('settings.simulateZone')}
              </button>
            </div>
          </div>
          {zoneOptions.length === 0 && <p className="helper-text">{appLanguage === 'ru' ? 'Нет подтверждённых локаций для выбранного акта.' : 'No verified zones for the selected act.'}</p>}
          <SettingsXpSandbox language={appLanguage} />
        </section>

        )}

        <section id="settings-local-progress" className="settings-card danger-card" hidden={!isSettingsSectionVisible('settings-local-progress')}>
          <SettingsSectionTitle id="settings-local-progress">{t('settings.localProgressTitle')}</SettingsSectionTitle>
          <InfoGrid
            items={[
              { label: t('settings.currentScene'), value: sceneName },
              { label: t('settings.currentRoute'), value: formatGuideLabel(currentGuide, appLanguage, config.campaignProfile, config.gameNamesLanguage) },
              { label: t('settings.totalTime'), value: formatDuration(displayElapsedMs) }
            ]}
          />
          <p className="helper-text">{appLanguage === 'ru'
            ? 'Текущий забег и его прогресс сохранятся в истории перед сбросом. Личные рекорды и предыдущие сохранения не удаляются.'
            : 'The current run and its progress are saved to history before reset. Personal records and earlier saves are kept.'}</p>
          <div className="button-row">
            <button
              type="button"
              className="button-danger"
              disabled={busy !== null}
              onClick={() =>
                runTask('reset-progress', async () => {
                  await window.poe2Overlay.resetProgress();
                })
              }
            >
              {t('settings.resetProgress')}
            </button>
          </div>
        </section>

        {groupTitle('advanced')}
        <section id="settings-discord" className="settings-card" hidden={!isSettingsSectionVisible('settings-discord')}>
          <SettingsSectionTitle id="settings-discord">Discord Rich Presence</SettingsSectionTitle>
          <DiscordPresencePanel language={appLanguage} settings={config.discordPresence} status={snapshot.runtime.discordPresenceStatus} />
        </section>

        <section id="settings-advanced" className="settings-card" hidden={!isSettingsSectionVisible('settings-advanced')}>
          <SettingsSectionTitle id="settings-advanced">{getSettingsSectionLabel('settings-advanced', appLanguage)}</SettingsSectionTitle>
          <p className="helper-text">{t('settings.realtimePriorityDescription')}</p>
          <div className="settings-subsection">
            <label className="toggle-card">
              <input
                type="checkbox"
                checked={config.realtimePriorityEnabled}
                onChange={(event) => {
                  void window.poe2Overlay.updateSettings({
                    realtimePriorityEnabled: event.target.checked
                  });
                }}
              />
              <span>{t('settings.realtimePriorityTitle')}</span>
            </label>
            <p className="helper-text">{t('settings.realtimePriorityWarning')}</p>
          </div>
          <PerformanceMonitorPanel language={appLanguage} />
        </section>

        {SHOW_DEVELOPER_SETTINGS && (
          <section id="settings-developer" className="settings-card" hidden={!isSettingsSectionVisible('settings-developer')}>
            <SettingsSectionTitle id="settings-developer">{t('settings.developerTitle')}</SettingsSectionTitle>
            <p className="helper-text">{t('settings.developerDescription')}</p>
            <div className="checkbox-grid">
              <label className="toggle-card">
                <input
                  type="checkbox"
                  checked={config.devPanelEnabled}
                  onChange={(event) => {
                    void window.poe2Overlay.updateSettings({
                      devPanelEnabled: event.target.checked
                    });
                  }}
                />
                <span>{t('settings.showDiagnostics')}</span>
              </label>
              <label className="toggle-card">
                <input
                  type="checkbox"
                  checked={config.overlayDebugLayoutEnabled}
                  onChange={(event) => {
                    void window.poe2Overlay.updateSettings({
                      overlayDebugLayoutEnabled: event.target.checked
                    });
                  }}
                />
                <span>{t('settings.overlayDebugLayout')}</span>
              </label>
            </div>

            {VisualEffectsLab && isSettingsSectionVisible('settings-developer') && <Suspense fallback={<p className="helper-text">Visual Lab…</p>}><VisualEffectsLab language={appLanguage} /></Suspense>}

            {config.devPanelEnabled && (
              <div className="settings-subsection">
                <h3 className="settings-subtitle">{t('settings.diagnosticsTitle')}</h3>
                <InfoGrid
                  items={[
                    { label: t('settings.lastMatchReason'), value: formatZoneMatcherReason(runtime.lastMatcherReason, appLanguage) },
                    { label: t('settings.lastValidZone'), value: formatTimestamp(runtime.lastValidGameplayZoneAt, appLanguage) },
                    { label: t('settings.lastScene'), value: runtime.lastSceneSource ?? t('common.notAvailable') },
                    { label: t('settings.lastRead'), value: formatTimestamp(runtime.lastReadAt, appLanguage) },
                    { label: t('settings.lastKnownLevel'), value: config.currentLevel ?? t('common.notAvailable') }
                  ]}
                />
              </div>
            )}
          </section>
        )}
        </div>
      </section>
      <SettingsWindowShellEffects />
      <SettingsWindowResizeGrip />
    </main>
  );
}
