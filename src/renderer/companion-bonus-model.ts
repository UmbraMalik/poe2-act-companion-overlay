import { getCampaignBonusGroupKey } from '../i18n/campaign-labels';
import { getCampaignActCount, isCampaignBonusInProfile, isProvisionalCampaignBonus } from '../shared/campaign-profile';
import { getCampaignBonusChoiceOptions, getSelectedCampaignBonusChoice, getCampaignBonusTotals } from '../shared/campaign-bonus-choice';
import type { CampaignBonusDefinition, CampaignBonusProgress, CampaignProfile, ZoneAct } from '../shared/types';

export const ANCIENT_VOWS_ID = 'act2_valley_titans_ancient_vows_choice';
export type BonusFilter = 'all' | 'pending' | 'done' | 'attention' | 'review' | 'choice';

export function buildCompanionBonusModel(
  definitions: readonly CampaignBonusDefinition[], progress: Record<string, CampaignBonusProgress>,
  profile: CampaignProfile, visitedIds: ReadonlySet<string>, currentId: string | null
) {
  const bonuses = definitions.filter((bonus) => isCampaignBonusInProfile(bonus, profile));
  const keys = [...new Set(Array.from({ length: getCampaignActCount(profile) }, (_, index) =>
    getCampaignBonusGroupKey(index + 1, profile)))];
  const rows = bonuses.map((bonus) => {
    const mark = progress[bonus.id];
    const done = mark?.state === 'done';
    const choices = getCampaignBonusChoiceOptions(bonus);
    const selected = getSelectedCampaignBonusChoice(bonus, mark);
    const choicePending = done && choices.length > 0 && !selected;
    const needsReview = !isProvisionalCampaignBonus(bonus, profile) && !done && Boolean(bonus.zoneId && bonus.zoneId !== currentId && visitedIds.has(bonus.zoneId));
    return { bonus, mark, done, choices, selected, choicePending, needsReview, group: getCampaignBonusGroupKey(bonus.act, profile) };
  });
  for (const row of rows) if (!keys.includes(row.group)) keys.push(row.group);
  const groups = keys.map((key) => {
    const items = rows.filter((row) => row.group === key);
    return { key, act: (key === 'interlude' ? 'interlude' : key === '5-6' ? 5 : Number(key)) as ZoneAct, items, done: items.filter((row) => row.done).length };
  });
  const totals = getCampaignBonusTotals(bonuses, progress);
  const knownTarget = (type: 'weapon_set_passive_points' | 'spirit') => bonuses.reduce((sum, bonus) =>
    sum + (bonus.reward.type === type && getCampaignBonusChoiceOptions(bonus).length === 0 && bonus.category !== 'choice' ? bonus.reward.value : 0) + (bonus.sharedRewards ?? []).filter(reward => reward.type === type).reduce((total, reward) => total + reward.value, 0), 0);
  return { groups, rows, totals, passiveTarget: knownTarget('weapon_set_passive_points'), spiritTarget: knownTarget('spirit'),
    charmSlots: totals.charmSlots,
    reviewCount: rows.filter((row) => row.needsReview).length, choiceCount: rows.filter((row) => row.choicePending).length };
}

export function matchesBonusFilter(row: ReturnType<typeof buildCompanionBonusModel>['rows'][number], filter: BonusFilter): boolean {
  return filter === 'all' || (filter === 'done' && row.done) || (filter === 'pending' && !row.done) ||
    (filter === 'attention' && (row.needsReview || row.choicePending)) ||
    (filter === 'review' && row.needsReview) || (filter === 'choice' && row.choicePending);
}

// Recap uses the same saved bonus marks and choice validation as the Bonuses tab.
// A missing mark is not evidence that a reward was skipped.
export function buildRunRecapBonusModel(
  definitions: readonly CampaignBonusDefinition[], progress: Record<string, CampaignBonusProgress>,
  profile: CampaignProfile
) {
  const { rows } = buildCompanionBonusModel(definitions, progress, profile, new Set<string>(), null);
  return {
    marked: rows.filter((row) => row.done && !row.choicePending),
    review: rows.filter((row) => !row.done || row.choicePending)
  };
}
