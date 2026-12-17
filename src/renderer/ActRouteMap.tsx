import type { GameNamesLanguage } from '../shared/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getGuideView } from '../i18n/data';
import type { AppLanguage, GuideEntry, GuideZoneProgress } from '../shared/types';
import { RouteCardBonusPanel, type RouteCardBonusModel } from './RouteCardBonuses';
import { UiIcon, type UiIconName } from './UiIcon';
import { getRouteListStatusLabel, getRouteListTaskIcon, hasUnclaimedVisitedBonus } from './route-list-polish';
import { buildReleaseActConnections, buildReleaseActPositions, buildRoutePath, getRouteArrowAngle, insetMapPoint, normalizedName, resolveRouteDirection, resolveActSixDreamGate, resolveAtlasRouteChoices } from './act-route-direction';

type RouteMapStatus = 'current' | 'missed' | 'completed' | 'visited' | 'pending';

export interface RouteMapZone {
  entry: { guide: GuideEntry; status: RouteMapStatus };
  routeCardTitle: string;
  recommendedLevelLabel: string;
  allRouteLabels: string[];
  bonusRewards: RouteCardBonusModel[];
}

interface ActRouteMapProps {
  language: AppLanguage;
  names?: GameNamesLanguage;
  act: 1 | 2 | 3 | 4 | 5 | 6;
  zones: RouteMapZone[];
  currentGuideId: string | null;
  matchingIds: string[];
  canLocateCurrent: boolean;
  onLocateCurrent: () => void;
  onShowList: () => void;
  visitedIds?: ReadonlySet<string>;
  zoneProgress?: Readonly<Record<string, GuideZoneProgress>>;
  bonusPulse?: { token: number; ids: readonly string[] };
}

/* Hand-authored positions form a ROUTE DIAGRAM, not the geographic map of PoE 2.
 * Edges between main zones are taken from guide.next_zone_ru, not invented from positions.
 * The optional Mud Burrow branch is explicitly marked as a side area. */
const ACT_ONE_POSITIONS: Record<string, readonly [number, number]> = {
  a0_riverbank_miller: [13, 83],
  a1_clearfell_encampment: [27, 75],
  a1_clearfell: [35, 61],
  a1_mud_burrow: [27, 49],
  a1_grelwood: [46, 66],
  a1_red_vale: [61, 77],
  a1_grim_tangle: [51, 51],
  a1_cemetery: [63, 41],
  a1_tomb_of_the_consort: [74, 32],
  a1_mausoleum: [86, 40],
  a1_hunting_grounds: [73, 52],
  a1_freythorn: [84, 61],
  a1_ogham_farmlands: [88, 73],
  a1_ogham_village: [74, 16],
  a1_manor_ramparts: [86, 13],
  a1_ogham_manor: [93, 23]
};

/* Act 2 desert ROUTE DIAGRAM: locations and branching are sourced from
 * src/data/guide.json; these hand-authored coordinates are not game geography.
 * The two optional/side areas remain visible but are visually differentiated. */
const ACT_TWO_POSITIONS: Record<string, readonly [number, number]> = {
  a2_vastiri_outskirts: [13, 77],
  a2_ardura_caravan: [24, 67],
  a2_mawdun_quarry: [34, 80],
  a2_mawdun_mine: [44, 69],
  a2_traitors_passage: [54, 79],
  a2_halani_gates: [65, 69],
  a2_mastodon_badlands: [75, 79],
  a2_lightless_passage: [87, 65],
  a2_trial_of_the_sekhemas: [51, 55],
  a2_bone_pits: [76, 52],
  a2_keth: [65, 41],
  a2_lost_city: [54, 46],
  a2_buried_shrines: [45, 34],
  a2_valley_titans: [33, 44],
  a2_titan_grotto: [24, 30],
  a2_deshar_early: [38, 18],
  a2_path_of_mourning: [54, 25],
  a2_spires_deshar: [67, 15],
  a2_dreadnought: [84, 28]
};

/* Act 3 jungle/ruins ROUTE DIAGRAM, keyed to the 17 areas in guide.json.
 * Coordinates are illustrative, never inferred as real in-game positions.
 * The Temple of Chaos is shown as an optional diversion. */
