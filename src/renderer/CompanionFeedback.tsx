import { memo, useEffect, useRef, useState } from 'react';
import type { AppLanguage, AppSnapshot } from '../shared/types';
import { getCampaignActCount, isCampaignBonusInProfile } from '../shared/campaign-profile';
import { getCampaignBonusChoiceOptions, getSelectedCampaignBonusChoice } from '../shared/campaign-bonus-choice';
import { formatCampaignActLabel } from '../i18n/campaign-labels';
import { getCampaignBonusView } from '../i18n/data';
import { translate } from '../i18n/translations';
import { getCampaignCompletion, getCompanionNotices, type NoticeEvent } from './companion-polish-model';
import { formatDuration } from './utils';
import { AchievementSeal } from './RunAchievement';
import { achievementKindForNotice } from './companion-polish-model';
import { UiIcon, type UiIconName } from './UiIcon';

const STORAGE_KEY = 'poe2-companion-notices-v1';
const ICONS: Record<NoticeEvent['kind'], UiIconName> = { bonus: 'gift', record: 'zap', xp: 'alert-triangle', reminder: 'bell', split: 'flag', campaign: 'flag' };
export const CompanionFeedback = memo(function CompanionFeedback({ snapshot, language, saveNotice, onResults }: { snapshot: AppSnapshot; language: AppLanguage; saveNotice: string | null; onResults: () => void }) {
  const tr = (ru: string, en: string) => language === 'ru' ? ru : en;
  const [enabled, setEnabled] = useState(() => { try { return localStorage.getItem(STORAGE_KEY) !== '0'; } catch { return true; } });
  const [events, setEvents] = useState<NoticeEvent[]>([]);
  const previous = useRef<AppSnapshot | null>(null);
  const timeout = useRef<number | null>(null);
  const announcedCampaign = useRef<string | null>(null);
  const [dismissedSave, setDismissedSave] = useState<string | null>(null);
  useEffect(() => {
    const old = previous.current;
    previous.current = snapshot;
    const runKey = `${snapshot.config.campaignProfile}:${snapshot.config.runTimer.startedAt}`;
    // Opening the panel in endgame is a baseline, not a new completion.
    if (!old && getCampaignCompletion(snapshot)) announcedCampaign.current = runKey;
    const next = getCompanionNotices(old, snapshot).filter(event => event.kind !== 'campaign' || announcedCampaign.current !== runKey);
    if (next.some(event => event.kind === 'campaign')) announcedCampaign.current = runKey;
    if (!enabled) return;
    if (old && (old.config.runTimer.startedAt !== snapshot.config.runTimer.startedAt || old.config.campaignProfile !== snapshot.config.campaignProfile)) setEvents([]);
    if (!next.length) return;
    setEvents(next.slice(-3));
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => { setEvents([]); timeout.current = null; }, 4500);
  }, [snapshot, enabled]);
  useEffect(() => () => { if (timeout.current !== null) window.clearTimeout(timeout.current); }, []);
  useEffect(() => { if (!saveNotice) setDismissedSave(null); }, [saveNotice]);
  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    setEvents([]);
    if (timeout.current !== null) { window.clearTimeout(timeout.current); timeout.current = null; }
    try { localStorage.setItem(STORAGE_KEY, next ? '1' : '0'); } catch { /* preference is optional */ }
  };
  const { config } = snapshot;
  const completion = getCampaignCompletion(snapshot);
  const intensity = config.overlayEffectsEnabled ? config.visualFxIntensity : 'off';
  const label = (event: NoticeEvent) => {
    switch (event.kind) {
      case 'bonus': {
        const bonus = snapshot.campaignBonuses.find(item => item.id === event.id);
        const title = bonus ? getCampaignBonusView(bonus, language, config.gameNamesLanguage)?.displayTitle ?? bonus.title : '';
        return [tr('Бонус отмечен', 'Bonus marked'), `${title}${(event.count ?? 0) > 1 ? ` +${event.count! - 1}` : ''}`];
      }
      case 'xp': return [tr('Штраф XP', 'XP penalty'), tr('Проверь разницу уровней', 'Check the level difference')];
      case 'reminder': return [tr(`Достигнут уровень ${event.level}`, `Level ${event.level} reached`), tr(`Рубежей усиления: ${event.count}`, `Upgrade milestones: ${event.count}`)];
      case 'campaign': return [tr('Кампания завершена', 'Campaign completed'), formatDuration(event.elapsed ?? 0)];
      default: return [event.kind === 'record' ? tr('Новый рекорд сплита', 'New split record') : tr('Сплит записан', 'Split recorded'), `${formatCampaignActLabel(event.act ?? 1, language, config.campaignProfile)} · ${formatDuration(event.elapsed ?? 0)}`];
    }
  };
  const bonuses = completion ? snapshot.campaignBonuses.filter(bonus => isCampaignBonusInProfile(bonus, config.campaignProfile)) : [];
  const marked = bonuses.filter(bonus => config.campaignBonusProgress[bonus.id]?.state === 'done');
  const pendingChoices = marked.filter(bonus => getCampaignBonusChoiceOptions(bonus).length > 0 && !getSelectedCampaignBonusChoice(bonus, config.campaignBonusProgress[bonus.id])).length;
  return <div className="final-feedback" data-fx={config.overlayEffectsEnabled && config.visualFxIntensity !== 'off' ? 'on' : 'off'}>
    <div className="final-feedback-tools"><button type="button" className="button-secondary final-notice-toggle" aria-pressed={enabled} onClick={toggle}><UiIcon name="bell" />{tr('Уведомления', 'Notifications')} · {enabled ? tr('Вкл.', 'On') : tr('Выкл.', 'Off')}</button></div>
    {completion && <section className="final-campaign-clear" aria-label={tr('Кампания завершена', 'Campaign completed')}>
      <UiIcon name="flag" size={28} /><div><strong>{tr('Кампания завершена', 'Campaign completed')} · {getCampaignActCount(config.campaignProfile)}/{getCampaignActCount(config.campaignProfile)}</strong><b>{formatDuration(completion.elapsed)}</b><small>{completion.delta !== null && completion.delta < 0 ? tr(`Быстрее лучшего сохранённого прохождения на ${formatDuration(-completion.delta)}`, `Faster than best saved campaign by ${formatDuration(-completion.delta)}`) : tr('Время кампании, без эндгейма', 'Campaign time, excluding endgame')}</small><small>{tr('Известные бонусы отмечены', 'Known bonuses marked')}: {marked.length}/{bonuses.length}{pendingChoices > 0 ? ` · ${tr('Уточнить выбор', 'Confirm choice')}: ${pendingChoices}` : ''}</small></div><button type="button" className="button-secondary" onClick={onResults}>{tr('Итоги', 'Results')} <UiIcon name="arrow-right" /></button>
    </section>}
    {((enabled && events.length > 0) || (saveNotice && saveNotice !== dismissedSave)) && <div className="final-notice-list" role="status" aria-live="polite">
      {(enabled ? events : []).map((event, index) => { const [title, detail] = label(event); const kind = achievementKindForNotice(event.kind); return <div className={`final-notice${kind && intensity !== 'off' ? ' has-achievement' : ''}`} data-kind={event.kind} key={`${event.kind}-${event.id ?? event.act ?? event.level ?? index}`}>{kind && intensity !== 'off' ? <AchievementSeal kind={kind} intensity={intensity} compact/> : <UiIcon name={ICONS[event.kind]} />}<div><strong>{title}</strong><small>{detail}</small></div><button type="button" className="button-secondary" aria-label={tr('Закрыть уведомление', 'Dismiss notification')} onClick={() => setEvents(old => old.filter(item => item !== event))}><UiIcon name="close" /></button></div>; })}
      {saveNotice && saveNotice !== dismissedSave && <div className="final-notice" data-kind="save"><UiIcon name="check" /><strong>{translate(language, saveNotice)}</strong><button type="button" className="button-secondary" aria-label={tr('Закрыть уведомление', 'Dismiss notification')} onClick={() => setDismissedSave(saveNotice)}><UiIcon name="close" /></button></div>}
    </div>}
  </div>;
});
