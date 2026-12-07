import type { GameNamesLanguage } from '../shared/types';
import { Fragment, useMemo, useState } from 'react';
import { getCampaignBonusView, getGuideView, translateDataText, type LocalizedGuideEntryView } from '../i18n/data';
import { translate } from '../i18n/translations';
import { getCampaignActCount, isLegacyInterludeAct, isProvisionalCampaignBonus } from '../shared/campaign-profile';
import { isEndgameT15Act } from '../shared/timers';
import type {
  AppLanguage,
  CampaignProfile,
  AppSnapshot,
  CampaignBonusDefinition,
  GuideEntry,
  RunTimerStatus,
  SavedRunHistoryEntry,
  ZoneAct
} from '../shared/types';
import {
  getXpStatus,
  getCampaignXpStatus,
  type RouteActGroup
} from './companion-helpers';
import { getGuideUpdateClassName } from './guide-update-highlights';
import { getZoneRecognitionView } from './log-health';
import { formatSignedPaceDuration, getRunPaceSnapshot } from './run-pace';
import { formatDuration } from './utils';
import { UiIcon, type UiIconName } from './UiIcon';
import { getCampaignXpGap } from '../shared/campaign-xp';
import { useOverlayEventFeedback } from './use-overlay-event-feedback';
import { getNowRouteProgress, getNowXpScale } from './current-run-hub-model';
import { getLeagueReward } from '../shared/league-rewards';
import { LeagueRewardCard } from './LeagueRewardCard';

type RenderableGuideDetails = GuideEntry['details'] | LocalizedGuideEntryView['details'];

type ReminderItem = {
  id: string;
  level: number;
  title: string;
  items?: string[];
};

type AttentionItem = {
  id: string;
  text: string;
  meta: string;
  tone: 'danger' | 'required' | 'bonus' | 'important' | 'xp';
};

const attentionIcons: Record<AttentionItem['tone'], UiIconName> = { danger: 'alert-triangle', required: 'compass', bonus: 'gift', important: 'diamond', xp: 'chart' };

type PaceView = {
  label: string;
  detail: string;
  tone: 'ahead' | 'behind' | 'even' | 'empty';
};

interface CurrentRunHubProps {
  snapshot: AppSnapshot;
  routeActs: RouteActGroup[];
  guideView: LocalizedGuideEntryView | null;
  sceneName: string;
  nowAct: ZoneAct | null;
  currentRunElapsed: number;
  currentActElapsed: number | null;
  runHistory: SavedRunHistoryEntry[];
  timerStatus: RunTimerStatus;
  nearestReminder: ReminderItem | null;
  zoneRecognition: ReturnType<typeof getZoneRecognitionView>;
  hasNoGuideForKnownZone: boolean;
  language: AppLanguage;
  onOpenCurrentActRoute: () => void;
}

function formatActTitle(act: ZoneAct | null, language: AppLanguage, profile: CampaignProfile = 'legacy-0.5') {
  if (act === null) {
    return translate(language, 'companion.routeTitleFallback');
  }

  if (typeof act === 'number' && isEndgameT15Act(act, profile)) {
    return translate(language, 'route.endgameToT15');
  }

  return isLegacyInterludeAct(act, profile)
    ? translate(language, 'companion.interludes')
    : translate(language, 'route.act', { act });
}

function formatRunStatus(status: RunTimerStatus, language: AppLanguage) {
  switch (status) {
    case 'armed':
      return translate(language, 'companion.runStatus.armed');
    case 'running':
      return translate(language, 'companion.runStatus.running');
    case 'paused':
      return translate(language, 'companion.runStatus.paused');
    case 'finished':
      return translate(language, 'companion.runStatus.finished');
    default:
      return translate(language, 'companion.runStatus.idle');
  }
}

type ZoneDetailTone = 'tasks' | 'bonus' | 'reward' | 'important' | 'boss' | 'xp' | 'craft' | 'navigation' | 'skip' | 'speedrun' | 'neutral';

const zoneDetailGroupStyle: Record<string, { icon: UiIconName; tone: ZoneDetailTone }> = {
  navigation: { icon: 'map', tone: 'navigation' },
  checkpoint: { icon: 'flag', tone: 'navigation' },
  route_notes: { icon: 'map', tone: 'navigation' },
  time_saves: { icon: 'timer', tone: 'speedrun' },
  overlay_speedrun: { icon: 'zap', tone: 'speedrun' },
  xp_strategy: { icon: 'chart', tone: 'xp' },
  craft_plan: { icon: 'settings', tone: 'craft' },
  town_plan: { icon: 'compass', tone: 'navigation' },
  town: { icon: 'compass', tone: 'navigation' },
  vendor: { icon: 'chest', tone: 'reward' },
  loot: { icon: 'chest', tone: 'reward' },
  opportunistic: { icon: 'gift', tone: 'reward' },
  danger: { icon: 'alert-triangle', tone: 'important' },
  notes: { icon: 'menu', tone: 'neutral' }
};

