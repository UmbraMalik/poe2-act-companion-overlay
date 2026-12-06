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
      <p className="league-reward-note" title={`VULKK · ${reward.publishedAt}`}>{translate(language, 'overlay.leagueRewardsArchive')}</p>
    </>
  );
}
