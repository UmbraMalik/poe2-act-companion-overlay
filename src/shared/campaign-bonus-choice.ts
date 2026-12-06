import type { CampaignBonusDefinition, CampaignBonusProgress, CampaignBonusReward, CampaignBonusesDataFile } from './types';
import bonusData from '../data/campaign-bonuses.json';
const DATA_CHOICES = new Map((bonusData as CampaignBonusesDataFile).bonuses.filter(b => b.choices?.length).map(b => [b.id, b.choices!]));

// Permanent Qimah pillar choices. Never assume one reward when only completion is known.
export const QIMAH_BONUS_ID = 'int2_kima_pillar_choice';

export const QIMAH_CHOICE_OPTIONS = [
  { value: 'attributes', ru: '+5 ко всем характеристикам', en: '+5 to all Attributes' },
  { value: 'cooldown', ru: '+12% к скорости восстановления перезарядки', en: '+12% Cooldown Recovery Rate' },
  { value: 'presence', ru: '+20% к области присутствия', en: '+20% Presence Area of Effect' },
  { value: 'defences', ru: '+15% к глобальной защите', en: '+15% Global Defences' },
  { value: 'movement', ru: '+3% к скорости передвижения', en: '+3% Movement Speed' },
  { value: 'resistances', ru: '+5% ко всем стихийным сопротивлениям', en: '+5% to all Elemental Resistances' },
  { value: 'experience', ru: '+5% к опыту (со штрафами)', en: '+5% Experience (with downsides)' }
] as const;

export function isQimahChoice(value: unknown): value is typeof QIMAH_CHOICE_OPTIONS[number]['value'] {
  return QIMAH_CHOICE_OPTIONS.some((option) => option.value === value);
}

/** Contribution to each elemental resistance from the selected permanent Qimah boon. */
export function getQimahResistanceContribution(progress: { selectedChoice?: string } | null | undefined): number {
  return progress?.selectedChoice === 'resistances' ? 5 : 0;
}


export interface CampaignBonusChoiceOption {
  value: string;
  ru: string;
  en: string;
  reward?: CampaignBonusReward;
}

const CHOICE_OPTIONS: Readonly<Record<string, readonly CampaignBonusChoiceOption[]>> = {
  act2_valley_titans_ancient_vows_choice: [
    { value: 'charm_charges', ru: '+30% получаемых зарядов оберегов', en: '+30% Charm Charges gained' },
    { value: 'charm_duration', ru: '+30% длительности эффектов оберегов', en: '+30% Charm Effect Duration' }
  ],
  act3_venom_crypts_choice: [
    { value: 'stun', ru: '+25% порога оглушения', en: '25% increased Stun Threshold' },
    { value: 'ailment', ru: '+30% порога стихийных состояний', en: '30% increased Elemental Ailment Threshold' },
    { value: 'mana_regeneration', ru: '+25% скорости регенерации маны', en: '25% increased Mana Regeneration Rate' }
  ],
  act4_abandoned_prison_flask_choice: [
    { value: 'life_flask', ru: '+30% восстановления жизни от флаконов', en: '30% increased Life Recovery from Flasks' },
    { value: 'mana_flask', ru: '+30% восстановления маны от флаконов', en: '30% increased Mana Recovery from Flasks' }
  ],
  act4_whakapanu_shark_fin_choice: [
    { value: 'kaom', ru: 'Урок Каома', en: "Kaom's Lesson" },
    { value: 'rakiata', ru: 'Урок Ракиаты', en: "Rakiata's Lesson" }
  ],
  act4_halls_dead_fire_choice: [
    { value: 'strength', ru: '+5 силы', en: '+5 Strength', reward: { type: 'strength', value: 5 } },
    { value: 'fire_resistance', ru: '+5% сопротивления огню', en: '+5% Fire Resistance', reward: { type: 'fire_resistance', value: 5 } }
  ],
  act4_halls_dead_cold_choice: [
    { value: 'intelligence', ru: '+5 интеллекта', en: '+5 Intelligence', reward: { type: 'intelligence', value: 5 } },
    { value: 'cold_resistance', ru: '+5% сопротивления холоду', en: '+5% Cold Resistance', reward: { type: 'cold_resistance', value: 5 } }
  ],
  act4_halls_dead_lightning_choice: [
    { value: 'dexterity', ru: '+5 ловкости', en: '+5 Dexterity', reward: { type: 'dexterity', value: 5 } },
    { value: 'lightning_resistance', ru: '+5% сопротивления молнии', en: '+5% Lightning Resistance', reward: { type: 'lightning_resistance', value: 5 } }
  ],
  [QIMAH_BONUS_ID]: QIMAH_CHOICE_OPTIONS.map((option) => option.value === 'resistances'
    ? { ...option, reward: { type: 'all_elemental_resistance', value: 5 } }
    : option.value === 'attributes'
      ? { ...option, reward: { type: 'all_attributes', value: 5 } }
      : option)
};

