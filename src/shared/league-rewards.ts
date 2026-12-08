import data from '../data/league-mechanic-rewards.json';
import type { AppLanguage, CampaignProfile, CurrentZoneState, GuideEntry } from './types';

export interface LeagueReward {
  zoneId: string;
  category: string;
  en: string;
  ru: string;
  rawZoneNames?: string[];
}

export interface LeagueRewardContent {
  text: string;
  category: string;
  source: string;
  publishedAt: string;
  profile: CampaignProfile;
  isFallback: boolean;
}

const normalize = (value: string | null) => (value ?? '').trim().toLowerCase().replace(/ё/g, 'е');

// Seasonal rewards never enter permanent bonuses, route completion, or auto-completion.
export function getLeagueReward(
  profile: CampaignProfile,
  enabled: boolean,
  guide: Pick<GuideEntry, 'id'> | null,
  zone: Pick<CurrentZoneState, 'sceneKind' | 'rawZoneName'>,
  language: AppLanguage
): LeagueRewardContent | null {
  if (!enabled || !guide || zone.sceneKind !== 'gameplay') return null;
  // Until 1.0 rewards are published, reuse the 0.5 table in the release profile.
  // A dedicated 1.0 table takes priority as soon as it is added.
  const campaign = data.campaigns.find((entry) => entry.profile === profile)
    ?? (profile === 'release-1.0' ? data.campaigns.find((entry) => entry.profile === 'legacy-0.5') : undefined);
  const reward: LeagueReward | undefined = campaign?.rewards.find((entry) => entry.zoneId === guide.id);
  if (!campaign || !reward) return null;
  // Utzaal and Aggorat share a route card. Only show the reward in Utzaal.
  if (reward.rawZoneNames && !reward.rawZoneNames.some((name) => normalize(name) === normalize(zone.rawZoneName))) return null;
  return { text: reward[language], category: reward.category, source: campaign.source, publishedAt: campaign.publishedAt, profile: campaign.profile as CampaignProfile, isFallback: campaign.profile !== profile };
}