const ACT_THREE_POSITIONS: Record<string, readonly [number, number]> = {
  a3_sandswept_marsh: [12, 78],
  a3_ziggurat_encampment: [23, 67],
  a3_jungle_ruins: [34, 77],
  a3_venom_crypts: [43, 65],
  a3_infested_barrens: [54, 77],
  a3_chimera_wetlands: [64, 66],
  a3_temple_of_chaos: [84, 79],
  a3_jiquani_machinarium: [76, 55],
  a3_jiquani_sanctum: [87, 43],
  a3_matlan_waterways: [72, 32],
  a3_azak_bog: [59, 43],
  a3_drowned_city: [48, 30],
  a3_molten_vault: [36, 41],
  a3_apex_of_filth: [24, 29],
  a3_temple_kopec: [38, 17],
  a3_vaal_heart: [55, 22],
  a3_black_chambers: [74, 13]
};

/* Act 4 archipelago: the islands are grouped as a PROGRESSION diagram,
 * not a geographic reproduction of the in-game chart. The port of
 * Kingsmarch is the return hub between voyages. */
const ACT_FOUR_POSITIONS: Record<string, readonly [number, number]> = {
  a4_kingsmarch: [48, 84],
  a4_whakapanu_island: [30, 81],
  a4_singing_caverns: [20, 69],
  a4_isle_of_screams: [20, 49],
  a4_abandoned_prison: [32, 44],
  a4_solitary_chambers: [43, 55],
  a4_isle_of_kin: [58, 69],
  a4_volcanic_warrens: [73, 81],
  a4_eye_hinekora: [80, 64],
  a4_halls_of_the_dead: [86, 50],
  a4_trial_of_ancestors: [74, 39],
  a4_kids_bay: [62, 29],
  a4_journeys_end: [51, 17],
  a4_plunders_point: [37, 17],
  a4_arastas: [24, 25],
  a4_excavation: [37, 32],
  a4_ngakanu: [50, 41],
  a4_heart_of_the_tribe: [62, 51]
};

function mapLabel(language: AppLanguage, ru: string, en: string) {
  return language === 'ru' ? ru : en;
}

function getMapGuideList(guide: GuideEntry, language: AppLanguage, key: string, names?: GameNamesLanguage): string[] {
  const details = getGuideView(guide, language, names)?.details;
  if (!details || Array.isArray(details)) return [];
  const values = (details as Record<string, unknown>)[key];
  return Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string') : [];
}

