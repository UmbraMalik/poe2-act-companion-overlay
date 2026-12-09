import type { AppLanguage, GameNamesLanguage } from '../shared/types';
import { resolveGameNamesLanguage } from '../shared/game-names-language';
import catalog from './game-name-catalog.json';

type NameRow = [string, string, string[], string[]];
const rows = catalog as unknown as NameRow[];

// Match explicit aliases at whole-word boundaries. Longest aliases win, and
// replacements are performed in a single pass so translated names cannot be
// translated again. Case is significant: ordinary nouns are not game names.
// Keep short, ambiguous route names contextual rather than replacing ordinary
// nouns (e.g. "Sanctum" or "Святилище") throughout unrelated instructions.
const contextualAliases: Record<AppLanguage, ReadonlyArray<readonly [string, string]>> = {
  ru: [
    ['открытия Грота.', 'открытия The Titan Grotto.'],
    ['двери в Святилище;', "двери в Jiquani's Sanctum;"],
    ['выхода в Святилище.', "выхода в Jiquani's Sanctum."],
    ['Найти Сердце Кета, победить', 'Найти Heart of Keth, победить'],
    ['спуск в Сердце Кета', 'спуск в Heart of Keth'],
    ['Глаз и Залы', 'Eye of Hinekora и Halls of the Dead'],
    ['После Кладбища пройти', 'После Cemetery of the Eternals пройти'],
    ['путевую точку Колодца и', 'путевую точку The Well of Souls и'],
    ['к Фрейторну и фермерским землям', 'к Freythorn и Ogham Farmlands'],
    ['Чёрные палаты (Чёрные залы)', 'The Black Chambers'],
    ['направление к Топям и', 'направление к Chimeral Wetlands и'],
  ],
  en: [
    ['open the Grotto.', 'open Грот Титанов.'],
    ['door to the Sanctum;', 'door to Святилище Джиквани;'],
    ['the Sanctum exit', 'Святилище Джиквани exit'],
    ['Find the Heart of Keth, defeat', 'Find Сердце Кета, defeat'],
    ['descent to the Heart of Keth', 'descent to Сердце Кета'],
    ['Eye and Halls', 'Глаз Хинекоры and Залы мёртвых'],
    ['After the cemetery, follow', 'After Кладбище Вечных, follow'],
    ['the Well waypoint', 'Колодец душ waypoint'],
    ['to Freythorn and the farmlands', 'to Фрейторн and Фермерские земли Огама'],
    ['Shrike, prison, Kin,', 'Остров сорокопутов, prison, Остров Рода,'],
  ],
};

// Only the explicit aliases are matched, with equivalent ё/е and apostrophe
// spelling. Do not lower-case prose: ordinary nouns must remain untouched.
function spellingKey(value: string): string {
  return value.replace(/[ёЁ]/g, (letter) => letter === 'Ё' ? 'Е' : 'е').replace(/’/g, "'");
}

function englishVariants(value: string): string[] {
  const bare = value.replace(/^[Tt]he /, '');
  return [value, bare, `The ${bare}`, `the ${bare}`];
}

