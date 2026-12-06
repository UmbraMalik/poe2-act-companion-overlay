import type { LevelReminder, PowerSpike } from '../shared/types';

export type ReminderCategory = 'flasks' | 'gear' | 'power';
export type ReminderFilter = 'all' | ReminderCategory;
export type RoadmapReminder = (LevelReminder | PowerSpike) & { key: string; categories: ReminderCategory[] };

export function buildReminderRoadmap(vendors: readonly LevelReminder[], powers: readonly PowerSpike[]): RoadmapReminder[] {
  const rows: RoadmapReminder[] = [
    ...vendors.map((row): RoadmapReminder => ({ ...row, key: `vendor:${row.id}`, categories: row.type === 'flasks' ? ['flasks'] : row.type === 'vendor_power_spike' ? ['flasks', 'gear'] : ['gear'] })),
    ...powers.map((row): RoadmapReminder => ({ ...row, key: `power:${row.id}`, categories: ['power'] }))
  ];
  return rows.sort((a, b) => a.level - b.level || Number(a.categories.includes('power')) - Number(b.categories.includes('power')) || a.key.localeCompare(b.key));
}

export function reminderLevelState(level: number, current: number | null) {
  return current === null ? 'unknown' : level < current ? 'past' : level === current ? 'current' : 'future';
}

export function filterReminderRoadmap(rows: readonly RoadmapReminder[], filter: ReminderFilter, hidePast: boolean, current: number | null) {
  return rows.filter((row) => (filter === 'all' || row.categories.includes(filter)) && (!hidePast || reminderLevelState(row.level, current) !== 'past'));
}

export function nearestReminders(rows: readonly RoadmapReminder[], current: number | null, limit = 3) {
  const upcoming = rows.filter((row) => current === null || row.level >= current);
  const levels = new Set([...new Set(upcoming.map((row) => row.level))].slice(0, limit));
  return upcoming.filter((row) => levels.has(row.level));
}

/** Keep the active reminder's existing priority in the Now tab; otherwise
 * select the nearest eligible milestone from the shared roadmap. */
export function getCurrentHubReminder(
  vendors: readonly LevelReminder[], powers: readonly PowerSpike[],
  current: number | null, active: LevelReminder | null
): LevelReminder | PowerSpike | null {
  if (active && (current === null || active.level >= current)) return active;
  return nearestReminders(buildReminderRoadmap(vendors, powers), current, 1)[0] ?? null;
}

// Exact existing base-flask data format. Fall back to the original text on any mismatch.
export function parseFlaskBase(text: string) {
  const match = /^Без свойств:\s*(\d+) здоровья\s*\/\s*(\d+(?:[,.]\d+)?) с,\s*(\d+) маны\s*\/\s*(\d+(?:[,.]\d+)?) с$/.exec(text);
  if (!match) return null;
  return { life: Number(match[1]), lifeSeconds: Number(match[2].replace(',', '.')), mana: Number(match[3]), manaSeconds: Number(match[4].replace(',', '.')) };
}

export function getRoadmapLevels(rows: readonly RoadmapReminder[], current: number | null) {
  const levels = [...new Set(rows.map((row) => row.level))].sort((a, b) => a - b);
  if (current === null) return levels.slice(0, 4);
  const past = levels.filter((level) => level < current).slice(-1);
  return [...past, current, ...levels.filter((level) => level > current).slice(0, 3)];
}
