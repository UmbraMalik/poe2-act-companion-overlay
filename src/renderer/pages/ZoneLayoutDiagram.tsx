import { edgeGeometry, layoutLabel, LAYOUT_WIDTH, LAYOUT_HEIGHT, NODE_META, type LayoutVariant, type LandmarkLink, type NodeKind } from '../zone-layout-engine';

export function ZoneLayoutDiagram({ variant, lang }: { variant: LayoutVariant; lang: 0 | 1 }) {
  const kinds = [...new Set(variant.nodes.map(n => n.kind))];
  const edgeKinds = new Set(variant.edges.map(e => e[2] ?? 'search'));
  return <>
    <svg className="zl-diagram" viewBox={`0 0 ${LAYOUT_WIDTH} ${LAYOUT_HEIGHT}`} role="img" aria-label={variant.name[lang]}>
      <title>{variant.name[lang]} — {lang ? 'schematic search' : 'схема поиска'}</title>
      <rect className="zl-map-area" x="5" y="5" width="310" height="240" rx="10" />
      {variant.edges.map(([a,b,kind='search']) => {
        const g = edgeGeometry(variant.nodes[a],variant.nodes[b]);
        if (!g) return null;
        return <g key={`${a}-${b}`} className={`zl-edge zl-edge-${kind}`}>
          <line className="zl-path" x1={g.start.x} y1={g.start.y} x2={g.end.x} y2={g.end.y}/>
          {kind !== 'connection' && g.arrow && <polyline className="zl-arrow" points={g.arrow.map(p => `${p.x},${p.y}`).join(' ')}/>}
        </g>;
      })}
      {variant.nodes.map((node,i) => {
        const label = layoutLabel(node,lang);
        return <g key={i} className={`zl-node zl-${node.kind}`}>
          <title>{node.label[lang]}</title>
          <circle cx={node.x} cy={node.y} r="10"/>
          <text x={node.x} y={node.y+4} className="zl-symbol">{NODE_META[node.kind].symbol}</text>
          <text x={label.x} y={label.y} className="zl-label">{label.lines.map((line,j) => <tspan key={j} x={label.x} dy={j ? 12 : 0}>{line}</tspan>)}</text>
        </g>;
      })}
    </svg>
    <div className="zl-legend" aria-label={lang ? 'Legend' : 'Условные обозначения'}>
      {kinds.map(kind => <span className={`zl-key zl-${kind}`} key={kind}><NodeSymbol kind={kind}/>{NODE_META[kind].label[lang]}</span>)}
      {edgeKinds.has('search') && <span className="zl-key zl-edge-search">⇢ {lang ? 'Search direction' : 'Направление поиска'}</span>}
      {edgeKinds.has('optional') && <span className="zl-key zl-edge-optional">⇢ {lang ? 'Optional branch' : 'Побочная ветка'}</span>}
      {edgeKinds.has('connection') && <span className="zl-key zl-edge-connection">– {lang ? 'Possible connection' : 'Возможная связь'}</span>}
    </div>
  </>;
}
function NodeSymbol({ kind }: { kind: NodeKind }) {
  return <span aria-hidden="true" className={`zl-key-symbol zl-${kind}`}>{NODE_META[kind].symbol}</span>;
}
export function ZoneLandmarks({ landmarks, lang }: { landmarks: LandmarkLink[]; lang: 0 | 1 }) {
  return <div className="zl-landmarks">
    {landmarks.map((link,i) => <div className="zl-landmark-card" key={i}>
      <div className="zl-landmark-pair"><span>{link.clue[lang]}</span><span aria-hidden="true">→</span><strong><NodeSymbol kind={link.kind}/>{link.target[lang]}</strong></div>
      <div className="zl-note">{link.hint[lang]}</div>
    </div>)}
  </div>;
}
