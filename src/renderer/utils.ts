import type { GameNamesLanguage } from '../shared/types';
import type { AppLanguage, AppSnapshot, CampaignProfile, GuideEntry } from '../shared/types';
import { getGuideView, translateDataText } from '../i18n/data';
import { translate } from '../i18n/translations';
import { formatCampaignActLabel } from '../i18n/campaign-labels';
import { RELEASE_CAMPAIGN_PROFILE } from '../shared/campaign-profile';

export { formatDuration } from '../shared/timers';

export type LevelState = 'ok' | 'low' | 'unknown';

type LevelStateSnapshot = Pick<AppSnapshot, 'currentGuideEntry' | 'currentZone'> & { config: Pick<AppSnapshot['config'], 'appLanguage' | 'currentLevel'> };

function getRecommendedMinLevel(
  recommendedLevel: number | null | undefined
): number | null {
  return typeof recommendedLevel === 'number' ? recommendedLevel : null;
}

export function getLevelState(snapshot: LevelStateSnapshot | null): {
  state: LevelState;
  label: string;
} {
  const language = snapshot?.config.appLanguage === 'en' ? 'en' : 'ru';

  if (!snapshot) {
    return {
      state: 'unknown',
      label: translate(language, 'states.unknown')
    };
  }

  const currentLevel = snapshot.config.currentLevel;
  const recommendedMinLevel = getRecommendedMinLevel(
    snapshot.currentGuideEntry?.recommended_level ?? snapshot.currentZone.guide?.recommended_level
  );

  if (currentLevel === null || recommendedMinLevel === null) {
    return {
      state: 'unknown',
      label: translate(language, 'states.unknown')
    };
  }

  if (currentLevel < recommendedMinLevel) {
    return {
      state: 'low',
      label: translate(language, 'states.lowLevel')
    };
  }

  return {
    state: 'ok',
    label: translate(language, 'states.ok')
  };
}

export function formatZoneOption(entry: GuideEntry, language: AppLanguage, profile: CampaignProfile = RELEASE_CAMPAIGN_PROFILE, names?: GameNamesLanguage): string {
  const guideView = getGuideView(entry, language, names);
  const zoneName = guideView?.zoneName ?? entry.zone_ru;
  return `${formatCampaignActLabel(entry.act, language, profile)} · ${zoneName}`;
}

export function formatFileSize(size: number | null): string {
  if (size === null) {
    return '—';
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(
  timestamp: string | null,
  language: AppLanguage = 'ru'
): string {
  if (!timestamp) {
    return translate(language, 'common.notAvailable');
  }

  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime())
    ? timestamp
    : parsed.toLocaleString(language === 'en' ? 'en-US' : 'ru-RU');
}

export type ReleaseNoteItem = {
  text: string;
  kind: 'heading' | 'item' | 'text';
};

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCharCode(parseInt(code, 16)));
}

function normalizeReleaseNotesText(body: unknown): string {
  const raw = Array.isArray(body) ? body.join('\n') : String(body ?? '');

  return decodeHtmlEntities(
    raw
      .replace(/\r/g, '')
      .replace(/<br\s*\/?\s*>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<p[^>]*>/gi, '')
      .replace(/<\/li>/gi, '\n')
      .replace(/<li[^>]*>/gi, '— ')
      .replace(/<\/?(?:ul|ol)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  );
}

export function getReleaseNoteItems(body: unknown): ReleaseNoteItem[] {
  return normalizeReleaseNotesText(body)
    .split(/\n+/)
    .map((line) =>
      line
        .trim()
        .replace(/^#{1,6}\s*/, '')
        .replace(/^\s*[•*]\s+/, '— ')
        .replace(/^\s*[-–]\s+/, '— ')
        .replace(/\s+/g, ' ')
    )
    .filter(Boolean)
    .map((line) => {
      if (/^[^—].+:$/.test(line)) {
        return { text: line, kind: 'heading' };
      }

      if (/^—\s*/.test(line)) {
        return { text: line.replace(/^—\s*/, ''), kind: 'item' };
      }

      return { text: line, kind: 'text' };
    });
}

export function formatGuideLabel(
  guide: GuideEntry | null | undefined,
  language: AppLanguage,
  profile: CampaignProfile = RELEASE_CAMPAIGN_PROFILE,
  names?: GameNamesLanguage
): string {
  if (!guide) {
    return translate(language, 'common.notAvailable');
  }

  return formatZoneOption(guide, language, profile, names);
}

export function formatRecommendedLevelLabel(
  guide: GuideEntry | null | undefined,
  language: AppLanguage,
  names?: GameNamesLanguage
): string {
  if (!guide) {
    return translate(language, 'common.notAvailable');
  }

  return translateDataText(guide.recommended_level_label, language, names);
}