function createNameMatcher(source: AppLanguage) {
  const lookup = new Map<string, string>();
  const register = (alias: string, value: string) => {
    const key = spellingKey(alias);
    if (!lookup.has(key)) lookup.set(key, value);
  };
  for (const [ru, en, ruAliases, enAliases] of rows) {
    for (const alias of source === 'ru' ? [ru, ...ruAliases] : [en, ...enAliases]) {
      for (const variant of source === 'en' ? englishVariants(alias) : [alias]) {
        register(variant, source === 'ru' ? en : ru);
      }
    }
  }
  // Longer exact contexts take precedence over individual names and distinguish
  // route shorthand from item names and ordinary nouns.
  for (const [alias, replacement] of contextualAliases[source]) {
    register(alias, replacement);
  }
  // Protect item names and their inflections even if they contain a boss or area name.
  const protectedNames = source === 'ru'
    ? ['Жертвенное сердце', 'Жертвенного сердца', 'Жертвенному сердцу', 'Жертвенным сердцем', 'Жертвенном сердце',
       'Сердце Кета', 'Сердца Кета', 'Сердцу Кета', 'Сердцем Кета',
       'Жуткое копьё Игнагдук', 'Жуткого копья Игнагдук', 'Жуткому копью Игнагдук', 'Жутким копьём Игнагдук', 'Жутком копье Игнагдук',
       'Призрачное копьё Игнагдук', 'Призрачного копья Игнагдук', 'призрачное копьё Игнагдук',
       'Ядро пламени Чёрнозева', 'Ядра пламени Чёрнозева', 'Ядром пламени Чёрнозева', 'ядро пламени Чёрнозева',
       'Бария Балбалы', 'Барьи Балбалы', 'Барию Балбалы', 'Барией Балбалы', 'Барии Балбалы', 'Барья Балбалы', 'Барью Балбалы', 'Барье Балбалы', 'Барьей Балбалы',
       'Реликвия клана Кабалы', 'Реликвии клана Кабалы', 'Реликвию клана Кабалы', 'Реликвией клана Кабалы',
       'Кольцо графа Лакланна', 'кольцо графа Лакланна', 'кольцом графа Лакланна', 'кольца графа Лакланна',
       'Часть мемориального ключа Азинии', 'часть мемориального ключа Азинии', 'части мемориального ключа Азинии',
       'Часть мемориального ключа Дрейвена', 'часть мемориального ключа Дрейвена', 'части мемориального ключа Дрейвена',
       'Сущность Сретения', 'Сущности Сретения', 'сущность Сретения', 'сущности Сретения',
       'Татуировка Хинекоры', 'татуировка Хинекоры', 'Татуировку Хинекоры', 'татуировку Хинекоры', 'татуировки Хинекоры', 'Татуировки Хинекоры',
       'Татуировка ловкости Тахоа', 'Татуировка молнии Тахоа', 'Татуировка интеллекта Тасалио', 'Татуировка холода Тасалио', 'Татуировка силы Нгамаху', 'Татуировка огня Нгамаху',
       'серебряную монету Ямы', 'серебряная монета Ямы', 'Серебряная монета Ямы']
    : ['Sacrificial Heart', 'Heart of Keth', 'Kabala Clan Relic', "Ignagduk's Ghastly Spear", "Blackjaw's Flame Core", "Balbala's Barya", "Count Lachlann's Ring",
       "Asinia's Memorial Key Piece", "Draven's Memorial Key Piece", "Candlemass' Essence", "Candlemass's Essence", 'Candlemass Essence', 'Tattoo of Hinekora', 'Dexterity Tattoo of Tawhoa', 'Lightning Tattoo of Tawhoa', 'Intelligence Tattoo of Tasalio', 'Cold Tattoo of Tasalio', 'Strength Tattoo of Ngamahu', 'Fire Tattoo of Ngamahu', "Yama's Silver Coin"];
  for (const value of protectedNames) {
    for (const variant of source === 'en' ? englishVariants(value) : [value]) {
      lookup.set(spellingKey(variant), variant);
    }
  }
  const alternatives = [...lookup.keys()].sort((a, b) => b.length - a.length)
    .map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/е/g, '[её]').replace(/Е/g, '[ЕЁ]').replace(/'/g, "['’]"));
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
  ["Колодец душ", "The Well of Souls"],
  ["Убежище в зиккурате", "Ziggurat Refuge"],
];

function normalizeSceneName(value: string): string {
  return spellingKey(value.trim()).toLowerCase();
}

type NamePair = readonly [string, string];
const knownNameLookup = new Map<string, NamePair>();
for (const [ru, en, ruAliases, enAliases] of rows) {
  const pair: NamePair = [ru, en];
  for (const alias of [ru, ...ruAliases, ...[en, ...enAliases].flatMap(englishVariants)]) {
    const key = normalizeSceneName(alias);
    if (!knownNameLookup.has(key)) knownNameLookup.set(key, pair);
  }
}
const rawSceneLookup = new Map<string, NamePair>(knownNameLookup);
for (const pair of sceneNames) {
  for (const alias of pair) rawSceneLookup.set(normalizeSceneName(alias), pair);
}

/** Resolve known names from either client language, even in match-interface mode. */
export function localizeRawSceneName(value: string, target: AppLanguage): string {
  const pair = rawSceneLookup.get(normalizeSceneName(value));
  return pair ? pair[target === 'en' ? 1 : 0] : value;
}

export function localizeKnownGameName(value: string, target: AppLanguage): string | undefined {
  const pair = knownNameLookup.get(normalizeSceneName(value));
  return pair?.[target === 'en' ? 1 : 0];
}

export function localizeGameNames(text: string, language: AppLanguage, preference?: GameNamesLanguage): string {
  if (resolveGameNamesLanguage(language, preference) === language) return text;
  const { lookup, pattern } = matchers[language];
  return text.replace(pattern, (match) => {
    const replacement = lookup.get(spellingKey(match));
    return replacement === undefined || spellingKey(replacement) === spellingKey(match) ? match : replacement;
  });
}