export function getCampaignBonusChoiceOptions(bonus: string | CampaignBonusDefinition): readonly CampaignBonusChoiceOption[] {
  const bonusId = typeof bonus === 'string' ? bonus : bonus.id;
  const dataOptions = typeof bonus === 'string' ? DATA_CHOICES.get(bonusId) : bonus.choices ?? DATA_CHOICES.get(bonusId);
  return dataOptions ?? (Object.prototype.hasOwnProperty.call(CHOICE_OPTIONS, bonusId) ? CHOICE_OPTIONS[bonusId] : []);
}

export function isCampaignBonusChoice(bonusId: string, value: unknown): value is string {
  return getCampaignBonusChoiceOptions(bonusId).some((option) => option.value === value);
}

export function getSelectedCampaignBonusChoice(bonusId: string | CampaignBonusDefinition, progress: CampaignBonusProgress | undefined) {
  return getCampaignBonusChoiceOptions(bonusId).find((option) => option.value === progress?.selectedChoice);
}

// Registry reward values for tattoos are potential maximums used by log matching.
// A completion mark alone must never contribute an unconfirmed alternative to totals.
export function getEarnedCampaignBonusReward(bonus: CampaignBonusDefinition, progress: CampaignBonusProgress | undefined): CampaignBonusReward | undefined {
  if (!progress) return undefined;
  if (getCampaignBonusChoiceOptions(bonus).length > 0 || bonus.category === 'choice') {
    return getSelectedCampaignBonusChoice(bonus, progress)?.reward;
  }
  return bonus.reward;
}

// Infer only a concrete +5% resistance reward from an already matched log event.
export function getLoggedCampaignBonusChoice(bonusId: string, reward: { rewardKey: string; amount?: number; element?: string } | null): string | undefined {
  if (reward?.rewardKey !== 'resistance5' || reward.amount !== 5) return undefined;
  const element = reward.element?.toLowerCase().trim() ?? '';
  const type = /^(огню|fire)$/.test(element) ? 'fire_resistance'
    : /^(холоду|cold)$/.test(element) ? 'cold_resistance'
    : /^(молнии|lightning)$/.test(element) ? 'lightning_resistance'
    : /^(всем стихиям|all elemental|all elemental resistances|all elements)$/.test(element) ? 'all_elemental_resistance'
    : undefined;
  return getCampaignBonusChoiceOptions(bonusId).find((option) => option.reward?.type === type && option.reward !== undefined)?.value;
}

export function getCampaignBonusTotals(
  bonuses: readonly CampaignBonusDefinition[],
  progress: Record<string, CampaignBonusProgress>
) {
  const totals = {
    weaponSetPassivePoints: 0,
    coldResistance: 0,
    fireResistance: 0,
    lightningResistance: 0,
    spirit: 0,
    flatLife: 0,
    increasedLife: 0,
    increasedMana: 0,
    choiceDone: 0,
    choiceTotal: 0,
    choiceUnknown: 0,
    charmSlots: 0,
    strength: 0,
    intelligence: 0,
    dexterity: 0,
    done: 0,
    total: bonuses.length
  };

  for (const bonus of bonuses) {
    const done = progress[bonus.id]?.state === 'done';

    if (getCampaignBonusChoiceOptions(bonus).length > 0 || bonus.category === 'choice') {
      totals.choiceTotal += 1;
      if (done) {
        if (getSelectedCampaignBonusChoice(bonus, progress[bonus.id])) totals.choiceDone += 1;
        else totals.choiceUnknown += 1;
      }
    }

    if (!done) {
      continue;
    }

    totals.done += 1;
    const reward = getEarnedCampaignBonusReward(bonus, progress[bonus.id]);
    const earned = [...(bonus.sharedRewards ?? []), ...(reward ? [reward] : [])];
    for (const reward of earned) {
      const value = Number(reward.value) || 0;
      switch (reward.type) {
      case 'charm_slots': totals.charmSlots += value; break;
      case 'strength': totals.strength += value; break;
      case 'dexterity': totals.dexterity += value; break;
      case 'intelligence': totals.intelligence += value; break;
      case 'all_attributes': totals.strength += value; totals.dexterity += value; totals.intelligence += value; break;
      case 'weapon_set_passive_points':
        totals.weaponSetPassivePoints += value;
        break;
      case 'cold_resistance':
        totals.coldResistance += value;
        break;
      case 'fire_resistance':
        totals.fireResistance += value;
        break;
      case 'lightning_resistance':
        totals.lightningResistance += value;
        break;
      case 'all_elemental_resistance':
        totals.coldResistance += value;
        totals.fireResistance += value;
        totals.lightningResistance += value;
        break;
      case 'spirit':
        totals.spirit += value;
        break;
      case 'flat_life':
        totals.flatLife += value;
        break;
      case 'increased_life':
        totals.increasedLife += value;
        break;
      case 'increased_mana':
        totals.increasedMana += value;
        break;
      }
    }
  }

  return totals;
}
