import type { CampaignBonusDefinition, CampaignProfile, GuideEntry } from './types';

export const LEGACY_CAMPAIGN_PROFILE: CampaignProfile = 'legacy-0.5';
export const RELEASE_CAMPAIGN_PROFILE: CampaignProfile = 'release-1.0';

export function normalizeCampaignProfile(value: unknown): CampaignProfile {
  return value === RELEASE_CAMPAIGN_PROFILE ? RELEASE_CAMPAIGN_PROFILE : LEGACY_CAMPAIGN_PROFILE;
}

export function getCampaignActCount(profile: CampaignProfile): number {
  // The legacy Interludes occupy split/act 5 in historical data.
  return profile === RELEASE_CAMPAIGN_PROFILE ? 6 : 5;
}

export function getEndgameT15Act(profile: CampaignProfile): number {
  return getCampaignActCount(profile) + 1;
}

export function isCampaignAct(act: unknown, profile: CampaignProfile): act is number {
  return typeof act === 'number' && Number.isInteger(act) && act >= 1 && act <= getCampaignActCount(profile);
}

export function isCampaignStage(act: unknown, profile: CampaignProfile): act is number {
  return isCampaignAct(act, profile) || act === getEndgameT15Act(profile);
}

export function countRecordedCampaignActs(splits: readonly { act: number }[], profile: CampaignProfile): number {
  return new Set(splits.filter(split => isCampaignAct(split.act, profile)).map(split => split.act)).size;
}

export function isGuideInCampaign(guide: Pick<GuideEntry, 'act' | 'campaignProfiles'>, profile: CampaignProfile): boolean {
  // Act 5 entries in the 0.6.1 dataset represent the OLD interludes,
  // never Act 5 of the new campaign. They must not leak into the 1.0 route.
  if (guide.act === 'interlude' && profile === RELEASE_CAMPAIGN_PROFILE) return false;
  if (typeof guide.act === 'number' && !isCampaignAct(guide.act, profile)) return false;
  if (guide.campaignProfiles?.length) {
    return guide.campaignProfiles.includes(profile);
  }
  return profile === LEGACY_CAMPAIGN_PROFILE ||
    (typeof guide.act === 'number' && guide.act >= 1 && guide.act <= 4);
}

export function isLegacyInterludeAct(act: number | 'interlude' | null, profile: CampaignProfile): boolean {
  return profile === LEGACY_CAMPAIGN_PROFILE && (act === 5 || act === 'interlude');
}

export function isProvisionalCampaignBonus(
  bonus: Pick<CampaignBonusDefinition, 'act' | 'releaseActs56Preview'>,
  profile: CampaignProfile
): boolean {
  return profile === RELEASE_CAMPAIGN_PROFILE && bonus.act === 5 && bonus.releaseActs56Preview === true;
}

/** Untagged Act 5 bonuses remain legacy-only unless explicitly listed as a release preview. */
export function isCampaignBonusInProfile(
  bonus: Pick<CampaignBonusDefinition, 'act' | 'campaignProfiles' | 'releaseActs56Preview'>,
  profile: CampaignProfile
): boolean {
  if (bonus.act === 'interlude' && profile === RELEASE_CAMPAIGN_PROFILE) return false;
  if (typeof bonus.act === 'number' && !isCampaignAct(bonus.act, profile)) return false;
  if (bonus.campaignProfiles?.length) {
    return bonus.campaignProfiles.includes(profile);
  }
  return isProvisionalCampaignBonus(bonus, profile) || profile === LEGACY_CAMPAIGN_PROFILE ||
    (typeof bonus.act === 'number' && bonus.act >= 1 && bonus.act <= 4);
}

/** Do not apply historical zone/reward rules to unverified release content. */
export function isCampaignBonusAutoTrackable(
  bonus: Pick<CampaignBonusDefinition, 'act' | 'campaignProfiles' | 'releaseActs56Preview'>,
  profile: CampaignProfile
): boolean {
  return isCampaignBonusInProfile(bonus, profile) && !isProvisionalCampaignBonus(bonus, profile);
}
