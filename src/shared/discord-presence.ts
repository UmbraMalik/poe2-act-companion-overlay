import type { AppConfig, CampaignBonusDefinition, CurrentZoneState, ZoneSource } from './types';
import { getEndgameT15Act, isCampaignBonusInProfile, isLegacyInterludeAct } from './campaign-profile';
import { formatDuration } from './timers';

export const DISCORD_APPLICATION_ID = '1579205921307885729';
export const DISCORD_IMAGE_KEY = 'poe2act-discord-icon';
export const DISCORD_RELEASE_URL = 'https://github.com/UmbraMalik/poe2-act-companion-overlay/releases/';

export interface DiscordPresenceSettings {
  enabled: boolean;
  showLocation: boolean;
  showLevel: boolean;
  showBonuses: boolean;
  showTimer: boolean;
  showDownload: boolean;
  showCompletion: boolean;
}
export type DiscordPresenceStatus = 'disabled' | 'connecting' | 'waiting' | 'connected' | 'error';
export const DEFAULT_DISCORD_PRESENCE: DiscordPresenceSettings = {
  enabled: false, showLocation: true, showLevel: true, showBonuses: true, showTimer: true, showDownload: true, showCompletion: true
};

export function normalizeDiscordPresence(value: unknown, fallback = DEFAULT_DISCORD_PRESENCE): DiscordPresenceSettings {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const result = { ...fallback };
  for (const key of Object.keys(DEFAULT_DISCORD_PRESENCE) as (keyof DiscordPresenceSettings)[]) {
    const item = input[key];
    if (typeof item === 'boolean') result[key] = item;
  }
  return result;
}

export interface DiscordActivity {
  type: 0;
  details: string;
  state?: string;
  timestamps?: { start: number };
  assets: { large_image: string; large_text: string };
  buttons?: { label: string; url: string }[];
  instance: false;
}

type PresenceConfig = Pick<AppConfig, 'discordPresence' | 'appLanguage' | 'campaignProfile' | 'currentLevel' | 'campaignBonusProgress' | 'runTimer'>;

/** Only publish authored zone names, never raw log lines, character names or paths. */
export function buildDiscordActivity(config: PresenceConfig, zone: CurrentZoneState, source: ZoneSource,
  bonuses: readonly CampaignBonusDefinition[]): DiscordActivity | null {
  const options = config.discordPresence;
  if (!options.enabled || source === 'simulation') return null;
  const ru = config.appLanguage === 'ru';
  const timer = config.runTimer;
  const active = timer.status === 'running' || timer.status === 'paused';
  const live = source === 'log' && (zone.sceneKind === 'gameplay' || zone.sceneKind === 'town');
  const finished = timer.status === 'finished';
  let details = ru ? 'Подготовка к забегу' : 'Preparing for a run';
  if (finished) details = options.showCompletion && timer.finishReason === 'endgame_t15'
    ? (ru ? 'Забег завершён · T15' : 'Run completed · T15')
    : (ru ? 'Забег остановлен' : 'Run ended');
  else if (timer.status === 'paused') details = ru ? 'Забег на паузе' : 'Run paused';
  else if (active || live) details = ru ? 'Прохождение кампании' : 'Campaign progression';
  if (!finished && timer.status !== 'paused' && live && options.showLocation && zone.actHint === getEndgameT15Act(config.campaignProfile)) {
    details = ru ? 'Эндгейм' : 'Endgame';
  } else if (!finished && timer.status !== 'paused' && live && options.showLocation && zone.guide) {
    const act = zone.guide.act;
    const stage = isLegacyInterludeAct(act, config.campaignProfile) ? (ru ? 'Интерлюдия' : 'Interlude') : `${ru ? 'Акт' : 'Act'} ${act}`;
    details = `${stage} — ${ru ? zone.guide.zone_ru : zone.guide.zone_en || zone.guide.zone_ru}`;
  }
  const state: string[] = [];
  if (active || live || finished) {
    if (options.showLevel && config.currentLevel !== null) state.push(`${ru ? 'Уровень' : 'Level'} ${config.currentLevel}`);
    if (options.showBonuses) {
      const eligible = bonuses.filter(bonus => isCampaignBonusInProfile(bonus, config.campaignProfile));
      if (eligible.length) state.push(`${ru ? 'Бонусы' : 'Bonuses'} ${eligible.filter(b => config.campaignBonusProgress[b.id]?.state === 'done').length}/${eligible.length}`);
    }
  }
  const activity: DiscordActivity = {
    type: 0, details: [...details].slice(0, 128).join(''),
    assets: { large_image: DISCORD_IMAGE_KEY, large_text: 'POE2 Act Companion Overlay' }, instance: false
  };
  if (options.showTimer) {
    if (timer.status === 'running' && timer.resumedAt !== null) {
      activity.timestamps = { start: Math.max(0, Math.floor((timer.resumedAt - timer.elapsedMs) / 1000)) };
    } else if (timer.status === 'paused' || finished) state.push(formatDuration(timer.elapsedMs));
  }
  if (state.length) activity.state = [...state.join(' · ')].slice(0, 128).join('');
  if (options.showDownload) activity.buttons = [{ label: ru ? 'Скачать оверлей' : 'Download Overlay', url: DISCORD_RELEASE_URL }];
  return activity;
}
