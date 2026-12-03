import type { AppLanguage, GameNamesLanguage } from '../shared/types';
import { resolveGameNamesLanguage } from '../shared/game-names-language';
import catalog from './game-name-catalog.json';

type NameRow = [string, string, string[], string[]];
const rows = catalog as unknown as NameRow[];

// Match explicit aliases at whole-word boundaries. Longest aliases win, and
// replacements are performed in a single pass so translated names cannot be
// translated again. Case is significant: ordinary nouns are not game names.
function createNameMatcher(source: AppLanguage) {
  const lookup = new Map<string, string>();
  for (const [ru, en, ruAliases, enAliases] of rows) {
    for (const alias of source === 'ru' ? [ru, ...ruAliases] : [en, ...enAliases]) {
      if (!lookup.has(alias)) lookup.set(alias, source === 'ru' ? en : ru);
      if (source === 'en' && alias.includes("'")) lookup.set(alias.replace(/'/g, '’'), ru);
    }
  }
  // These are quest-item / reward names, not names of the locations or bosses.
  const protectedNames = source === 'ru'
    ? ['Жертвенное сердце', 'Жертвенного сердца', 'Сердце Кета', 'Сердца Кета', 'Реликвия клана Кабалы', 'Реликвии клана Кабалы', 'Реликвию клана Кабалы']
    : ['Sacrificial Heart', 'Heart of Keth', 'Kabala Clan Relic'];
  for (const value of protectedNames) lookup.set(value, value);
  const alternatives = [...lookup.keys()].sort((a, b) => b.length - a.length)
    .map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`, 'gu');
  return { lookup, pattern };
}

const matchers = { ru: createNameMatcher('ru'), en: createNameMatcher('en') };

export function localizeKnownGameName(value: string, target: AppLanguage): string | undefined {
  for (const [ru, en, ruAliases, enAliases] of rows) {
    if ([ru, en, ...ruAliases, ...enAliases].some((alias) => alias === value)) return target === 'en' ? en : ru;
  }
  return undefined;
}

export function localizeGameNames(text: string, language: AppLanguage, preference?: GameNamesLanguage): string {
  if (resolveGameNamesLanguage(language, preference) === language) return text;
  const { lookup, pattern } = matchers[language];
  return text.replace(pattern, (match) => lookup.get(match) ?? match);
}
