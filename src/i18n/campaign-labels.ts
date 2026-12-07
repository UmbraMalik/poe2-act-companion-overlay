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
  if (profile === 'release-1.0' && (act === 5 || act === 6)) return '5-6';
  return act === 'interlude' || isLegacyInterludeAct(act, profile) ? 'interlude' : String(act);
}

export function formatCampaignBonusGroupLabel(act: ZoneAct, language: AppLanguage, profile: CampaignProfile): string {
  if (getCampaignBonusGroupKey(act, profile) === '5-6') return language === 'ru' ? 'Акты 5–6' : 'Acts 5–6';
  return formatCampaignActLabel(act, language, profile);
}
