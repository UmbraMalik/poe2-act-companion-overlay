import type { AppLanguage, CampaignProfile } from '../../shared/types';
import { UiIcon } from '../UiIcon';

interface CampaignProfileSelectorProps {
  language: AppLanguage;
  value: CampaignProfile;
  disabled?: boolean;
  onChange: (profile: CampaignProfile) => void;
}

/** Local preview: do not imply unverified new zones are available. */
export function CampaignProfileSelector({ language, value, disabled, onChange }: CampaignProfileSelectorProps) {
  const ru = language === 'ru';
  const profiles: CampaignProfile[] = ['legacy-0.5', 'release-1.0'];
  return (
    <>
      <div className="sp-choice-grid" role="group" aria-label={ru ? 'Версия кампании' : 'Campaign version'}>
        {profiles.map((profile) => {
          const legacy = profile === 'legacy-0.5';
          const selected = value === profile;
          return <button key={profile} type="button" className="sp-profile-choice" data-profile={profile} aria-pressed={selected}
            disabled={disabled} onClick={() => { if (!selected) onChange(profile); }}>
            <span className="sp-choice-heading"><UiIcon name="map" /><strong>{legacy ? '0.5' : '1.0'}</strong><UiIcon name={selected ? 'check' : 'circle'} /></span>
            <span>{legacy ? (ru ? 'Акты 1–4 + Интерлюдии' : 'Acts 1–4 + Interludes') : (ru ? 'Акты 1–6 (заготовка)' : 'Acts 1–6 (preview)')}</span>
            <span className="sp-act-strip" aria-hidden="true">{Array.from({ length: legacy ? 4 : 6 }, (_, index) => <span key={index} data-act={index + 1}>{index + 1}</span>)}{legacy && <span>{ru ? 'Инт.' : 'Int.'}</span>}</span>
            <small>{legacy ? (ru ? 'Старый профиль кампании' : 'Legacy campaign profile') : (ru ? 'Данные актов 5–6 ожидают подтверждения' : 'Act 5–6 data awaits verification')}</small>
          </button>;
        })}
      </div>
      <p className="sp-notice"><UiIcon name="alert-triangle" /><span>{ru
        ? 'Смена профиля не сбрасывает таймер. Смешанные забеги исключаются из сравнения темпа и личных рекордов. Для чистой статистики сохрани старый забег и начни новый.'
        : 'Switching profiles does not reset the timer. Mixed runs are excluded from pace comparisons and personal records. Save the old run and start a new one for clean statistics.'}</span></p>
    </>
  );
}
