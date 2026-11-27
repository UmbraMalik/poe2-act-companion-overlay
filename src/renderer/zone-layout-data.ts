// Image names from Exile-UI Act-Decoder file-list 2.json; not a complete seed catalogue.
export const LAYOUT_IMAGE_ROOT = 'https://raw.githubusercontent.com/Lailloken/Exile-UI/main/img/GUI/act-decoder/zones%202/';
export interface ZoneLayout { readonly id: string; readonly areaId: string; readonly title: readonly [string, string]; readonly images: readonly string[] }
export const ZONE_LAYOUTS: readonly ZoneLayout[] = [
  {"id": "a1_hunting_grounds", "areaId": "g1_11", "title": ["Охотничьи угодья", "Hunting Grounds"], "images": ["g1_11 1.jpg", "g1_11 2.jpg"]},
  {"id": "a1_freythorn", "areaId": "g1_12", "title": ["Фрейторн", "Freythorn"], "images": ["g1_12 1.jpg", "g1_12 2.jpg"]},
  {"id": "a1_ogham_farmlands", "areaId": "g1_13_1", "title": ["Фермерские земли Огама", "Ogham Farmlands"], "images": ["g1_13_1 1_1.jpg", "g1_13_1 2_1_1.jpg", "g1_13_1 2_1_2.jpg", "g1_13_1 2_1_3.jpg", "g1_13_1 2_2_1.jpg", "g1_13_1 2_2_2.jpg", "g1_13_1 2_3_1.jpg", "g1_13_1 2_3_2.jpg", "g1_13_1 x.jpg", "g1_13_1 1.jpg", "g1_13_1 2.jpg", "g1_13_1 2_1.jpg", "g1_13_1 2_2.jpg", "g1_13_1 2_3.jpg"]},
  {"id": "a1_ogham_village", "areaId": "g1_13_2", "title": ["Деревня Огам", "Ogham Village"], "images": ["g1_13_2 1_1_1.jpg", "g1_13_2 1_2_1.jpg", "g1_13_2 1_2_2.jpg", "g1_13_2 1_2_3.jpg", "g1_13_2 2_1.jpg", "g1_13_2 2_2.jpg", "g1_13_2 2_3.jpg", "g1_13_2 1.jpg", "g1_13_2 1_1.jpg", "g1_13_2 1_2.jpg", "g1_13_2 2.jpg"]},
  {"id": "a1_manor_ramparts", "areaId": "g1_14", "title": ["Стены замка", "Manor Ramparts"], "images": ["g1_14 1_1.jpg", "g1_14 2_1.jpg", "g1_14 3_1.jpg", "g1_14 4_1.jpg", "g1_14 1.jpg", "g1_14 2.jpg", "g1_14 3.jpg", "g1_14 4.jpg"]},
  {"id": "a1_ogham_manor", "areaId": "g1_15", "title": ["Замок Огам", "Ogham Manor"], "images": ["g1_15 1_1_1_1.jpg", "g1_15 2_1_1_1.jpg", "g1_15 3_1_1_1.jpg", "g1_15 x_x.jpg", "g1_15 1.jpg", "g1_15 1_1.jpg", "g1_15 1_1_1.jpg", "g1_15 2.jpg", "g1_15 2_1.jpg", "g1_15 2_1_1.jpg", "g1_15 3.jpg", "g1_15 3_1.jpg", "g1_15 3_1_1.jpg"]},
  {"id": "a1_clearfell", "areaId": "g1_2", "title": ["Клирфелл", "Clearfell"], "images": ["g1_2 1_1.jpg", "g1_2 2_1.jpg", "g1_2 3_1.jpg", "g1_2 3_2.jpg", "g1_2 3_3.jpg", "g1_2 1.jpg", "g1_2 2.jpg", "g1_2 3.jpg"]},
  {"id": "a1_mud_burrow", "areaId": "g1_3", "title": ["Грязевая нора", "Mud Burrow"], "images": ["g1_3 1.jpg", "g1_3 2.jpg"]},
  {"id": "a1_grelwood", "areaId": "g1_4", "title": ["Грельвуд", "Grelwood"], "images": ["g1_4 1.jpg", "g1_4 2.jpg", "g1_4 3.jpg"]},
  {"id": "a1_red_vale", "areaId": "g1_5", "title": ["Красная Долина", "The Red Vale"], "images": ["g1_5 1_1_1.jpg", "g1_5 1_2_1.jpg", "g1_5 1_3_1.jpg", "g1_5 1_4_1.jpg", "g1_5 1_5_1.jpg", "g1_5 1_6_1.jpg", "g1_5 1_7_1.jpg", "g1_5 1_8_1.jpg", "g1_5 1.jpg", "g1_5 1_1.jpg", "g1_5 1_2.jpg", "g1_5 1_3.jpg", "g1_5 1_4.jpg", "g1_5 1_5.jpg", "g1_5 1_6.jpg", "g1_5 1_7.jpg", "g1_5 1_8.jpg"]},
  {"id": "a1_grim_tangle", "areaId": "g1_6", "title": ["Мрачные заросли", "Grim Tangle"], "images": ["g1_6 1_1_1.jpg", "g1_6 1_1_2.jpg", "g1_6 1_2_1.jpg", "g1_6 1_2_2.jpg", "g1_6 1.jpg", "g1_6 1_1.jpg", "g1_6 1_2.jpg"]},
  {"id": "a1_cemetery", "areaId": "g1_7", "title": ["Кладбище Вечных", "Cemetery of the Eternals"], "images": ["g1_7 1.jpg", "g1_7 2.jpg", "g1_7 3.jpg"]},
  {"id": "a1_mausoleum", "areaId": "g1_8", "title": ["Мавзолей претора", "Mausoleum of the Praetor"], "images": ["g1_8 1_1.jpg", "g1_8 1_2.jpg", "g1_8 2_1.jpg", "g1_8 3_1.jpg", "g1_8 3_2.jpg", "g1_8 4_1.jpg", "g1_8 5_1.jpg", "g1_8 5_2.jpg", "g1_8 x_x.jpg", "g1_8 1.jpg", "g1_8 2.jpg", "g1_8 3.jpg", "g1_8 4.jpg", "g1_8 5.jpg", "g1_8 x.jpg"]},
  {"id": "a1_tomb_of_the_consort", "areaId": "g1_9", "title": ["Супружеская гробница", "Tomb of the Consort"], "images": ["g1_9 1_1.jpg", "g1_9 1_2.jpg", "g1_9 1_3.jpg", "g1_9 1.jpg"]},
];
export function findZoneLayout(id: string | null): ZoneLayout | undefined { return ZONE_LAYOUTS.find(zone => zone.id === id); }
export function layoutImageUrl(filename: string): string {
  if (!ZONE_LAYOUTS.some(zone => zone.images.includes(filename))) throw new Error("Unknown layout image");
  return LAYOUT_IMAGE_ROOT + encodeURIComponent(filename);
}
