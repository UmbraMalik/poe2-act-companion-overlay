import { useEffect, useRef, useState } from 'react';
import { getCampaignXpGap } from '../shared/campaign-xp';
import type { OverlaySnapshot } from '../shared/types';
import { getOverlayFeedbackEvents, type OverlayFeedbackFrame } from './overlay-event-feedback';

interface FeedbackTokens {
  bonus: number;
  bonusIds: string[];
  record: number;
  xp: number;
  reminders: Record<string, number>;
}
const EMPTY: FeedbackTokens = { bonus: 0, bonusIds: [], record: 0, xp: 0, reminders: {} };

/** One timeout per batch of observed events. No clock tick dependency, polling,
 * IPC or feedback on mount / preview / profile changes. */
export function useOverlayEventFeedback(
  snapshot: OverlaySnapshot | null,
  derived: { xpGapStatus: { penalty: boolean | null } | null; upcomingOverlayReminders: ReadonlyArray<{ id: string; level: number }>; reminderTrigger?: 'reached' } | null,
  preview: boolean
): FeedbackTokens {
  const previous = useRef<OverlayFeedbackFrame | null>(null);
  const timeout = useRef<number | null>(null);
  const sequence = useRef(0);
  const [tokens, setTokens] = useState<FeedbackTokens>(EMPTY);
  useEffect(() => {
    if (!snapshot || !derived) return;
    const { config } = snapshot;
    const frame: OverlayFeedbackFrame = {
      profile: config.campaignProfile,
      timer: config.runTimer,
      bonusIds: snapshot.campaignBonuses.filter((bonus) => config.campaignBonusProgress[bonus.id]?.state === 'done').map((bonus) => bonus.id),
      xpPenalty: snapshot.currentZone.sceneKind === 'gameplay' && Boolean(snapshot.currentGuideEntry) &&
        (getCampaignXpGap(config.currentLevel, snapshot.currentZone.areaLevel)?.excess ?? 0) > 0,
      level: config.currentLevel,
      reminders: derived.upcomingOverlayReminders,
      reminderTrigger: derived.reminderTrigger,
      history: config.runHistory,
      bestSplits: config.bestRunsByProfile?.[config.campaignProfile]?.actSplits ?? []
    };
    const old = previous.current;
    previous.current = frame;
    const enabled = !preview && config.overlayEffectsEnabled && config.visualFxIntensity !== 'off' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!enabled || !old || old.profile !== frame.profile || old.timer.startedAt !== frame.timer.startedAt ||
        (old.timer.status !== 'not_started' && frame.timer.status === 'not_started')) {
      if (timeout.current !== null) { window.clearTimeout(timeout.current); timeout.current = null; }
      setTokens(EMPTY);
      return;
    }
    const events = getOverlayFeedbackEvents(old, frame);
    const xp = events.xp && config.mainOverlaySettings.showOverlayXpStatus;
    if (!events.bonus && !events.record && !xp && !events.reminders.length) return;
    const id = ++sequence.current;
    setTokens({ bonus: events.bonus ? id : 0, bonusIds: events.bonus ? frame.bonusIds.filter((bonusId) => !old.bonusIds.includes(bonusId)) : [], record: events.record ? id : 0, xp: xp ? id : 0,
      reminders: Object.fromEntries(events.reminders.map((entry) => [entry, id])) });
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => { timeout.current = null; setTokens(EMPTY); }, 2500);
  }, [snapshot, derived, preview]);
  useEffect(() => () => {
    if (timeout.current !== null) { window.clearTimeout(timeout.current); timeout.current = null; }
    previous.current = null;
  }, []);
  return tokens;
}
