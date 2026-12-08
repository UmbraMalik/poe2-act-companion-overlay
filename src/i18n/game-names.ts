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

// Standalone non-guide scenes. Keep these out of the prose matcher.
// Hideout names: https://poe2db.tw/ru/Hideout and https://poe2db.tw/us/Hideout
const sceneNames: ReadonlyArray<readonly [string, string]> = [
  ["Убежище спасительного маяка", "Beacon of Salvation Hideout"],
  ["Навесное убежище", "Canopy Hideout"],
  ["Убежище на Дредноуте", "The Dreadnought Hideout"],
  ["Снесённое убежище", "Felled Hideout"],
  ["Убежище в святыне", "Shrine Hideout"],
  ["Известняковое убежище", "Limestone Hideout"],
  ["Убежище в каналах", "Canal Hideout"],
  ["Убежище у монолита", "Monolith Hideout"],
  ["Искажённое убежище", "Twisted Hideout"],
  ["Запредельное убежище", "Transcendent Hideout"],
  ["Убежище с песочными часами", "Hourglass Hideout"],
  ["Убежище хаоса", "Chaos Hideout"],
  ["Убежище на плато богов", "Plateau of the Gods Hideout"],
  ["Убежище ипподрома Вастири", "Vastiri Racecourse Hideout"],
  ["Убежище в Бухте Кракена", "Kraken's Cove Hideout"],
  ["Убежище в фермерских землях", "Farmlands Hideout"],
  ["Убежище в тюрьме", "Prison Hideout"],
  ["Убежище на берегу", "Shoreline Hideout"],
  ["Убежище в Чёрном соборе", "Black Cathedral Hideout"],
  ["Перемалывающее убежище", "Grinding Hideout"],
  ["Убежище на колдовском острове", "Arcane Isle Hideout"],
  ["Убежище на вершине жертвоприношений", "Sacrificial Apex Hideout"],
  ["Убежище на заросшей вершине", "Overgrown Apex Hideout"],
  ["Убежище на площади", "Civic Square Hideout"],
  ["Убежище альпийского плато", "Alpine Plateau Hideout"],
  ["Убежище равнин Вастири", "Vastiri Plains Hideout"],
  ["Убежище в мавзолее", "Mausoleum Hideout"],
  ["Убежище в покоях Красной царицы", "Red Queen's Chambers Hideout"],
  ["Убежище в затопленном дворце", "Sunken Palace Hideout"],
  ["Убежище на плечах Титана", "Titan Apex Hideout"],
  ["Убежище на просеке в джунглях", "Jungle Clearing Hideout"],
  ["Убежище в вулканической пещере", "Volcanic Cave Hideout"],
  ["Убежище - поместье Кровавого опустошителя", "Bloodreaver Manor Hideout"],
  ["Убежище в Монастыре святых", "Saints End Monastery Hideout"],
  ["Убежище на замёрзшем озере", "Frozen Lake Hideout"],
  ["Убежище на выгоревшей поляне", "Wildfire Clearing Hideout"],
  ["Убежище на «Суверене»", "The Sovereign Hideout"],
  ["Убежище", "Hideout"],
  ["Атлас", "Atlas"],
  ["Караван", "Caravan"],
  ["Зиккурат", "Ziggurat"],
  ["Ориат", "Oriath"],
  ["Колодец душ", "Well of Souls"],
  ["Убежище в зиккурате", "Ziggurat Refuge"],
];

function normalizeSceneName(value: string): string {
  return value.trim().replace(/ё/gi, (letter) => letter === 'Ё' ? 'Е' : 'е').replace(/’/g, "'").toLowerCase();
}

/** Resolve known names from either client language, even in match-interface mode. */
export function localizeRawSceneName(value: string, target: AppLanguage): string {
  const key = normalizeSceneName(value);
  for (const [ru, en] of sceneNames) {
    if ([ru, en].some((name) => normalizeSceneName(name) === key)) return target === 'en' ? en : ru;
  }
  for (const [ru, en, ruAliases, enAliases] of rows) {
    if ([ru, en, ...ruAliases, ...enAliases].some((name) => normalizeSceneName(name) === key)) return target === 'en' ? en : ru;
  }
  return value;
}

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