function renderStringSection(title: string, items: string[], icon: UiIconName, tone: ZoneDetailTone) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className={`companion-block zone-task-card zone-detail-card is-${tone}`}>
      <div className="zone-section-heading">
        <h3 className="now-card-heading"><UiIcon name={icon} />{title}</h3>
        <span className="zone-detail-count">{items.length}</span>
      </div>
      <ul className="details-list zone-detail-notes">
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className={getGuideUpdateClassName(item).trim()}>
            <UiIcon name={tone === 'skip' ? 'skip-forward' : tone === 'important' ? 'alert-triangle' : 'circle'} className="zone-detail-note-icon" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function renderDetails(details: RenderableGuideDetails, language: AppLanguage, names?: GameNamesLanguage, existingNotes: string[] = []) {
  if (!details) {
    return null;
  }

  if (Array.isArray(details)) {
    return renderStringSection(
      translate(language, 'companion.detailsTitle'),
      details.filter(Boolean).map((item) => translateDataText(item, language, names)),
      'menu', 'neutral'
    );
  }

  if (typeof details !== 'object') {
    return null;
  }

  // The corresponding top-level fields already have their own cards.
  const duplicatedSectionKeys = new Set([
    'route', 'rewards', 'skip', 'important', 'after', 'boss_tips', 'xp_notes', 'crafting_tips'
  ]);
  const groups = Object.entries(details).filter(
    ([key, value]) => !duplicatedSectionKeys.has(key) && Array.isArray(value) && value.length > 0
  );
  // Do not show an identical speedrun tip twice when it is also present in another detail group.
  const normalize = (item: string) => item.trim().replace(/\s+/g, ' ').toLocaleLowerCase(language);
  const alreadyShown = new Set(existingNotes.map(normalize));
  for (const [key, value] of groups) {
    if (key !== 'overlay_speedrun') {
      for (const item of value as string[]) alreadyShown.add(normalize(translateDataText(item, language, names)));
    }
  }

  return groups.map(([key, value]) => {
    const { icon, tone } = zoneDetailGroupStyle[key] ?? { icon: 'menu', tone: 'neutral' };
    const title = translate(language, key === 'overlay_speedrun' ? 'overlay.speedrun' : `companion.detailsGroup.${key}`);
    const localizedItems = (value as string[]).map((item) => translateDataText(item, language, names));
    const items = key === 'overlay_speedrun'
      ? localizedItems.filter((item) => !alreadyShown.has(normalize(item)))
      : localizedItems;
    return <Fragment key={key}>{renderStringSection(title, items, icon, tone)}</Fragment>;
  });
}

