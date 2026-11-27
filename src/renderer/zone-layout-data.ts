// Original schematic topology, not minimap coordinates. Research: CG-L01, target 0.5.5.
type Local = readonly [ru: string, en: string];
export interface LayoutNode { x: number; y: number; label: Local; kind: 'start' | 'landmark' | 'boss' | 'exit' | 'optional' }
export interface LayoutVariant { id: string; name: Local; hint: Local; nodes: LayoutNode[]; edges: [number, number][] }
export interface ZoneLayout { id: string; title: Local; sources: string[]; hints: Local[]; variants: LayoutVariant[] }
const n = (x: number, y: number, kind: LayoutNode['kind'], ru: string, en: string): LayoutNode => ({ x, y, kind, label: [ru, en] });
const start = () => n(160, 210, 'start', 'Вход', 'Entrance');
const codex = 'https://mobalytics.gg/poe-2/guides/campaign-layout-act-1';
const guide = 'https://domistae.github.io/poe2-leveling/poe2_act1_guide.html';
export const ZONE_LAYOUTS: ZoneLayout[] = [
  { id: 'a1_grelwood', title: ['Грельвуд', 'Grelwood'], sources: [guide, 'https://www.youtube.com/watch?v=miL0Ms-VwGI'], hints: [
    ['Река: против течения к Красной Долине.', 'River: follow upstream towards the Red Vale.'],
    ['Светящиеся корни ведут к Древу душ.', 'Glowing roots lead to the Tree of Souls.'],
    ['Ищи грибы у перехода в Мрачные заросли.', 'Look for mushrooms near the Grim Tangle entrance.']
  ], variants: [] },
  { id: 'a1_hunting_grounds', title: ['Охотничьи угодья', 'Hunting Grounds'], sources: [guide, 'https://www.youtube.com/watch?v=miL0Ms-VwGI'], hints: [
    ['Следы крови и туши — ориентир для поиска Колокольщика.', 'Blood trails and carcasses are clues to Crowbell.'],
    ['Дорожный указатель помогает найти фермерские земли.', 'Look for the signpost towards Ogham Farmlands.'],
    ['Рой после ритуала — ориентир к Фрейторну.', 'A swarm after the ritual is a clue to Freythorn.']
  ], variants: [] },
  { id: 'a1_ogham_farmlands', title: ['Фермерские земли Огама', 'Ogham Farmlands'], sources: [codex, guide], hints: [
    ['Ищи завал тележек и дом Уны; обходи препятствия по полю.', 'Look for blocked carts and Una’s house; detour through the field.'],
    ['Если дорога заканчивается тупиком, вернись к развилке.', 'If the road ends, return to the junction.']
  ], variants: [
    { id: 'straight', name: ['Прямая дорога', 'Straight road'], hint: ['Выбирай, если видишь прямую дорогу без явной развилки.', 'Choose when the road is straight with no obvious junction.'], nodes: [start(), n(160,120,'landmark','Дорога','Road'),n(64,78,'landmark','Дом Уны','Una’s house'),n(160,30,'exit','Искать выход','Find exit')], edges: [[0,1],[1,2],[1,3]] },
    { id: 'fork', name: ['Развилка', 'Junction'], hint: ['Проверь ответвления; если тупик, вернись назад.', 'Check branches; return if you hit a dead end.'], nodes: [start(), n(160,132,'landmark','Развилка','Junction'),n(66,68,'landmark','Проверить ветку','Check branch'),n(254,68,'landmark','Проверить ветку','Check branch')], edges: [[0,1],[1,2],[1,3]] }
  ] },
  { id: 'a1_manor_ramparts', title: ['Стены замка', 'Manor Ramparts'], sources: [codex, guide], hints: [
    ['В исследованиях встречается U-образный обход; при тупике вернись к развилке.', 'Community research describes U-shaped routes; return to a junction at a dead end.'],
    ['Виселица — отдельный ориентир для поиска камня поддержки.', 'Look for the gallows as a separate support gem landmark.']
  ], variants: [
    { id: 'left', name: ['Обход слева', 'Left loop'], hint: ['Гипотеза: начальный проход уходит влево; при несовпадении вернись к ориентирам.', 'Hypothesis: the initial passage heads left; fall back to clues if it differs.'], nodes: [start(),n(65,150,'landmark','Обход','Loop'),n(65,50,'landmark','Поворот','Turn'),n(255,50,'exit','Искать выход','Find exit')], edges:[[0,1],[1,2],[2,3]] },
    { id: 'right', name: ['Обход справа','Right loop'], hint: ['Зеркальная гипотеза: начальный проход уходит вправо.', 'Mirrored hypothesis: the initial passage heads right.'], nodes: [start(),n(255,150,'landmark','Обход','Loop'),n(255,50,'landmark','Поворот','Turn'),n(65,50,'exit','Искать выход','Find exit')], edges:[[0,1],[1,2],[2,3]] }
  ] },
  { id: 'a1_mausoleum', title: ['Мавзолей претора', 'Mausoleum of the Praetor'], sources: [codex, 'https://www.definitivguide.com/docs/PoE2/Act%201/Mausoleum%20of%20the%20Praetor'], hints: [
    ['Ищи центральную комнату с круглой площадкой и четырьмя проходами.', 'Look for the central wheel room with four passages.'],
    ['Сначала проверь дальнюю диагональ от входа, затем другую дальнюю сторону.', 'Check the far diagonal from the entrance first, then the other far side.']
  ], variants: [
    { id: 'diagonal', name: ['По диагонали','Diagonal search'], hint: ['При совпадении центрального ориентира проверь дальнюю диагональ.', 'If the central landmark matches, check the far diagonal.'], nodes: [n(65,210,'start','Вход','Entrance'),n(160,120,'landmark','Комната-колесо','Wheel room'),n(255,30,'boss','Искать Дрейвена','Find Draven')], edges:[[0,1],[1,2]] },
    { id: 'alternate', name: ['Другая сторона','Other side'], hint: ['Если первый поиск не удался, проверь другую дальнюю сторону.', 'If the first search fails, check the other far side.'], nodes: [n(65,210,'start','Вход','Entrance'),n(160,120,'landmark','Комната-колесо','Wheel room'),n(65,30,'boss','Искать Дрейвена','Find Draven')], edges:[[0,1],[1,2]] }
  ] }
];
export function findZoneLayout(id: string | null): ZoneLayout | undefined { return ZONE_LAYOUTS.find(layout => layout.id === id); }
