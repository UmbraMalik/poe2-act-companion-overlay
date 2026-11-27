// Original schematic topology, not minimap coordinates. Research: CG-L01, target 0.5.5.
import { mirrorVariant, validateLayout, type LayoutNode, type LayoutVariant, type ZoneLayout } from './zone-layout-engine';
import { ACT1_ADDITIONAL_LAYOUTS } from './zone-layout-act1';
export type { LayoutNode, LayoutVariant, ZoneLayout } from './zone-layout-engine';
const fallback = ['Если форма не совпадает, проверь другие ветки.', 'If the layout differs, explore other branches.'] as const;
const rampartsLeft: LayoutVariant = { id: 'left', verification: 'hypothesis', name: ['Обход слева', 'Left loop'], hint: ['Гипотеза: начальный проход уходит влево; при несовпадении вернись к ориентирам.', 'Hypothesis: the initial passage heads left; fall back to clues if it differs.'], nodes: [
  {x:160,y:210,kind:'start',label:['Вход','Entrance']}, {x:65,y:150,kind:'landmark',label:['Обход','Loop']}, {x:65,y:50,kind:'landmark',label:['Поворот','Turn']}, {x:255,y:50,kind:'exit',label:['Искать выход','Find exit']}
], edges:[[0,1],[1,2],[2,3]] };
const n = (x: number, y: number, kind: LayoutNode['kind'], ru: string, en: string): LayoutNode => ({ x, y, kind, label: [ru, en] });
const start = () => n(160, 210, 'start', 'Вход', 'Entrance');
const codex = 'https://mobalytics.gg/poe-2/guides/campaign-layout-act-1';
const guide = 'https://domistae.github.io/poe2-leveling/poe2_act1_guide.html';
const PILOT_ZONE_LAYOUTS: ZoneLayout[] = [
  { id: 'a1_grelwood', gameVersion:'0.5.5', mode:'landmarks', verification:'source-supported', fallback, title: ['Грельвуд', 'Grelwood'], sources: [guide, 'https://www.youtube.com/watch?v=miL0Ms-VwGI'], hints: [
    ['Река: против течения к Красной Долине.', 'River: follow upstream towards the Red Vale.'],
    ['Светящиеся корни ведут к Древу душ.', 'Glowing roots lead to the Tree of Souls.'],
    ['Ищи грибы у перехода в Мрачные заросли.', 'Look for mushrooms near the Grim Tangle entrance.']
  ], landmarks: [
    {clue:['Река','River'], target:['Красная Долина','Red Vale'], kind:'exit', hint:['Против течения.','Follow upstream.']},
    {clue:['Светящиеся корни','Glowing roots'], target:['Древо душ','Tree of Souls'], kind:'landmark', hint:['Следуй вдоль корней.','Follow the roots.']},
    {clue:['Грибы','Mushrooms'], target:['Мрачные заросли','Grim Tangle'], kind:'exit', hint:['Ищи переход поблизости.','Look for the entrance nearby.']}
  ], variants: [] },
  { id: 'a1_hunting_grounds', gameVersion:'0.5.5', mode:'landmarks', verification:'source-supported', fallback, title: ['Охотничьи угодья', 'Hunting Grounds'], sources: [guide, 'https://www.youtube.com/watch?v=miL0Ms-VwGI'], hints: [
    ['Следы крови и туши — ориентир для поиска Колокольщика.', 'Blood trails and carcasses are clues to Crowbell.'],
    ['Дорожный указатель помогает найти фермерские земли.', 'Look for the signpost towards Ogham Farmlands.'],
    ['Рой после ритуала — ориентир к Фрейторну.', 'A swarm after the ritual is a clue to Freythorn.']
  ], landmarks: [
    {clue:['Следы крови и туши','Blood trails and carcasses'], target:['Колокольщик','Crowbell'], kind:'boss', hint:['Проверь следы.','Follow the clues.']},
    {clue:['Дорожный указатель','Signpost'], target:['Фермерские земли Огама','Ogham Farmlands'], kind:'exit', hint:['Ищи указатель.','Look for the signpost.']},
    {clue:['Рой после ритуала','Swarm after the ritual'], target:['Фрейторн','Freythorn'], kind:'exit', hint:['Следи за роем.','Watch the swarm.']}
  ], variants: [] },
  { id: 'a1_ogham_farmlands', gameVersion:'0.5.5', mode:'pattern', verification:'hypothesis', fallback, title: ['Фермерские земли Огама', 'Ogham Farmlands'], sources: [codex, guide], hints: [
    ['Ищи завал тележек и дом Уны; обходи препятствия по полю.', 'Look for blocked carts and Una’s house; detour through the field.'],
    ['Если дорога заканчивается тупиком, вернись к развилке.', 'If the road ends, return to the junction.']
  ], variants: [
    { id: 'straight', verification: 'hypothesis', name: ['Прямая дорога', 'Straight road'], hint: ['Выбирай, если видишь прямую дорогу без явной развилки.', 'Choose when the road is straight with no obvious junction.'], nodes: [start(), n(160,120,'landmark','Дорога','Road'),n(64,78,'reward','Искать дом Уны','Find Una’s house'),n(160,30,'exit','Искать выход','Find exit')], edges: [[0,1],[1,2],[1,3]] },
    { id: 'fork', verification: 'hypothesis', name: ['Развилка', 'Junction'], hint: ['Проверь ответвления; если тупик, вернись назад.', 'Check branches; return if you hit a dead end.'], nodes: [start(), n(160,132,'landmark','Развилка','Junction'),n(66,68,'landmark','Проверить ветку','Check branch'),n(254,68,'landmark','Проверить ветку','Check branch')], edges: [[0,1],[1,2,'connection'],[1,3,'connection']] }
  ] },
  { id: 'a1_manor_ramparts', gameVersion:'0.5.5', mode:'pattern', verification:'hypothesis', fallback, title: ['Стены замка', 'Manor Ramparts'], sources: [codex, guide], hints: [
    ['В исследованиях встречается U-образный обход; при тупике вернись к развилке.', 'Community research describes U-shaped routes; return to a junction at a dead end.'],
    ['Виселица — отдельный ориентир для поиска камня поддержки.', 'Look for the gallows as a separate support gem landmark.']
  ], variants: [
    rampartsLeft,
    mirrorVariant(rampartsLeft, { id:'right', name:['Обход справа','Right loop'], hint:['Зеркальная гипотеза: начальный проход уходит вправо.', 'Mirrored hypothesis: the initial passage heads right.'] })
  ] },
  { id: 'a1_mausoleum', gameVersion:'0.5.5', mode:'pattern', verification:'hypothesis', fallback, title: ['Мавзолей претора', 'Mausoleum of the Praetor'], sources: [codex, 'https://www.definitivguide.com/docs/PoE2/Act%201/Mausoleum%20of%20the%20Praetor'], hints: [
    ['Ищи центральную комнату с круглой площадкой и четырьмя проходами.', 'Look for the central wheel room with four passages.'],
    ['Сначала проверь дальнюю диагональ от входа, затем другую дальнюю сторону.', 'Check the far diagonal from the entrance first, then the other far side.']
  ], variants: [
    { id: 'diagonal', verification: 'hypothesis', name: ['По диагонали','Diagonal search'], hint: ['При совпадении центрального ориентира проверь дальнюю диагональ.', 'If the central landmark matches, check the far diagonal.'], nodes: [n(65,210,'start','Вход','Entrance'),n(160,120,'landmark','Комната-колесо','Wheel room'),n(255,30,'boss','Искать Дрейвена','Find Draven')], edges:[[0,1],[1,2]] },
    { id: 'alternate', verification: 'hypothesis', name: ['Другая сторона','Other side'], hint: ['Если первый поиск не удался, проверь другую дальнюю сторону.', 'If the first search fails, check the other far side.'], nodes: [n(65,210,'start','Вход','Entrance'),n(160,120,'landmark','Комната-колесо','Wheel room'),n(65,30,'boss','Искать Дрейвена','Find Draven')], edges:[[0,1],[1,2]] }
  ] }
];
// Only direct on-foot connections established in CG-L01; no teleport or recommended next goal.
const exits: Record<string, string[]> = {
  a0_riverbank_miller: ['a1_clearfell_encampment'],
  a1_clearfell_encampment: ['a1_clearfell'],
  a1_clearfell: ['a1_clearfell_encampment','a1_mud_burrow','a1_grelwood'],
  a1_mud_burrow: ['a1_clearfell'],
  a1_grelwood: ['a1_clearfell','a1_red_vale','a1_grim_tangle'],
  a1_red_vale: ['a1_grelwood'],
  a1_grim_tangle: ['a1_grelwood','a1_cemetery'],
  a1_cemetery: ['a1_grim_tangle','a1_tomb_of_the_consort','a1_mausoleum','a1_hunting_grounds'],
  a1_tomb_of_the_consort: ['a1_cemetery'], a1_mausoleum: ['a1_cemetery'],
  a1_hunting_grounds: ['a1_cemetery','a1_freythorn','a1_ogham_farmlands'],
  a1_freythorn: ['a1_hunting_grounds'],
  a1_ogham_farmlands: ['a1_hunting_grounds','a1_ogham_village'],
  a1_ogham_village: ['a1_ogham_farmlands','a1_manor_ramparts'],
  a1_manor_ramparts: ['a1_ogham_village','a1_ogham_manor'],
  a1_ogham_manor: ['a1_manor_ramparts']
};
const records = new Map([...PILOT_ZONE_LAYOUTS, ...ACT1_ADDITIONAL_LAYOUTS].map(z => [z.id,z]));
export const ZONE_LAYOUTS: ZoneLayout[] = Object.entries(exits).map(([id, targets]) => {
  const layout = records.get(id)!;
  return { ...layout, physicalExits: targets.map(zoneId => ({zoneId,label:records.get(zoneId)!.title})) };
});
// Invalid authored data is excluded rather than crashing the layout window.
const validLayouts = new Map(ZONE_LAYOUTS.filter(layout => !validateLayout(layout).length).map(layout => [layout.id, layout]));
export const AVAILABLE_ZONE_LAYOUTS = [...validLayouts.values()];
export function findZoneLayout(id: string | null): ZoneLayout | undefined { return id === null ? undefined : validLayouts.get(id); }
