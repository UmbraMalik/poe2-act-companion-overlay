import type { AppLanguage, ChecklistItemType } from '../shared/types';
import type { RouteZoneStatus } from './companion-helpers';
import { getNowRouteProgress } from './current-run-hub-model';

export function getRouteListNextIndex(progress: ReturnType<typeof getNowRouteProgress>): number {
  if (progress.currentIndex >= 0) {
    // The next route step is independent of previously visited zones.
    return progress.currentIndex + 1 < progress.total ? progress.currentIndex + 1 : -1;
  }
  return progress.segments.findIndex((segment) => !segment.counted);
}

export function hasUnclaimedVisitedBonus(visited: boolean, status: RouteZoneStatus['status'], bonuses: ReadonlyArray<{ done: boolean }>): boolean {
  return visited && status !== 'current' && bonuses.some((bonus) => !bonus.done);
}

export function getRouteListStatusLabel(status: RouteZoneStatus['status'], language: AppLanguage): string {
  const labels: Record<RouteZoneStatus['status'], [string, string]> = {
    current: ['Текущая зона', 'Current zone'], visited: ['Посещено', 'Visited'],
    completed: ['Задачи отмечены', 'Tasks marked'], missed: ['Нужно проверить', 'Needs review'],
    pending: ['Впереди', 'Ahead']
  };
  return labels[status][language === 'en' ? 1 : 0];
}

export function getRouteListTaskIcon(type?: ChecklistItemType): 'swords' | 'diamond' | 'gift' | 'compass' {
  if (type === 'boss') return 'swords';
  if (type === 'permanent_reward' || type === 'passive' || type === 'resistance' || type === 'spirit' || type === 'life' || type === 'mana') return 'diamond';
  if (type === 'reward' || type === 'currency' || type === 'crafting') return 'gift';
  return 'compass';
}
