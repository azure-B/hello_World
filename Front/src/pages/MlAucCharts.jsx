import { useMemo, useState } from 'react'

const CHART_TABS = [
  { id: 'bars', label: '막대' },
  { id: 'grouped', label: '지표' },
  { id: 'radar', label: '레이더' },
  { id: 'scatter', label: '산점도' },
  { id: 'sector', label: '계열' },
]

const METRIC_COLORS = {
  auc: 'var(--color-primary, #2563eb)',
  accuracy: '#0d9488',
  balancedAccuracy: '#d97706',
}

const RADAR_COLORS = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777']

function valueOrZero(v) {
  return Number.isFinite(v) ? v : 0
}

/** 가로 막대 — 범주 라벨이 왼쪽에 전부 보임 */
function HorizontalAucBars({ rows, title }) {
  const labelW = 92
  const width = 360
  const rowH = 26
  const pad = { top: 4, right: 44, bottom: 4, left: labelW }
  const height = pad.top + pad.bottom + rows.length * rowH
  const innerW = width - pad.left - pad.right
  const barH = 12

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} AUC 비교`}>
      {rows.map((row, i) => {
        const y = pad.top + i * rowH + (rowH - barH) / 2
        const v = valueOrZero(row.auc)
        const w = innerW * v
        return (
          <g key={row.model}>
            <text x={pad.left - 8} y={y + barH - 1} textAnchor="end" className="ml-auc-chart__label">
              {row.label}
            </text>
            <rect x={pad.left} y={y} width={innerW} height={barH} rx={4} className="ml-auc-chart__track" />
            <rect
              x={pad.left}
              y={y}
              width={Math.max(w, 2)}
              height={barH}
              rx={4}
              fill={METRIC_COLORS.auc}
              opacity={row.isBest ? 1 : 0.78}
            />
            <text x={pad.left + Math.max(w, 2) + 5} y={y + barH - 1} className="ml-auc-chart__axis">
              {row.auc == null ? '—' : row.auc.toFixed(3)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** 섹션 내 지표 3종 가로 묶음 */
function HorizontalGroupedBars({ rows, title }) {
  const metrics = [
    { key: 'auc', label: 'AUC' },
    { key: 'accuracy', label: '정확도' },
    { key: 'balancedAccuracy', label: '균형' },
  ]
  const labelW = 92
  const width = 360
  const groupH = 40
  const pad = { top: 4, right: 12, bottom: 4, left: labelW }
  const height = pad.top + pad.bottom + rows.length * groupH
  const innerW = width - pad.left - pad.right
  const barH = 8
  const gap = 2

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} 지표 비교`}>
      {rows.map((row, i) => {
        const baseY = pad.top + i * groupH + 4
        return (
          <g key={row.model}>
            <text x={pad.left - 8} y={baseY + 18} textAnchor="end" className="ml-auc-chart__label">
              {row.label}
            </text>
            {metrics.map((metric, mi) => {
              const y = baseY + mi * (barH + gap)
              const v = valueOrZero(row[metric.key])
              const w = innerW * v
              return (
                <g key={metric.key}>
                  <rect x={pad.left} y={y} width={innerW} height={barH} rx={3} className="ml-auc-chart__track" />
                  <rect x={pad.left} y={y} width={Math.max(w, 1)} height={barH} rx={3} fill={METRIC_COLORS[metric.key]} />
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

function RadarChart({ rows, title }) {
  const size = 280
  const cx = size / 2
  const cy = size / 2 + 4
  const radius = 88
  const axes = [
    { key: 'auc', label: 'AUC' },
    { key: 'accuracy', label: '정확도' },
    { key: 'balancedAccuracy', label: '균형' },
  ]

  const point = (i, value) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length
    const r = radius * Math.max(0, Math.min(1, valueOrZero(value)))
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
  }

  return (
    <div className="ml-auc-chart__radar-wrap">
      <svg className="ml-auc-chart__svg ml-auc-chart__svg--radar" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${title} 레이더`}>
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <polygon
            key={ring}
            className="ml-auc-chart__grid"
            fill="none"
            points={axes.map((_, i) => point(i, ring).join(',')).join(' ')}
          />
        ))}
        {axes.map((axis, i) => {
          const [x, y] = point(i, 1)
          const [lx, ly] = point(i, 1.18)
          return (
            <g key={axis.key}>
              <line x1={cx} y1={cy} x2={x} y2={y} className="ml-auc-chart__grid" />
              <text x={lx} y={ly} textAnchor="middle" className="ml-auc-chart__axis">{axis.label}</text>
            </g>
          )
        })}
        {rows.map((row, ri) => {
          const pts = axes.map((axis, i) => point(i, row[axis.key]).join(',')).join(' ')
          return (
            <polygon
              key={row.model}
              points={pts}
              fill={RADAR_COLORS[ri % RADAR_COLORS.length]}
              fillOpacity={0.12}
              stroke={RADAR_COLORS[ri % RADAR_COLORS.length]}
              strokeWidth={1.6}
            />
          )
        })}
      </svg>
      <ul className="ml-auc-charts__radar-legend">
        {rows.map((row, i) => (
          <li key={row.model}>
            <i style={{ background: RADAR_COLORS[i % RADAR_COLORS.length] }} />
            {row.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

function ScatterPlot({ rows, title }) {
  const width = 360
  const height = 200
  const pad = { top: 14, right: 14, bottom: 34, left: 34 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} 산점도`}>
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const x = pad.left + innerW * tick
        const y = pad.top + innerH * (1 - tick)
        return (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="ml-auc-chart__grid" />
            <line x1={x} x2={x} y1={pad.top} y2={height - pad.bottom} className="ml-auc-chart__grid" />
            <text x={pad.left - 6} y={y + 3} textAnchor="end" className="ml-auc-chart__axis">{tick.toFixed(1)}</text>
            <text x={x} y={height - 18} textAnchor="middle" className="ml-auc-chart__axis">{tick.toFixed(1)}</text>
          </g>
        )
      })}
      <text x={width / 2} y={height - 4} textAnchor="middle" className="ml-auc-chart__axis">AUC →</text>
      <text
        x={11}
        y={pad.top + innerH / 2}
        textAnchor="middle"
        className="ml-auc-chart__axis"
        transform={`rotate(-90 11 ${pad.top + innerH / 2})`}
      >
        정확도 →
      </text>
      {rows.map((row) => {
        const x = pad.left + innerW * valueOrZero(row.auc)
        const y = pad.top + innerH * (1 - valueOrZero(row.accuracy))
        return (
          <g key={row.model}>
            <circle cx={x} cy={y} r={row.isBest ? 6 : 5} fill={METRIC_COLORS.auc} opacity={row.isBest ? 1 : 0.8} />
            <text x={x + 7} y={y - 6} className="ml-auc-chart__label-inline">{row.label}</text>
            <title>{`${row.label}: AUC ${row.auc?.toFixed?.(4) ?? '—'}, 정확도 ${row.accuracy?.toFixed?.(3) ?? '—'}`}</title>
          </g>
        )
      })}
    </svg>
  )
}

function SectorBars({ sectors }) {
  const width = 360
  const height = Math.max(120, 16 + sectors.length * 28)
  const pad = { top: 4, right: 48, bottom: 4, left: 96 }
  const innerW = width - pad.left - pad.right
  const barH = 14

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="계열별 평균 AUC">
      {sectors.map((sector, i) => {
        const y = pad.top + i * 28 + 6
        const v = valueOrZero(sector.avgAuc)
        const w = innerW * v
        return (
          <g key={sector.id}>
            <text x={pad.left - 8} y={y + barH - 2} textAnchor="end" className="ml-auc-chart__label">{sector.title}</text>
            <rect x={pad.left} y={y} width={innerW} height={barH} rx={4} className="ml-auc-chart__track" />
            <rect x={pad.left} y={y} width={Math.max(w, 2)} height={barH} rx={4} fill={METRIC_COLORS.auc} />
            <text x={pad.left + Math.max(w, 2) + 6} y={y + barH - 2} className="ml-auc-chart__axis">{v.toFixed(3)}</text>
          </g>
        )
      })}
    </svg>
  )
}

function SectorChartBlock({ sector, tab, bestModel, modelLabel }) {
  const rows = sector.rows
    .filter((row) => row.auc != null || row.accuracy != null)
    .map((row) => ({
      ...row,
      label: modelLabel[row.model] || row.model,
      isBest: bestModel && row.model === bestModel,
    }))

  if (!rows.length) return null

  return (
    <article className="ml-auc-chart-block">
      <header className="ml-auc-chart-block__head">
        <h3>{sector.title}</h3>
        <span>{rows.length}개</span>
      </header>
      {tab === 'bars' && <HorizontalAucBars rows={rows} title={sector.title} />}
      {tab === 'grouped' && <HorizontalGroupedBars rows={rows} title={sector.title} />}
      {tab === 'radar' && <RadarChart rows={rows} title={sector.title} />}
      {tab === 'scatter' && <ScatterPlot rows={rows} title={sector.title} />}
    </article>
  )
}

export default function MlAucCharts({ sectors, bestModel, modelLabel }) {
  const [tab, setTab] = useState('bars')

  const sectorStats = useMemo(
    () =>
      sectors
        .map((sector) => {
          const vals = sector.rows.map((r) => r.auc).filter((v) => Number.isFinite(v))
          const avgAuc = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
          const short = sector.title.includes('·') ? sector.title.split('·')[0].trim() : sector.title
          return { id: sector.id, title: short, avgAuc }
        })
        .sort((a, b) => b.avgAuc - a.avgAuc),
    [sectors],
  )

  if (!sectors.length) return null

  return (
    <section className="ml-auc-charts" aria-label="비교 차트">
      <header className="ml-auc-charts__head">
        <h2>비교 차트</h2>
        <p className="ml-auc-charts__sub">비슷한 계열끼리 섹션을 나눠 비교합니다.</p>
        <div className="ml-auc-charts__tabs" role="tablist" aria-label="차트 종류">
          {CHART_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? 'is-active' : undefined}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="ml-auc-charts__legend">
        {(tab === 'grouped' || tab === 'radar') && (
          <>
            <span><i style={{ background: METRIC_COLORS.auc }} />AUC</span>
            <span><i style={{ background: METRIC_COLORS.accuracy }} />정확도</span>
            <span><i style={{ background: METRIC_COLORS.balancedAccuracy }} />균형</span>
          </>
        )}
        {tab === 'scatter' && <span>점 = 모델 (AUC × 정확도)</span>}
        {tab === 'sector' && <span>계열별 평균 AUC</span>}
        {tab === 'bars' && <span>섹션 내 모델 ROC-AUC</span>}
      </div>

      {tab === 'sector' ? (
        <div className="ml-auc-charts__canvas">
          <SectorBars sectors={sectorStats} />
        </div>
      ) : (
        <div className="ml-auc-charts__sections">
          {sectors.map((sector) => (
            <SectorChartBlock
              key={sector.id}
              sector={sector}
              tab={tab}
              bestModel={bestModel}
              modelLabel={modelLabel}
            />
          ))}
        </div>
      )}
    </section>
  )
}
