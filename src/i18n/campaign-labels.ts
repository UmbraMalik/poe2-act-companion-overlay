import { isLegacyInterludeAct } from '../shared/campaign-profile';
import { isEndgameT15Act } from '../shared/timers';
import type { AppLanguage, CampaignProfile, ZoneAct } from '../shared/types';
import { translate } from './translations';

export function formatCampaignActLabel(act: ZoneAct, language: AppLanguage, profile: CampaignProfile): string {
  if (typeof act === 'number' && isEndgameT15Act(act, profile)) {
    return translate(language, 'route.endgameToT15');
  }
  return act === 'interlude' || isLegacyInterludeAct(act, profile)
    ? translate(language, 'route.interludes')
    : translate(language, 'route.act', { act });
}

export function getCampaignBonusGroupKey(act: ZoneAct, profile: CampaignProfile): string {
  return act === 'interlude' || isLegacyInterludeAct(act, profile) ? 'interlude' : String(act);
}

export function formatCampaignBonusGroupLabel(act: ZoneAct, language: AppLanguage, profile: CampaignProfile): string {
  return formatCampaignActLabel(act, language, profile);
}