export function ActRouteMap({ language, names, act, zones, currentGuideId, matchingIds, canLocateCurrent, onLocateCurrent, onShowList, visitedIds, zoneProgress, bonusPulse }: ActRouteMapProps) {
  const mapPositions = act >= 5 ? buildReleaseActPositions(zones.map(zone => zone.entry.guide)) : act === 4 ? ACT_FOUR_POSITIONS : act === 3 ? ACT_THREE_POSITIONS : act === 2 ? ACT_TWO_POSITIONS : ACT_ONE_POSITIONS;
  const activeZone = zones.find(({ entry }) => entry.guide.id === currentGuideId)
    ?? zones.find(({ entry }) => entry.status === 'current')
    ?? null;
  const liveId = activeZone?.entry.guide.id ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(liveId);
  const [userSelected, setUserSelected] = useState(false);
  const infoScrollRef = useRef<HTMLDivElement>(null);

  // Follow live position until the user chooses another location manually.
  useEffect(() => {
    if (!userSelected) setSelectedId(liveId);
  }, [liveId, userSelected]);

  const byId = useMemo(() => new Map(zones.map((zone) => [zone.entry.guide.id, zone])), [zones]);
  const byName = useMemo(() => new Map(zones.map((zone) => [normalizedName(zone.entry.guide.zone_ru), zone])), [zones]);
  const selected = (selectedId ? byId.get(selectedId) : undefined) ?? activeZone ?? zones[0] ?? null;
  const selectedZoneId = selected?.entry.guide.id;
  useEffect(() => { if (infoScrollRef.current) infoScrollRef.current.scrollTop = 0; }, [selectedZoneId]);
  const matches = new Set(matchingIds);
  const wasVisited = (zone: RouteMapZone) => visitedIds?.has(zone.entry.guide.id) ?? (zone.entry.status === 'visited' || zone.entry.status === 'completed');
  const mappedZones = zones.filter((zone) => Boolean(mapPositions[zone.entry.guide.id]));
  const visitedCount = mappedZones.filter(wasVisited).length;
  const allBonuses = mappedZones.flatMap((zone) => zone.bonusRewards);
  const doneBonuses = allBonuses.filter((bonus) => bonus.done).length;
  const unclaimedCount = mappedZones.filter((zone) => hasUnclaimedVisitedBonus(wasVisited(zone), zone.entry.status, zone.bonusRewards)).length;
  const { originId, nextId, isPreview } = resolveRouteDirection(
    selected?.entry.guide ?? null, liveId, byName
  );
  const gate = resolveActSixDreamGate(visitedIds ?? new Set<string>(), liveId, zoneProgress);
  const choices = resolveAtlasRouteChoices(originId, nextId, new Set(byId.keys()), gate);
  const nextZones = choices.nextIds.flatMap(id => {
    const zone = byId.get(id);
    return zone ? [zone] : [];
  });
  const directionFrom = originId ? mapPositions[originId] : undefined;
  const nextLabel = choices.kind === 'dreams'
    ? (choices.nextIds.length === 3 ? mapLabel(language, 'Три сна — в любом порядке', 'Three dreams — any order') : mapLabel(language, 'Оставшиеся сны', 'Remaining dreams'))
    : choices.kind === 'verify'
      ? mapLabel(language, 'Проверь спасения → Сон Орианы', 'Verify rescues → Oriana’s Dream')
      : choices.kind === 'return'
      ? mapLabel(language, 'Вернуться через один из двух выходов', 'Return through either exit')
      : nextZones[0]?.routeCardTitle;

  const connections = useMemo(() => {
    if (act === 5 || act === 6) return buildReleaseActConnections(act, zones.map(zone => zone.entry.guide));
    const edges: { from: string; to: string; kind: 'route' | 'side' | 'voyage' }[] = [];
    const uniqueEdges = new Set<string>();
    for (const zone of zones) {
      // The Temple of Chaos returns to the wetlands; render its optional
      // branch only once, from the wetlands, to avoid overlapping lines.
      if (act === 3 && zone.entry.guide.id === 'a3_temple_of_chaos') continue;
      const to = byName.get(normalizedName(zone.entry.guide.next_zone_ru));
      if (to && zone.entry.guide.id !== to.entry.guide.id) {
        const key = `${zone.entry.guide.id}:${to.entry.guide.id}`;
        if (!uniqueEdges.has(key)) {
          const isActTwoSide = act === 2 && (
            zone.entry.guide.id === 'a2_lightless_passage' ||
            zone.entry.guide.id === 'a2_trial_of_the_sekhemas' ||
            to.entry.guide.id === 'a2_lightless_passage'
          );
          const isActThreeSide = act === 3 && (
            zone.entry.guide.id === 'a3_temple_of_chaos' ||
            to.entry.guide.id === 'a3_temple_of_chaos'
          );
          edges.push({ from: zone.entry.guide.id, to: to.entry.guide.id, kind: isActTwoSide || isActThreeSide ? 'side' : 'route' });
          uniqueEdges.add(key);
        }
      }
    }
    // One known side-area branch; never imply clearing it is necessary.
    if (byId.has('a1_clearfell') && byId.has('a1_mud_burrow')) {
      edges.push({ from: 'a1_clearfell', to: 'a1_mud_burrow', kind: 'side' });
    }
    // The main guide points directly to the Bone Pits. Retain the optional
    // Lightless Passage detour on the atlas without making it the next step.
    if (act === 2 && byId.has('a2_mastodon_badlands') && byId.has('a2_lightless_passage')) {
      const key = 'a2_mastodon_badlands:a2_lightless_passage';
      if (!uniqueEdges.has(key)) {
        edges.push({ from: 'a2_mastodon_badlands', to: 'a2_lightless_passage', kind: 'side' });
      }
    }
    // Optional Temple of Chaos: expose its detour from Chimera Wetlands,
    // without asserting that it is required for the main campaign path.
    if (act === 3 && byId.has('a3_chimera_wetlands') && byId.has('a3_temple_of_chaos')) {
      edges.push({ from: 'a3_chimera_wetlands', to: 'a3_temple_of_chaos', kind: 'side' });
    }
    // The Act 4 guide sends players back to Kingsmarch after Singing Caverns,
    // and then onward to Isle of Screams. This dashed sea leg is a route
    // diagram link, NOT a claim about direct geographic adjacency.
    if (act === 4 && byId.has('a4_kingsmarch') && byId.has('a4_isle_of_screams')) {
      edges.push({ from: 'a4_kingsmarch', to: 'a4_isle_of_screams', kind: 'voyage' });
    }
    return edges;
  }, [act, zones, byId, byName]);

  if (!mappedZones.length) {
    return (
      <section className="companion-block act-atlas-empty">
        <h3>{mapLabel(language, `Акт ${act} · подготовка 1.0`, `Act ${act} · 1.0 preview`)}</h3>
        <p className="helper-text">{mapLabel(language,
          'Карта подготовлена. После выхода обновления добавим реальные зоны, переходы и бонусы из игрового лога. Сейчас маршрут не выдумываем.',
          'Map shell is ready. Actual zones, transitions and rewards will be added after verification in game logs. No speculative route is shown.'
        )}</p>
        <button type="button" className="button-secondary" onClick={onShowList}>
          <UiIcon name="menu" /> {mapLabel(language, 'Открыть список', 'Open list')}
        </button>
      </section>
    );
  }

  const selectedView = selected ? getGuideView(selected.entry.guide, language, names) : null;
  const goalLines = selectedView?.checklist?.length ? selectedView.checklist.map((item) => item.text) : selected?.allRouteLabels ?? [];
  const importantLines = selectedView?.important ?? [];
  const skipLines = selectedView?.skip ?? [];
  const speedLines = selected ? getMapGuideList(selected.entry.guide, language, 'overlay_speedrun', names) : [];
  const bossLines = selectedView?.bossTips ?? [];
  const selectedIsLive = Boolean(selected && selected.entry.guide.id === liveId);
  const selectedHasUnclaimed = Boolean(selected && hasUnclaimedVisitedBonus(wasVisited(selected), selected.entry.status, selected.bonusRewards));
  const sections: { key: string; icon: UiIconName; title: string; lines: string[] }[] = [
    { key: 'important', icon: 'alert-triangle', title: mapLabel(language, 'Важно', 'Important'), lines: importantLines },
    { key: 'speedrun', icon: 'zap', title: mapLabel(language, 'Спидран', 'Speedrun'), lines: speedLines },
    { key: 'skip', icon: 'skip-forward', title: mapLabel(language, 'Пропустить', 'Skip'), lines: skipLines },
    { key: 'boss', icon: 'swords', title: mapLabel(language, 'Советы по боссу', 'Boss tips'), lines: bossLines }
  ];

  return (
    <section className={`companion-block act-atlas ${act === 6 ? 'is-act-release is-act-six' : act === 5 ? 'is-act-release is-act-five' : act === 4 ? 'is-act-four' : act === 3 ? 'is-act-three' : act === 2 ? 'is-act-two' : 'is-act-one'}`} aria-label={mapLabel(language, `Схема маршрута Акта ${act}`, `Act ${act} route diagram`)}>
      <div className="act-atlas-header">
        <div>
          <strong>{mapLabel(language, `Карта маршрута · Акт ${act}`, `Route map · Act ${act}`)}</strong>
          <small>{mapLabel(language, 'Схема прохождения — расположение условное, не игровой атлас', 'Progression diagram — positions are illustrative, not the in-game atlas')}</small>
        </div>
        <div className="act-atlas-header-actions">
          <button type="button" className="button-secondary" disabled={!canLocateCurrent} onClick={onLocateCurrent}>
            <UiIcon name="compass" /> {mapLabel(language, 'Где я', 'My location')}
          </button>
          <button type="button" className="button-secondary" onClick={onShowList}>
            <UiIcon name="menu" /> {mapLabel(language, 'Список', 'List')}
          </button>
        </div>
      </div>
      <div className="act-atlas-overview">
        <div><small>{mapLabel(language, 'Посещено зон', 'Zones visited')}</small><strong>{visitedCount} / {mappedZones.length}</strong></div>
        <div><small>{mapLabel(language, 'Бонусы получены', 'Bonuses claimed')}</small><strong>{doneBonuses} / {allBonuses.length}</strong></div>
        <div className={unclaimedCount ? 'has-unclaimed' : undefined}><small>{mapLabel(language, 'Зон с неполученными бонусами после посещения', 'Visited zones with unclaimed bonuses')}</small><strong>{unclaimedCount}</strong></div>
      </div>
      <div className="act-atlas-layout">
        <div className="act-atlas-map-column">
          <div className="act-atlas-location-strip" aria-live="polite">
            <span className={isPreview ? 'is-preview' : undefined}><b>{isPreview ? mapLabel(language, 'ВЫБРАНО', 'SELECTED') : mapLabel(language, 'ВЫ ЗДЕСЬ', 'YOU ARE HERE')}</b><strong>{selected?.routeCardTitle ?? '—'}</strong></span>
            <span><b>{mapLabel(language, 'СЛЕДУЮЩИЙ ПЕРЕХОД', 'NEXT IN GUIDE')}</b><strong>{nextLabel ?? (selectedView?.nextZoneName || '—')}</strong></span>
          </div>
        <div className="act-atlas-scroll" role="group" aria-label={mapLabel(language, 'Интерактивная карта маршрута. Весь акт виден сразу.', 'Interactive route map. The entire act is visible at once.')}>
          <div className="act-atlas-canvas">
            <svg className="act-atlas-edges" viewBox="0 0 1000 740" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <defs>
                <marker id="act-atlas-next-arrow" markerUnits="userSpaceOnUse" markerWidth="28" markerHeight="28" refX="14" refY="14" orient="auto"><path d="M4 4L23 14L4 24L10 14Z" fill="#ffe2a3" stroke="#533414" strokeWidth="2" strokeLinejoin="round"/></marker>
              </defs>
              {connections.map((edge) => {
                const a = mapPositions[edge.from];
                const b = mapPositions[edge.to];
                if (!a || !b) return null;
                return <path key={`${edge.from}:${edge.to}`} className={`act-atlas-edge ${edge.kind === 'side' ? ' is-side' : edge.kind === 'voyage' ? ' is-voyage' : edge.kind === 'branch' ? ' is-branch' : edge.kind === 'gate' && !gate.gateConfirmed ? ' is-gated' : ''}`} d={buildRoutePath(a, b)} />;
              })}
              {/* Draw last, with the arrow halfway between nodes rather than under the destination marker. */}
              {directionFrom && choices.kind !== 'verify' && choices.nextIds.map(id => {
                const target = mapPositions[id];
                return target ? <path key={id}
                  className={`act-atlas-edge ${choices.kind === 'single' ? 'is-recommended' : 'is-choice'}`}
                  d={buildRoutePath(directionFrom, target, choices.kind === 'single')}
                  markerMid={choices.kind === 'single' ? 'url(#act-atlas-next-arrow)' : undefined} /> : null;
              })}
            </svg>
            {zones.map((zone) => {
              const id = zone.entry.guide.id;
              const originalPoint = mapPositions[id];
              if (!originalPoint) return null;
              const point = insetMapPoint(originalPoint);
              const isCurrent = id === liveId;
              const isNext = choices.nextIds.includes(id) && choices.kind === 'single';
              const nextArrowAngle = isNext && !isCurrent ? getRouteArrowAngle(directionFrom, originalPoint) : null;
              const isChoice = (choices.kind === 'dreams' || choices.kind === 'return') && choices.nextIds.includes(id);
              const isSelected = selected?.entry.guide.id === id;
              const isMatch = matches.has(id);
              const bonusCount = zone.bonusRewards.length;
              const bonusDone = bonusCount > 0 && zone.bonusRewards.every((bonus) => bonus.done);
              const collectedCount = zone.bonusRewards.filter((bonus) => bonus.done).length;
              const hasUnclaimed = hasUnclaimedVisitedBonus(wasVisited(zone), zone.entry.status, zone.bonusRewards);
              const pulseBonus = bonusPulse && zone.bonusRewards.some((bonus) => bonus.done && bonusPulse.ids.includes(bonus.id));
              const edgeClasses = [
                point[0] > 70 && 'edge-right',
                point[0] < 27 && 'edge-left',
                point[1] > 70 && 'edge-bottom',
                point[1] < 22 && 'edge-top'
              ].filter(Boolean).join(' ');
              return (
                <button
                  key={id}
                  type="button"
                  data-click-feedback="off"
                  style={{ left: `${point[0]}%`, top: `${point[1]}%` }}
                  className={[
                    'act-atlas-node',
                    `status-${zone.entry.status}`,
                    isCurrent && 'is-live',
                    hasUnclaimed && 'has-unclaimed',
                    isNext && 'is-next',
                    isChoice && 'is-route-choice',
                    isSelected && 'is-selected',
                    !isMatch && 'is-filtered',
                    edgeClasses
                  ].filter(Boolean).join(' ')}
                  aria-pressed={isSelected}
                  aria-label={`${zone.routeCardTitle}${isCurrent ? mapLabel(language, ', текущая зона', ', current zone') : ''}${isNext ? mapLabel(language, ', следующая по гайду', ', next in guide') : ''}${isChoice ? mapLabel(language, ', один из вариантов перехода', ', available route option') : ''} · ${getRouteListStatusLabel(zone.entry.status, language)}${bonusCount ? mapLabel(language, `, бонусы: ${collectedCount} из ${bonusCount}`, `, bonuses: ${collectedCount} of ${bonusCount}`) : ''}`}
                  onClick={() => { setSelectedId(id); setUserSelected(true); }}
                >
                  <span className="act-atlas-node-ring"><span className="act-atlas-node-core">{isCurrent ? <UiIcon name="compass" /> : isNext ? (nextArrowAngle === null ? '✦' : <span className="act-atlas-node-direction" style={{ transform: `rotate(${nextArrowAngle}deg)` }}><UiIcon name="arrow-right" /></span>) : zone.entry.status === 'completed' ? <UiIcon name="check" /> : zone.entry.status === 'visited' ? <UiIcon name="circle" /> : zone.entry.status === 'missed' ? <UiIcon name="alert-triangle" /> : '✦'}</span></span>
                  {bonusCount > 0 && (
                    <span className={`act-atlas-bonus${bonusDone ? ' is-collected' : ''}`} aria-hidden="true">
                      <UiIcon name={bonusDone ? 'check' : hasUnclaimed ? 'alert-triangle' : 'diamond'} />{bonusCount > 1 ? `${collectedCount}/${bonusCount}` : ''}
                      {pulseBonus && <span key={bonusPulse?.token} className="act-atlas-bonus-pulse" />}
                    </span>
                  )}
                  <span className="act-atlas-node-caption">{zone.routeCardTitle}</span>
                </button>
              );
            })}
          </div>
        </div>
        </div>
        <aside className="act-atlas-info" aria-label={mapLabel(language, 'Информация о выбранной локации', 'Selected zone information')}>
          {selected && selectedView && <>
            <header className="act-atlas-info-top">
              <small>{mapLabel(language, 'ЛОКАЦИЯ', 'LOCATION')} {zones.findIndex((z) => z.entry.guide.id === selected.entry.guide.id) + 1} / {zones.length}</small>
              <h3>{selected.routeCardTitle}</h3>
              <div className="act-atlas-info-tags">
                <span>{mapLabel(language, 'Рек.', 'Rec.')} {selected.recommendedLevelLabel}</span>
                {selectedIsLive && <span className="is-live">{mapLabel(language, 'Вы здесь', 'You are here')}</span>}
                {!selectedIsLive && <span className={`status-${selected.entry.status}`}>{getRouteListStatusLabel(selected.entry.status, language)}</span>}
                {selectedHasUnclaimed && <span className="is-unclaimed"><UiIcon name="alert-triangle" />{mapLabel(language, 'Есть неполученный бонус', 'Unclaimed bonus')}</span>}
              </div>
            </header>
            <div className="act-atlas-info-scroll" ref={infoScrollRef}>
              {goalLines.length > 0 && <div className="act-atlas-info-section">
                <h4><UiIcon name="compass" />{mapLabel(language, 'Что делать', 'Objectives')}<span>{goalLines.length}</span></h4>
                <ul>{goalLines.map((line, i) => <li key={`${i}-${line}`}><UiIcon name={getRouteListTaskIcon(selectedView.checklist?.[i]?.type)} /><span>{line}</span></li>)}</ul>
              </div>}
              <RouteCardBonusPanel bonuses={selected.bonusRewards} language={language} pulse={bonusPulse} />
              {sections.filter((section) => section.lines.length > 0).map((section) => <div key={section.key} className={`act-atlas-info-section is-${section.key}`}>
                <h4><UiIcon name={section.icon} />{section.title}<span>{section.lines.length}</span></h4>
                <ul>{section.lines.map((line, i) => <li key={`${i}-${line}`}>{line}</li>)}</ul>
              </div>)}
              <div className="act-atlas-next-box">
                <small><UiIcon name="arrow-right" />{mapLabel(language, 'ДАЛЬШЕ ПО ГАЙДУ', 'NEXT IN GUIDE')}</small>
                <strong>{nextLabel ?? (selectedView.nextZoneName || '—')}</strong>
                {(choices.kind === 'dreams' || choices.kind === 'verify') && <p className="act-atlas-gate-note">{mapLabel(language,
                  'После освобождения всех троих и завершения диалогов вернись к Скрытому — откроется Сон Орианы.',
                  'After freeing all three allies and finishing their dialogues, return to the Hooded One to open Oriana’s Dream.')}</p>}
                {choices.kind === 'verify' && <p className="act-atlas-gate-note">{mapLabel(language,
                  'Все три зоны посещены, но спасения не подтверждены.',
                  'All three zones were visited, but the rescues are not confirmed.')}</p>}
                {nextZones.map(zone => (
                  <button key={zone.entry.guide.id} type="button" className="button-secondary" onClick={() => {
                    setSelectedId(zone.entry.guide.id); setUserSelected(true);
                  }}>
                    <UiIcon name="arrow-right" /> {choices.kind === 'single' ? mapLabel(language, 'Показать точку', 'Show on map') : zone.routeCardTitle}
                  </button>
                ))}
              </div>
            </div>
            <footer className="act-atlas-info-foot">
              {mapLabel(language, 'Точка на схеме не подтверждает выполнение заданий или получение наград.', 'A map location does not confirm objectives or rewards.')}
            </footer>
          </>}
        </aside>
      </div>
      <div className="act-atlas-legend">
        <span><i className="is-live" />{mapLabel(language, 'Текущая', 'Current')}</span>
        <span><i className="is-next" />{mapLabel(language, 'Следующая по гайду', 'Next in guide')}</span>
        <span><i className="is-selected" />{mapLabel(language, 'Выбрана', 'Selected')}</span>
        <span><i className="is-visited" />{mapLabel(language, 'Посещена / отмечена', 'Visited / marked')}</span>
        <span><i className="is-missed" />{mapLabel(language, 'Нужно проверить', 'Needs review')}</span>
        <span><i className="is-regular" />{mapLabel(language, 'Локация', 'Zone')}</span>
        <span><UiIcon name="diamond" />{mapLabel(language, 'Постоянный бонус', 'Permanent bonus')}</span>
        <span className="is-unclaimed"><UiIcon name="alert-triangle" />{mapLabel(language, 'Бонус не взят после посещения', 'Unclaimed after visit')}</span>
        <span className="is-collected"><UiIcon name="check" />{mapLabel(language, 'Бонусы получены', 'Bonuses claimed')}</span>
        {act === 5 && <span><i className="atlas-side-line" />{mapLabel(language, 'Боковой маршрут', 'Side route')}</span>}
        {act === 6 && <>
          <span><i className="atlas-branch-line" />{mapLabel(language, 'Три сна — в любом порядке', 'Three dreams — any order')}</span>
          <span><i className="atlas-gate-line" />{mapLabel(language, 'Сон Орианы — после трёх спасений', 'Oriana’s Dream — after all three rescues')}</span>
        </>}
        <span>{mapLabel(language, 'Клик по точке — подробности', 'Click a node for details')}</span>
      </div>
    </section>
  );
}
