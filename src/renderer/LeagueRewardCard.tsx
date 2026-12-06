import { UiIcon } from './UiIcon';
import { translate } from '../i18n/translations';
import type { AppLanguage } from '../shared/types';
import type { LeagueRewardContent } from '../shared/league-rewards';

export function LeagueRewardCard({ reward, language, showHeadingIcon = false }: { reward: LeagueRewardContent; language: AppLanguage; showHeadingIcon?: boolean }) {
  return (
    <>
      <h2>{showHeadingIcon && <UiIcon name="gift" className="overlay-section-heading-icon" />}{translate(language, 'overlay.leagueRewards')}</h2>
      <div className="league-reward-line league-reward-text-only">
        <span>{reward.text}</span>
      </div>
      <p className="league-reward-note" title={`${reward.source} · ${reward.publishedAt}`}>{reward.isFallback ? translate(language, 'overlay.leagueRewardsArchive') : language === 'ru' ? `Данные ${reward.profile === 'release-1.0' ? '1.0' : '0.5'}` : `${reward.profile === 'release-1.0' ? '1.0' : '0.5'} data`}</p>
    </>
  );
}
