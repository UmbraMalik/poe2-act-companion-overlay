import townScenes from '../data/town-scenes.json';
import { getEndgameT15Act } from '../shared/campaign-profile';
import type { CampaignProfile, GuideEntry } from '../shared/types';

const TOWN_ZONE_HINTS = ['encampment', 'camp', 'town', 'hideout', 'лагерь', 'город', 'убежище'];

const NON_GAMEPLAY_SCENES = new Set([
  '(null)',
  '(unknown)',
  'null',
  'unknown',
  'акт 1',
  'акт 2',
  'акт 3',
  'акт 4',
  'акт 5',
  'акт 6',
  'логин',
  'login',
  'меню',
  'menu'
]);

const LOGIN_SCENE_HINTS = [
  'логин',
  'login',
  'меню',
  'menu',
  'character select',
  'character selection',
  'select character',
  'screen login',
  'login screen'
];

const PENDING_AREA_ID_HOLD_SCENES = new Set([
  '(null)',
  '(unknown)',
  'null',
  'unknown',
  'act 1',
  'act 2',
  'act 3',
  'act 4',
  'act 5',
  'act 6',
  'акт 1',
  'акт 2',
  'акт 3',
  'акт 4',
  'акт 5',
  'акт 6',
  'interlude',
  'интерлюдия'
]);

const TOWN_ACT_HINTS = new Map<string, number>([
  ['kingsmarch', 4],
  ['кингсмарк', 4],
  ['кингсмарш', 4],
  ['укрытие', 5],
  ['the hideaway', 5],
  ['g5_town', 5],
  ['уцелевшее', 6],
  ['all that remains', 6],
  ['g6_town', 6],
  // Explicitly endgame (not Act 6) in either campaign profile.
  ['g_endgame_town', -1],
  ['убежище в зиккурате', -1],
  ['ziggurat refuge', -1],
  ['the ziggurat refuge', -1],
  ['endgame town', -1]
]);

const TOWN_SCENES = new Set(
  (Array.isArray(townScenes) ? townScenes : [])
    .map((entry) => normalizeSceneText(String(entry ?? '')))
    .filter(Boolean)
);

export function normalizeSceneText(input: unknown): string {
  return String(input ?? '')
    .toLowerCase()
    .replace(/\u0451/g, 'е')
    .trim();
}

export function inferActHintFromInternalAreaId(
  areaId: unknown,
  profile: CampaignProfile = 'release-1.0'
): number | null {
  const normalized = normalizeSceneText(areaId).replace(/^c_/, '');

  if (normalized === 'g_endgame_town') {
    return getEndgameT15Act(profile);
  }

  if (/^g1(?:_|$)/.test(normalized)) {
    return 1;
  }

  if (/^g2(?:_|$)/.test(normalized)) {
    return 2;
  }

  if (/^g3(?:_|$)/.test(normalized)) {
    return 3;
  }

  if (/^g4(?:_|$)/.test(normalized)) {
    return 4;
  }

  if (/^g5(?:_|$)/.test(normalized)) return 5;
  if (/^g6(?:_|$)/.test(normalized) && profile === 'release-1.0') return 6;

  return null;
}

export function isUnknownOrNullScene(rawSceneSource: unknown): boolean {
  const normalized = normalizeSceneText(rawSceneSource);
  return normalized === '(null)' || normalized === '(unknown)' || normalized === 'null' || normalized === 'unknown';
}

export function isActLabelScene(rawSceneSource: unknown): boolean {
  const normalized = normalizeSceneText(rawSceneSource);
  return /^акт\s+\d+$/.test(normalized) || /^act\s+\d+$/.test(normalized);
}

export function isLoginLikeScene(rawSceneSource: unknown): boolean {
  const normalized = normalizeSceneText(rawSceneSource);
  return Boolean(normalized) && LOGIN_SCENE_HINTS.some((hint) => normalized.includes(hint));
}

export function inferActHintFromTownScene(
  rawSceneSource: unknown,
  profile: CampaignProfile = 'release-1.0'
): number | null {
  const hint = TOWN_ACT_HINTS.get(normalizeSceneText(rawSceneSource));
  return hint === -1 ? getEndgameT15Act(profile) : hint ?? null;
}

/** An area-id act hint takes precedence over a reused town name. */
export function resolveTownActContext(
  rawSceneSource: unknown,
  candidate: GuideEntry | null,
  explicitActHint: number | null,
  profile: CampaignProfile
): { guide: GuideEntry | null; actHint: number | null } {
  const guide = candidate && (explicitActHint === null || candidate.act === explicitActHint) ? candidate : null;
  const actHint = explicitActHint ?? (typeof guide?.act === 'number' ? guide.act : null) ?? inferActHintFromTownScene(rawSceneSource, profile);
  return { guide, actHint };
}

export function isTownSceneWithGuide(rawSceneSource: unknown, guide: GuideEntry | null | undefined): boolean {
  const normalized = normalizeSceneText(rawSceneSource);

  if (!normalized) {
    return false;
  }

  if (TOWN_SCENES.has(normalized)) {
    return true;
  }

  if (guide) {
    return false;
  }

  return TOWN_ZONE_HINTS.some((hint) => normalized.includes(hint));
}

export function isValidGameplaySceneSource(
  rawSceneSource: unknown,
  guide: GuideEntry | null | undefined
): boolean {
  const normalized = normalizeSceneText(rawSceneSource);

  if (!normalized) {
    return false;
  }

  if (isTownSceneWithGuide(rawSceneSource, guide)) {
    return false;
  }

  if (guide) {
    return true;
  }

  if (NON_GAMEPLAY_SCENES.has(normalized)) {
    return false;
  }

  if (isActLabelScene(rawSceneSource) || isLoginLikeScene(rawSceneSource)) {
    return false;
  }

  return true;
}

export function shouldKeepPendingZoneAreaId(zoneName: unknown): boolean {
  return PENDING_AREA_ID_HOLD_SCENES.has(normalizeSceneText(zoneName));
}
