import { useMemo, useState } from 'react'

function splitRouteLabel(label) {
  const parts = String(label || '').split(/\s*→\s*/)
  if (parts.length < 2) return { from: label || '', to: '' }
  return { from: parts[0], to: parts.slice(1).join('→') }
}

/** plt 스타일: 배경=결정영역, 점=실제 라벨 */
function DecisionScatter({ plot, points, routeLabels, axes }) {
  const width = 360
  const height = 236
  const pad = { top: 12, right: 10, bottom: 38, left: 86 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const { grid } = plot
  const { nx, ny, xMin, xMax, yMin, yMax, cells } = grid
  const clipId = `scatter-clip-${plot.model}`

  const sx = (x) => pad.left + ((x - xMin) / Math.max(xMax - xMin, 1e-6)) * innerW
  const sy = (y) => pad.top + innerH - ((y - yMin) / Math.max(yMax - yMin, 1e-6)) * innerH
  const cellW = innerW / nx
  const cellH = innerH / ny

  return (
    <figure className="ml-auc-scatter-plot">
      <figcaption>{plot.name}</figcaption>
      <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${plot.name} 결정경계 산점도`}>
        <defs>
          <clipPath id={clipId}>
            <rect x={pad.left} y={pad.top} width={innerW} height={innerH} />
          </clipPath>
        </defs>

        {/* 구간 라벨: 차트 밖 2줄 */}
        {routeLabels.map((label, yi) => {
          const { from, to } = splitRouteLabel(label)
          const y = sy(yi)
          return (
            <text key={`${label}-${yi}`} textAnchor="end" className="ml-auc-scatter__route">
              <tspan x={pad.left - 8} y={y - 5}>{from}</tspan>
              <tspan x={pad.left - 8} y={y + 7}>{to ? `→ ${to}` : ''}</tspan>
            </text>
          )
        })}

        <g clipPath={`url(#${clipId})`}>
          {cells.map((cls, idx) => {
            const i = idx % nx
            const j = Math.floor(idx / nx)
            const x = pad.left + i * cellW
            const y = pad.top + innerH - (j + 1) * cellH
            return (
              <rect
                key={idx}
                x={x}
                y={y}
                width={cellW + 0.4}
                height={cellH + 0.4}
                fill={cls === 1 ? 'var(--color-primary, #2563eb)' : '#94a3b8'}
                opacity={cls === 1 ? 0.18 : 0.12}
              />
            )
          })}
          {points.map((p, i) => (
            <circle
              key={`${p.x}-${p.y}-${i}`}
              cx={sx(p.x)}
              cy={sy(p.y)}
              r={3.2}
              fill={p.label === 1 ? 'var(--color-primary, #2563eb)' : '#64748b'}
              stroke="#fff"
              strokeWidth={0.8}
              opacity={0.9}
            />
          ))}
        </g>

        <rect x={pad.left} y={pad.top} width={innerW} height={innerH} fill="none" className="ml-auc-scatter__frame" />
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} className="ml-auc-chart__grid" />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + innerH} className="ml-auc-chart__grid" />

        {[0, 0.5, 1].map((t) => {
          const xv = xMin + t * (xMax - xMin)
          return (
            <text key={`x${t}`} x={sx(xv)} y={height - 18} textAnchor="middle" className="ml-auc-chart__axis">
              {xv.toFixed(1)}
            </text>
          )
        })}
        <text x={pad.left + innerW / 2} y={height - 4} textAnchor="middle" className="ml-auc-chart__axis">
          {axes.x}
        </text>
      </svg>
    </figure>
  )
}

export default function MlAucScatter({ scatter }) {
  const sections = scatter?.sections || []
  const [sectionId, setSectionId] = useState(sections[0]?.id || '')

  const active = useMemo(
    () => sections.find((s) => s.id === sectionId) || sections[0],
    [sections, sectionId],
  )

  if (!scatter || !sections.length) return null

  return (
    <section className="ml-auc-scatter" aria-label="산점도 · 결정경계">
      <header className="ml-auc-scatter__head">
        <h2>산점도 · 결정경계</h2>
        <p>
          실제 로그를 소요시간×구간 평면에 찍고, 섹션별 분류기(SVM·로지스틱 등)가 영역을 어떻게 나누는지 봅니다.
        </p>
      </header>

      <div className="ml-auc-scatter__tabs" role="tablist" aria-label="산점도 섹션">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={active?.id === section.id}
            className={active?.id === section.id ? 'is-active' : undefined}
            onClick={() => setSectionId(section.id)}
          >
            {section.title}
          </button>
        ))}
      </div>

      <div className="ml-auc-scatter__legend">
        <span><i className="is-slow" />느림 점</span>
        <span><i className="is-fast" />빠름 점</span>
        <span><i className="is-region-slow" />예측 느림 영역</span>
        <span><i className="is-region-fast" />예측 빠름 영역</span>
      </div>

      {active && (
        <div className="ml-auc-scatter__grid">
          {active.plots.map((plot) => (
            <DecisionScatter
              key={`${active.id}-${plot.model}`}
              plot={plot}
              points={scatter.points}
              routeLabels={scatter.routeLabels}
              axes={scatter.axes}
            />
          ))}
        </div>
      )}
    </section>
  )
}