function normalizeZoneBonusName(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLocaleLowerCase('ru')
    .replace(/ё/g, 'е')
    .replace(/[’'`]/g, '')
    .replace(/\s+/g, ' ');
}

function normalizeCommandText(value: string): string {
  return value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ');
}

function getGuideCampaignBonusIds(guide: GuideEntry | null): Set<string> {
  const guideWithBonuses = guide as (GuideEntry & {
    campaign_bonus_ids?: string[];
    campaignBonusIds?: string[];
  }) | null;
  const ids = [
    ...(Array.isArray(guideWithBonuses?.campaign_bonus_ids) ? guideWithBonuses.campaign_bonus_ids : []),
    ...(Array.isArray(guideWithBonuses?.campaignBonusIds) ? guideWithBonuses.campaignBonusIds : [])
  ];

  return new Set(ids.map((id) => String(id ?? '').trim()).filter(Boolean));
}

function isKhariCrossingGuide(guide: GuideEntry | null, rawZoneName: string | null | undefined): boolean {
  const values = [guide?.id, guide?.zone_ru, guide?.zone_en, rawZoneName].map(normalizeZoneBonusName);
  return values.some((value) => (
    value === 'interlude_khari_crossing' ||
    value === 'кхарийский перевал' ||
    value === 'the khari crossing' ||
    value === 'khari crossing'
  ));
}

function isGalaiGatesGuide(guide: GuideEntry | null, rawZoneName: string | null | undefined): boolean {
  const values = [guide?.id, guide?.zone_ru, guide?.zone_en, rawZoneName].map(normalizeZoneBonusName);
  return values.some((value) => (
    value === 'interlude_galai_gates' ||
    value === 'ворота галаи' ||
    value === 'врата голай' ||
    value === 'the galai gates' ||
    value === 'galai gates'
  ));
}

function isKhariCrossingCampaignBonus(bonus: CampaignBonusDefinition): boolean {
  const id = normalizeZoneBonusName(bonus.id);
  const zoneId = normalizeZoneBonusName(bonus.zoneId);
  const zoneRu = normalizeZoneBonusName(bonus.zone_ru);
  const title = normalizeZoneBonusName(bonus.title);
  const source = normalizeZoneBonusName(bonus.source);
  const details = normalizeZoneBonusName((bonus.details ?? []).join(' '));

  if (zoneId === 'interlude_khari_crossing' || zoneRu === 'кхарийский перевал') {
    return true;
  }

  const isLifeBonus = title.includes('+5') && title.includes('здоров');
  const isWeaponBonus = title.includes('+2') && title.includes('пассив') && title.includes('оруж');
  const mentionsKhariSource =
    source.includes('кхарийский перевал') ||
    details.includes('расплавленн') ||
    details.includes('актхи') ||
    details.includes('анундр') ||
    details.includes('рису');

  return (
    id.includes('khari_crossing') ||
    (id.includes('galai_gates') && (isLifeBonus || isWeaponBonus) && mentionsKhariSource) ||
    ((isLifeBonus || isWeaponBonus) && mentionsKhariSource)
  );
}

function getCurrentZoneCampaignBonuses(snapshot: AppSnapshot) {
  const guide = snapshot.currentGuideEntry;
  const rawZoneName = snapshot.currentZone.rawZoneName;
  const guideId = guide?.id ?? null;
  const explicitBonusIds = getGuideCampaignBonusIds(guide);
  const progress = snapshot.config.campaignBonusProgress ?? {};
  const isKhariCrossing = isKhariCrossingGuide(guide, rawZoneName);
  const isGalaiGates = isGalaiGatesGuide(guide, rawZoneName);
  const zoneNames = guideId
    ? new Set<string>()
    : new Set([normalizeZoneBonusName(guide?.zone_ru), normalizeZoneBonusName(rawZoneName)].filter(Boolean));

  const matchedBonuses = snapshot.campaignBonuses.filter((bonus) => {
    if (isProvisionalCampaignBonus(bonus, snapshot.config.campaignProfile)) return false;
    const isKhariBonus = isKhariCrossingCampaignBonus(bonus);

    if (isGalaiGates && isKhariBonus) {
      return false;
    }

    if (isKhariCrossing && isKhariBonus) {
      return true;
    }

    if (guideId) {
      return bonus.zoneId === guideId || explicitBonusIds.has(bonus.id);
    }

    return explicitBonusIds.has(bonus.id) || zoneNames.has(normalizeZoneBonusName(bonus.zone_ru));
  });
  const uniqueBonuses = Array.from(new Map(matchedBonuses.map((bonus) => [bonus.id, bonus])).values());

  return uniqueBonuses
    .map((bonus) => ({ bonus, done: Boolean(progress[bonus.id]) }))
    .sort((left, right) => Number(left.done) - Number(right.done));
}

export function CurrentRunHub({
  snapshot,
  routeActs,
  guideView,
  sceneName,
  nowAct,
  currentRunElapsed,
  currentActElapsed,
  runHistory,
  timerStatus,
  nearestReminder,
  zoneRecognition,
  hasNoGuideForKnownZone,
  language,
  onOpenCurrentActRoute
}: CurrentRunHubProps) {
  const [zoneDetailsOpen, setZoneDetailsOpen] = useState(false);
  const guide = snapshot.currentGuideEntry;
  const names = snapshot.config.gameNamesLanguage;
  const leagueReward = getLeagueReward(snapshot.config.campaignProfile, snapshot.config.overlayVisibleSections.league, guide, snapshot.currentZone, language);
  const guideChecklist = guideView?.checklist ?? [];
  const currentActRouteZones = useMemo(
    () => routeActs.find((entry) => entry.act === nowAct)?.zones ?? [],
    [routeActs, nowAct]
  );
  const currentActRouteProgress = useMemo(
    () => getNowRouteProgress(currentActRouteZones, snapshot.config.visitedZones),
    [currentActRouteZones, snapshot.config.visitedZones]
  );
  const currentActRouteZone = currentActRouteProgress.currentIndex >= 0
    ? currentActRouteZones[currentActRouteProgress.currentIndex] ?? null
    : null;
  const currentActNextRouteZone = currentActRouteProgress.currentIndex >= 0
    ? currentActRouteZones.find((entry, index) => entry.status === 'pending' && index > currentActRouteProgress.currentIndex) ?? null
    : currentActRouteZones.find((entry) => entry.status === 'pending') ?? null;
  const activeXpStatus = getXpStatus(snapshot, language);
  const campaignXpStatus = getCampaignXpStatus(snapshot, language);
  const xpGap = campaignXpStatus?.penalty != null
    ? getCampaignXpGap(snapshot.config.currentLevel, snapshot.currentZone.areaLevel) : null;
  const xpScale = xpGap && snapshot.config.currentLevel !== null && snapshot.currentZone.areaLevel != null
    ? getNowXpScale(snapshot.config.currentLevel, snapshot.currentZone.areaLevel, xpGap) : null;
  const nearReminders = useMemo(() => {
    const level = snapshot.config.currentLevel;
    return nearestReminder && level !== null && nearestReminder.level >= level && nearestReminder.level - level <= 2
      ? [{ id: nearestReminder.id, level: nearestReminder.level }] : [];
  }, [nearestReminder?.id, nearestReminder?.level, snapshot.config.currentLevel]);
  const feedbackInput = useMemo(() => ({ xpGapStatus: null, upcomingOverlayReminders: nearReminders }), [nearReminders]);
  const feedback = useOverlayEventFeedback(snapshot, feedbackInput, !window.poe2Overlay);
  const actAccent = isLegacyInterludeAct(nowAct, snapshot.config.campaignProfile) ? 'legacy-interlude'
    : typeof nowAct === 'number' && nowAct >= 1 && nowAct <= getCampaignActCount(snapshot.config.campaignProfile) ? String(nowAct) : undefined;
  const ru = language === 'ru';
  const text = (r: string, e: string) => ru ? r : e;
  const localizedCurrentZoneBonuses = useMemo(
    () => getCurrentZoneCampaignBonuses(snapshot).map(({ bonus, done }) => ({
      bonus,
      bonusView: getCampaignBonusView(bonus, language, names),
      done
    })),
    [
      snapshot.currentGuideEntry,
      snapshot.currentZone.rawZoneName,
      snapshot.campaignBonuses,
      snapshot.config.campaignProfile,
      snapshot.config.campaignBonusProgress,
      language, names
    ]
  );
  const currentActMissedItems = useMemo(
    () => currentActRouteZones.flatMap((entry) => entry.missedItems.map((item) => ({
      id: `${entry.guide.id}:${item.id}`,
      text: translateDataText(item.text, language, names),
      zone: getCampaignZoneTitle(entry.guide, language, names)
    }))),
    [currentActRouteZones, language, names]
  );
  const currentZoneRequiredItems = useMemo(() => {
    const localizedChecklist = new Map(guideChecklist.map((item) => [item.id, item.text]));

    return (currentActRouteZone?.rewardItems ?? [])
      .filter((item) => item.displayState !== 'done' && item.displayState !== 'likely_done')
      .map((item) => ({
        id: item.id,
        text: localizedChecklist.get(item.id) ?? translateDataText(item.text, language, names)
      }));
  }, [currentActRouteZone, guideChecklist, language, names]);
  const progressTotal = currentActRouteProgress.total;
  const progressCurrent = currentActRouteProgress.currentCount;
  const progressPercent = currentActRouteProgress.percent;
  const progressRemaining = Math.max(0, progressTotal - progressCurrent);
  const nextZoneName = guideView?.nextZoneName
    ?? (currentActNextRouteZone ? getCampaignZoneTitle(currentActNextRouteZone.guide, language, names) : null);
  const pendingBonuses = useMemo(
    () => localizedCurrentZoneBonuses.filter(({ done }) => !done),
    [localizedCurrentZoneBonuses]
  );
  const attentionItems = useMemo<AttentionItem[]>(() => {
    const candidates: AttentionItem[] = [
      ...pendingBonuses.map(({ bonus, bonusView }) => ({
        id: `bonus:${bonus.id}`,
        text: bonusView?.displayTitle ?? bonus.title,
        meta: translate(language, 'companion.zoneHubBonusMeta'),
        tone: 'bonus' as const
      })),
      ...currentActMissedItems.map((item) => ({
        id: `missed:${item.id}`,
        text: item.text,
        meta: translate(language, 'companion.zoneHubMissedMeta', { zone: item.zone }),
        tone: 'danger' as const
      })),
      ...(activeXpStatus.variant === 'low' ? [{
        id: 'xp-low',
        text: activeXpStatus.longLabel,
        meta: translate(language, 'companion.zoneHubXpMeta', {
          current: snapshot.config.currentLevel ?? '?',
          recommended: guide?.recommended_level ?? '?'
        }),
        tone: 'xp' as const
      }] : []),
      ...currentZoneRequiredItems.map((item) => ({
        id: `required:${item.id}`,
        text: item.text,
        meta: translate(language, 'companion.zoneHubRequiredMeta'),
        tone: 'required' as const
      })),
      ...guideChecklist.slice(0, 2).map((item) => ({
        id: `checklist:${item.id}`,
        text: item.text,
        meta: translate(language, 'companion.zoneHubGuideTaskMeta'),
        tone: 'required' as const
      })),
      ...(guideView?.important ?? []).map((text, index) => ({
        id: `important:${index}:${text}`,
        text,
        meta: translate(language, 'companion.zoneHubImportantMeta'),
        tone: 'important' as const
      }))
    ];
    const seen = new Set<string>();

    return candidates.filter((item) => {
      const key = normalizeCommandText(item.text);
      if (!key || seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    }).slice(0, 3);
  }, [
    activeXpStatus.longLabel,
    activeXpStatus.variant,
    currentActMissedItems,
    currentZoneRequiredItems,
    guide?.recommended_level,
    guideChecklist,
    guideView?.important,
    language,
    pendingBonuses,
    snapshot.config.currentLevel
  ]);
  const paceSnapshot = useMemo(
    () => getRunPaceSnapshot({
      runHistory,
      campaignProfile: snapshot.config.campaignProfile,
      mixedCampaignProfiles: snapshot.config.runTimer.mixedCampaignProfiles,
      currentRunStartedAt: snapshot.config.runTimer.startedAt,
      zoneId: guide?.id ?? null,
      currentRunElapsedMs: currentRunElapsed,
      currentAct: nowAct,
      currentActElapsedMs: currentActElapsed,
      targetRunTimeMs: snapshot.config.runTimerSettings.targetRunTimeMs,
      timerStatus
    }),
    [
      currentActElapsed,
      currentRunElapsed,
      guide?.id,
      nowAct,
      runHistory,
      snapshot.config.campaignProfile,
      snapshot.config.runTimer.mixedCampaignProfiles,
      snapshot.config.runTimer.startedAt,
      snapshot.config.runTimerSettings.targetRunTimeMs,
      timerStatus
    ]
  );
  const paceView: PaceView = paceSnapshot.checkpointDeltaMs === null
    ? {
        label: timerStatus === 'not_started' || timerStatus === 'armed'
          ? translate(language, 'companion.zoneHubPaceWaiting')
          : translate(language, 'companion.zoneHubPaceNoHistory'),
        detail: timerStatus === 'not_started' || timerStatus === 'armed'
          ? translate(language, 'companion.zoneHubPaceWaitingHint')
          : translate(language, 'companion.zoneHubPaceNoHistoryHint'),
        tone: 'empty'
      }
    : paceSnapshot.tone === 'even'
      ? {
          label: translate(language, 'companion.zoneHubPaceEven'),
          detail: translate(language, 'companion.zoneHubPaceCheckpoint'),
          tone: 'even'
        }
      : paceSnapshot.checkpointDeltaMs < 0
        ? {
            label: translate(language, 'companion.zoneHubPaceAhead', {
              time: formatDuration(Math.abs(paceSnapshot.checkpointDeltaMs))
            }),
            detail: translate(language, 'companion.zoneHubPaceCheckpoint'),
            tone: 'ahead'
          }
        : {
            label: translate(language, 'companion.zoneHubPaceBehind', {
              time: formatDuration(paceSnapshot.checkpointDeltaMs)
            }),
            detail: translate(language, 'companion.zoneHubPaceCheckpoint'),
            tone: 'behind'
          };
  const routePositionLabel = progressTotal > 0
    ? (currentActRouteProgress.currentIndex >= 0
      ? translate(language, 'companion.zoneHubPosition', { current: currentActRouteProgress.currentIndex + 1, total: progressTotal })
      : `${progressCurrent}/${progressTotal}`)
    : translate(language, 'companion.zoneHubProgressUnknown');
  const runStatusLabel = formatRunStatus(timerStatus, language);

  return (
    <div className="companion-tab-layout companion-zone-polished-layout zone-run-hub-layout now-polish"
      data-act-accent={snapshot.config.overlayActColorsEnabled ? actAccent : undefined}
      data-now-fx={snapshot.config.overlayEffectsEnabled ? snapshot.config.visualFxIntensity : 'off'}>
      <section className="companion-block zone-command-center" aria-label={translate(language, 'companion.zoneHubCommandCenter')}>
        <div className="zone-command-header">
          <div className="zone-command-location">
            <div className="now-heading-meta">
              <p className="eyebrow">{formatActTitle(nowAct, language, snapshot.config.campaignProfile)}</p>
              <span className={`now-run-state is-${timerStatus}`}><UiIcon name={timerStatus === 'running' ? 'play' : timerStatus === 'paused' ? 'pause' : timerStatus === 'finished' ? 'flag' : 'timer'} />{runStatusLabel}</span>
            </div>
            <h2 key={guide?.id ?? sceneName} className="now-zone-title">{sceneName}</h2>
            <div className={`zone-health-row is-${zoneRecognition.tone}`}>
              <strong>{zoneRecognition.label}</strong>
              <span>{zoneRecognition.detail}</span>
            </div>
          </div>

          <div className="zone-command-clock now-event-surface">
            {feedback.record > 0 && <span key={`record-${feedback.record}`} className="now-event-glow is-record" aria-hidden="true" />}
            {feedback.record > 0 && <div className="now-event-label is-record" role="status"><UiIcon name="flag" />{text('Новый рекорд акта', 'New act record')}</div>}
            <span>{translate(language, 'companion.zoneHubRunTime')}</span>
            <strong>{formatDuration(currentRunElapsed)}</strong>
            <div className={`zone-command-pace is-${paceView.tone}`}>
              <b>{paceView.label}</b>
              <small>{paceView.detail}</small>
            </div>
          </div>
        </div>

        <div className="zone-command-progress">
          <div className="zone-command-progress-copy">
            <span>{translate(language, 'companion.zoneHubActProgress')}</span>
            <strong>{routePositionLabel}</strong>
          </div>
          <div
            className="now-route-segments"
            role="progressbar"
            aria-label={text('Посещённые или завершённые зоны', 'Visited or completed zones')}
            aria-valuemin={0}
            aria-valuemax={progressTotal || 1}
            aria-valuenow={progressTotal ? progressCurrent : undefined}
            aria-valuetext={progressTotal ? `${progressCurrent}/${progressTotal}` : text('Нет данных', 'No data')}
          >
            {currentActRouteProgress.segments.map((segment, index) => (
              <span key={segment.id} className={`now-route-segment is-${segment.status}${segment.counted ? ' is-counted' : ''}`}
                title={`${index + 1}. ${getCampaignZoneTitle(currentActRouteZones[index].guide, language, names)} — ${segment.status === 'current' ? text('Текущая', 'Current') : segment.status === 'missed' ? text('Пропущена награда', 'Missed reward') : segment.status === 'completed' ? text('Завершена', 'Completed') : segment.counted ? text('Посещена', 'Visited') : text('Не посещена', 'Not visited')}`}
                aria-hidden="true" />
            ))}
          </div>
          <div className="zone-command-progress-copy is-right">
            <span>{progressTotal > 0 ? `${Math.round(progressPercent)}% · ${progressCurrent}/${progressTotal}` : '—'}</span>
            <strong>
              {progressTotal > 0
                ? translate(language, 'companion.zoneHubRemaining', { count: progressRemaining })
                : zoneRecognition.sceneLabel}
            </strong>
          </div>
        </div>

        <div className="zone-command-pace-breakdown" aria-label={translate(language, 'companion.zoneHubPaceBreakdown')}>
          <article>
            <span className="now-card-heading"><UiIcon name="timer" />{translate(language, 'companion.zoneHubCurrentActPace')}</span>
            <strong>{currentActElapsed === null ? '—' : formatDuration(currentActElapsed)}</strong>
          </article>
          <article>
            <span className="now-card-heading"><UiIcon name="flag" />{translate(language, 'companion.zoneHubBestActPace')}</span>
            <strong>{paceSnapshot.bestActElapsedMs === null ? '—' : formatDuration(paceSnapshot.bestActElapsedMs)}</strong>
          </article>
          <article className={`is-${paceSnapshot.actDeltaMs === null ? 'empty' : paceSnapshot.actDeltaMs <= 0 ? 'ahead' : 'behind'}`}>
            <span className="now-card-heading"><UiIcon name="chart" />{translate(language, 'companion.zoneHubActDelta')}</span>
            <strong>{formatSignedPaceDuration(paceSnapshot.actDeltaMs)}</strong>
          </article>
          <article className={`zone-command-projection is-${paceSnapshot.targetDeltaMs === null ? paceSnapshot.tone : paceSnapshot.targetDeltaMs <= 0 ? 'ahead' : 'behind'}`}>
            <span className="now-card-heading"><UiIcon name="compass" />{translate(language, 'companion.zoneHubProjection')}</span>
            <strong>{paceSnapshot.projectedFinishMs === null ? '—' : formatDuration(paceSnapshot.projectedFinishMs)}</strong>
            <small>
              {snapshot.config.runTimerSettings.targetRunTimeMs === null
                ? translate(language, 'companion.zoneHubTargetNotSet')
                : translate(language, 'companion.zoneHubTargetCompare', {
                    target: formatDuration(snapshot.config.runTimerSettings.targetRunTimeMs),
                    delta: formatSignedPaceDuration(paceSnapshot.targetDeltaMs)
                  })}
            </small>
          </article>
        </div>

        <div className={`zone-command-grid${localizedCurrentZoneBonuses.length === 0 ? ' has-no-bonuses' : ''}`}>
          <article className={`zone-command-panel zone-command-bonuses${localizedCurrentZoneBonuses.length > 0 ? ' has-bonuses' : ' is-empty'}`}>
            <span className="now-card-heading"><UiIcon name="gift" />{translate(language, 'companion.zoneHubBonusesTitle')}{localizedCurrentZoneBonuses.length > 0 && <b className="now-bonus-count">{localizedCurrentZoneBonuses.filter(({ done }) => done).length}/{localizedCurrentZoneBonuses.length}</b>}</span>
            {feedback.bonus > 0 && <span key={`bonus-${feedback.bonus}`} className="now-event-glow is-bonus" aria-hidden="true" />}
            {feedback.bonus > 0 && <div className="now-event-label is-bonus" role="status"><UiIcon name="check" />{text('Постоянный бонус получен', 'Permanent bonus claimed')}</div>}
            {localizedCurrentZoneBonuses.length > 0 ? (
              <ul className="zone-command-bonus-list">
                {localizedCurrentZoneBonuses.map(({ bonus, bonusView, done }) => (
                  <li key={bonus.id} className={done ? 'is-done' : 'is-pending'}>
                    <span className="zone-command-bonus-state" aria-hidden="true">
                      <UiIcon name={done ? 'check' : 'circle'} className="ui-status-icon" />
                    </span>
                    <div>
                      <strong>{bonusView?.displayTitle ?? bonus.title}</strong>
                      <small>
                        {done
                          ? translate(language, 'companion.zoneHubBonusDone')
                          : translate(language, 'companion.zoneHubBonusPending')}
                        {' · '}
                        {bonusView?.displaySource ?? bonus.source}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="zone-command-bonus-empty">
                <UiIcon name="check" />
                <div><strong>{translate(language, 'companion.zoneHubBonusesEmpty')}</strong>
                <small>{translate(language, 'companion.zoneHubBonusesEmptyHint')}</small></div>
              </div>
            )}
          </article>

          <article className="zone-command-panel zone-command-attention">
            <div className="zone-command-panel-heading">
              <span className="now-card-heading"><UiIcon name="compass" />{translate(language, 'companion.zoneHubAttentionTitle')}</span>
            </div>
            {attentionItems.length > 0 ? (
              <ul>
                {attentionItems.map((item) => (
                  <li key={item.id} className={`is-${item.tone}`}>
                    <span aria-hidden="true"><UiIcon name={attentionIcons[item.tone]} /></span>
                    <div>
                      <strong>{item.text}</strong>
                      <small>{item.meta}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="zone-command-empty">
                <strong>{translate(language, 'companion.zoneHubAllClear')}</strong>
                <small>{translate(language, 'companion.zoneHubAttentionClear')}</small>
              </div>
            )}
          </article>

          <article className="zone-command-panel zone-command-route">
            <span className="now-card-heading"><UiIcon name="arrow-right" />{translate(language, 'companion.zoneHubRouteTitle')}</span>
            <div className="zone-command-route-flow">
              <strong>{sceneName}</strong>
              <UiIcon name="arrow-right" />
              <strong>{nextZoneName ?? translate(language, 'common.notAvailable')}</strong>
            </div>
            <small>{routePositionLabel}</small>
            <button type="button" className="button-secondary" onClick={onOpenCurrentActRoute}>
              {translate(language, 'companion.zoneHubOpenRoute')}
            </button>
          </article>

          <article className="zone-command-panel zone-command-upcoming">
            <span className="now-card-heading"><UiIcon name="bell" />{translate(language, 'companion.zoneHubUpcomingTitle')}</span>
            {nearestReminder && feedback.reminders[nearestReminder.id] > 0 && <span key={feedback.reminders[nearestReminder.id]} className="now-event-glow is-reminder" aria-hidden="true" />}
            <strong>
              {nearestReminder
                ? translateDataText(nearestReminder.title, language)
                : translate(language, 'companion.zoneHubNoReminderTitle')}
            </strong>
            <small>
              {nearestReminder
                ? translate(language, 'companion.zoneHubReminderAtLevel', { level: nearestReminder.level })
                : translate(language, 'companion.zoneHubNoReminder')}
            </small>
          </article>
          {leagueReward && (
            <article className="zone-command-panel league-reward-section">
              <LeagueRewardCard reward={leagueReward} language={language} />
            </article>
          )}
        </div>

        <section className="now-xp-panel now-event-surface" aria-label={text('Уровень и опыт', 'Level and experience')}>
          <div className="now-xp-heading">
            <span className="now-card-heading"><UiIcon name="chart" />{text('Уровень и опыт', 'Level and experience')}</span>
            <span className={`now-xp-recommendation is-${activeXpStatus.variant}`}>
              {guideView?.recommendedLevelLabel && <>{text('Рекомендация', 'Recommended')}: {guideView.recommendedLevelLabel} · </>}{activeXpStatus.longLabel}
            </span>
          </div>
          <div className="now-xp-metrics">
            <div><span>{text('Персонаж', 'Character')}</span><strong>{snapshot.config.currentLevel ?? '—'}</strong></div>
            <div><span>{text('Локация', 'Area')}</span><strong>{campaignXpStatus ? snapshot.currentZone.areaLevel ?? '—' : '—'}</strong></div>
            <div><span>{text('Без штрафа', 'No penalty range')}</span><strong>{xpGap ? `${xpGap.minimumAreaLevel}–${xpGap.maximumAreaLevel}` : '—'}</strong></div>
          </div>
          {xpScale && xpGap && <div className="now-xp-scale" role="img" aria-label={campaignXpStatus?.longLabel}>
            <div className="now-xp-track">
              <span className="now-xp-safe" style={{ left: `${xpScale.safeStart}%`, width: `${xpScale.safeEnd - xpScale.safeStart}%` }} />
              <span className="now-xp-marker is-character" style={{ left: `${xpScale.character}%` }} title={text('Уровень персонажа', 'Character level')} />
              <span className={`now-xp-marker is-area${xpGap.excess ? ' is-penalty' : ''}`} style={{ left: `${xpScale.area}%` }} title={text('Уровень области', 'Area level')} />
            </div>
            <div className="now-xp-scale-labels"><span>{xpScale.min}</span><span>{text('Безопасный диапазон', 'Safe range')} · ±{xpGap.threshold}</span><span>{xpScale.max}</span></div>
            <div className="now-xp-legend"><span><i className="is-character" />{text('Персонаж', 'Character')}</span><span><i className={`is-area${xpGap.excess ? ' is-penalty' : ''}`} />{text('Локация', 'Area')}</span></div>
          </div>}
          {campaignXpStatus && <div className={`now-xp-result is-${campaignXpStatus.penalty === null ? 'unknown' : campaignXpStatus.penalty ? 'penalty' : 'safe'}`} title={campaignXpStatus.longLabel}>
            <UiIcon name={campaignXpStatus.penalty === true ? 'alert-triangle' : campaignXpStatus.penalty === false ? 'check' : 'circle'} />
            <span>{campaignXpStatus.penalty === null ? text('XP: недостаточно данных для расчёта', 'XP: insufficient data') : campaignXpStatus.shortLabel}</span>
            {campaignXpStatus.penalty === null && <span className="now-xp-help" tabIndex={0} aria-label={campaignXpStatus.longLabel} title={campaignXpStatus.longLabel}>?</span>}
          </div>}
          {feedback.xp > 0 && campaignXpStatus?.penalty && <span key={feedback.xp} className="now-event-glow is-xp" aria-hidden="true" />}
        </section>
      </section>

      <details
        className={`companion-block zone-detail-drawer settings-select${zoneDetailsOpen ? ' is-open' : ''}`}
        onToggle={(event) => setZoneDetailsOpen(event.currentTarget.open)}
      >
        <summary aria-expanded={zoneDetailsOpen}>
          <span className="zone-detail-summary-copy">
            <UiIcon name="menu" className="zone-detail-summary-icon" />
            <span>
              <strong>{translate(language, 'companion.zoneHubDetailsSummary')}</strong>
              <small>{translate(language, 'companion.zoneHubDetailsHint')}</small>
            </span>
          </span>
          <span className="settings-select-chevron" aria-hidden="true">
            <UiIcon name="chevron-down" />
          </span>
        </summary>

        <div className="zone-detail-drawer-body">
          <div className={`zone-detail-primary-grid${localizedCurrentZoneBonuses.length || guideView?.rewards.length ? ' has-rewards' : ''}`}>
            <section className="companion-block zone-task-card zone-task-primary zone-detail-card is-tasks">
              <div className="zone-section-heading">
                <h3 className="now-card-heading"><UiIcon name="compass" />{translate(language, 'overlay.inThisZone')}</h3>
                {guideChecklist.length > 0 && <span className="zone-detail-count">{guideChecklist.length}</span>}
              </div>
              {guideChecklist.length > 0 ? (
                <ul className="checklist-list companion-checklist-list zone-checklist-list">
                  {guideChecklist.map((item) => (
                    <li key={item.id} className={`checklist-item${getGuideUpdateClassName(item.text)}`}>
                      <UiIcon name={item.type === 'boss' ? 'swords' : ['permanent_reward', 'passive', 'resistance', 'spirit', 'life', 'mana'].includes(item.type) ? 'diamond' : item.type === 'reward' || item.type === 'currency' || item.type === 'crafting' ? 'gift' : 'compass'} className="now-checklist-icon" />
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="helper-text">
                  {hasNoGuideForKnownZone ? zoneRecognition.noGuideText : translate(language, 'overlay.emptyZoneNotes')}
                </p>
              )}
            </section>

            {(localizedCurrentZoneBonuses.length > 0 || (guideView?.rewards.length ?? 0) > 0) && (
              <div className="zone-detail-reward-stack">
                {localizedCurrentZoneBonuses.length > 0 && (
                  <section className="companion-block zone-bonuses-card zone-task-card zone-detail-card is-bonus">
                    <div className="zone-section-heading">
                      <h3 className="now-card-heading"><UiIcon name="diamond" />{translate(language, 'overlay.zoneBonuses')}</h3>
                      <span className="zone-detail-count">{localizedCurrentZoneBonuses.filter(({ done }) => done).length}/{localizedCurrentZoneBonuses.length}</span>
                    </div>
                    <div className="zone-detail-bonus-progress" role="progressbar"
                      aria-label={translate(language, 'overlay.zoneBonuses')}
                      aria-valuemin={0} aria-valuemax={localizedCurrentZoneBonuses.length}
                      aria-valuenow={localizedCurrentZoneBonuses.filter(({ done }) => done).length}>
                      {localizedCurrentZoneBonuses.map(({ bonus, done }) => <span key={bonus.id} className={done ? 'is-done' : ''} />)}
                    </div>
                    <ul className="details-list zone-bonus-details-list zone-detail-bonus-list">
                      {localizedCurrentZoneBonuses.map(({ bonus, bonusView, done }) => (
                        <li key={bonus.id} className={`bonus-line ${done ? 'is-done' : 'is-pending'}`}>
                          <span className="zone-detail-bonus-marker" aria-hidden="true"><UiIcon name={done ? 'check' : 'circle'} /></span>
                          <div className="zone-detail-bonus-copy">
                            <strong>{bonusView?.displayTitle ?? bonus.title}</strong>
                            <small>{translate(language, done ? 'companion.zoneHubBonusDone' : 'companion.zoneHubBonusPending')}</small>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {renderStringSection(translate(language, 'companion.take'), guideView?.rewards ?? [], 'gift', 'reward')}
              </div>
            )}
          </div>

          <div className="zone-detail-advice-grid">
            {renderStringSection(translate(language, 'common.important'), guideView?.important ?? [], 'alert-triangle', 'important')}
            {renderStringSection(translate(language, 'common.bossTips'), guideView?.bossTips ?? [], 'swords', 'boss')}
            {renderStringSection(translate(language, 'common.xpNotes'), guideView?.xpNotes ?? [], 'chart', 'xp')}
            {renderStringSection(translate(language, 'common.craftingTips'), guideView?.craftingTips ?? [], 'settings', 'craft')}
            {renderStringSection(translate(language, 'common.after'), guideView?.after ?? [], 'arrow-right', 'navigation')}
            {renderStringSection(translate(language, 'common.skip'), guideView?.skip ?? [], 'skip-forward', 'skip')}
            {renderDetails(guideView?.details ?? guide?.details, language, names, [
              ...guideChecklist.map(({ text }) => text), ...(guideView?.rewards ?? []), ...(guideView?.important ?? []),
              ...(guideView?.bossTips ?? []), ...(guideView?.xpNotes ?? []), ...(guideView?.craftingTips ?? []),
              ...(guideView?.after ?? []), ...(guideView?.skip ?? [])
            ])}
          </div>
        </div>
      </details>
    </div>
  );
}

function getCampaignZoneTitle(guide: GuideEntry, language: AppLanguage, names?: GameNamesLanguage): string {
  return getGuideView(guide, language, names)?.zoneName
    ?? (language === 'en' ? guide.zone_en : guide.zone_ru)
    ?? (language === 'en' ? guide.zone_ru : guide.zone_en);
}
