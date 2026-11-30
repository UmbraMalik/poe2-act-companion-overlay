import { translate } from '../i18n/translations';
import type { AppLanguage } from '../shared/types';
import type { LeagueRewardContent } from '../shared/league-rewards';

export function LeagueRewardCard({ reward, language }: { reward: LeagueRewardContent; language: AppLanguage }) {
  return (
    <>
      <h2>{translate(language, 'overlay.leagueRewards')}</h2>
      <div className="league-reward-line league-reward-text-only">
        <span>{reward.text}</span>
      </div>
      <p className="league-reward-note" title={`VULKK · ${reward.publishedAt}`}>{translate(language, 'overlay.leagueRewardsArchive')}</p>
    </>
  );
}
