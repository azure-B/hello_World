function pct(v) {
  if (!Number.isFinite(v)) return '—'
  return `${(v * 100).toFixed(1)}%`
}

function num(v, digits = 2) {
  if (v == null || !Number.isFinite(Number(v))) return '—'
  return Number(v).toFixed(digits)
}

/** 라벨(느림/빠름) 비율 — AUC 해석용 */
function LabelBalanceChart({ positives, negatives, slowRate }) {
  const total = Math.max(1, positives + negatives)
  const slowPct = (positives / total) * 100
  const width = 360
  const height = 56
  const pad = { top: 8, right: 12, bottom: 20, left: 12 }
  const barH = 16
  const innerW = width - pad.left - pad.right
  const slowW = (innerW * positives) / total
  const fastW = innerW - slowW

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="느림·빠름 라벨 비율">
      <rect x={pad.left} y={pad.top} width={Math.max(slowW, 0)} height={barH} rx={4} fill="var(--color-primary, #2563eb)" />
      <rect x={pad.left + slowW} y={pad.top} width={Math.max(fastW, 0)} height={barH} rx={4} fill="#94a3b8" opacity={0.45} />
      <text x={pad.left} y={height - 4} className="ml-auc-chart__label">
        느림 {positives} ({pct(slowRate)})
      </text>
      <text x={width - pad.right} y={height - 4} textAnchor="end" className="ml-auc-chart__label">
        빠름 {negatives} ({pct(1 - slowRate)})
      </text>
    </svg>
  )
}

/** 소요시간 실제 분포 히스토그램 */
function DurationHistogram({ bins, slowMin }) {
  const width = 360
  const height = 168
  const pad = { top: 12, right: 12, bottom: 36, left: 28 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const peak = Math.max(1, ...bins.map((b) => b.count))
  const gap = 4
  const barW = bins.length ? (innerW - gap * (bins.length - 1)) / bins.length : innerW

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="소요시간 분포">
      {[0, 0.5, 1].map((tick) => {
        const y = pad.top + innerH * (1 - tick)
        return (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="ml-auc-chart__grid" />
            <text x={pad.left - 4} y={y + 3} textAnchor="end" className="ml-auc-chart__axis">
              {Math.round(peak * tick)}
            </text>
          </g>
        )
      })}
      {bins.map((bin, i) => {
        const h = (innerH * bin.count) / peak
        const x = pad.left + i * (barW + gap)
        const y = pad.top + innerH - h
        const slowH = bin.count ? (h * bin.slowCount) / bin.count : 0
        return (
          <g key={bin.label}>
            <rect x={x} y={y} width={barW} height={Math.max(h, 0)} rx={3} fill="#94a3b8" opacity={0.35} />
            <rect x={x} y={pad.top + innerH - slowH} width={barW} height={Math.max(slowH, 0)} rx={3} fill="var(--color-primary, #2563eb)" />
            <text x={x + barW / 2} y={height - 18} textAnchor="middle" className="ml-auc-chart__axis">
              {bin.label}
            </text>
          </g>
        )
      })}
      <text x={width / 2} y={height - 4} textAnchor="middle" className="ml-auc-chart__axis">
        소요시간(분) · 파랑=느림(≥{slowMin}분)
      </text>
    </svg>
  )
}

/** 구간별 건수·느림 비율 분포 (한글 구간명) */
function RouteDistributionChart({ routes }) {
  const labelW = 118
  const width = 360
  const rowH = 28
  const pad = { top: 4, right: 52, bottom: 4, left: labelW }
  const height = pad.top + pad.bottom + routes.length * rowH
  const innerW = width - pad.left - pad.right
  const barH = 12
  const peak = Math.max(1, ...routes.map((r) => r.count))

  return (
    <svg className="ml-auc-chart__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="구간별 이동 분포">
      {routes.map((row, i) => {
        const y = pad.top + i * rowH + (rowH - barH) / 2
        const totalW = (innerW * row.count) / peak
        const slowW = row.count ? (totalW * row.slowCount) / row.count : 0
        const label = row.label || row.route
        return (
          <g key={row.route}>
            <text x={pad.left - 8} y={y + barH - 1} textAnchor="end" className="ml-auc-chart__label">
              {label}
            </text>
            <rect x={pad.left} y={y} width={Math.max(totalW, 0)} height={barH} rx={3} fill="#94a3b8" opacity={0.35} />
            <rect x={pad.left} y={y} width={Math.max(slowW, 0)} height={barH} rx={3} fill="var(--color-primary, #2563eb)" />
            <text x={pad.left + Math.max(totalW, 0) + 5} y={y + barH - 1} className="ml-auc-chart__axis">
              {row.count}·{pct(row.slowRate)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function MlAucAnalysis({ distribution, models, modelLabel, slowMin }) {
  const ranked = [...(models || [])]
    .filter((row) => row.auc != null)
    .sort((a, b) => (b.auc ?? -1) - (a.auc ?? -1))

  if (!distribution && !ranked.length) return null

  const duration = distribution?.duration
  const histogram = distribution?.histogram || []
  const topRoutes = distribution?.topRoutes || []

  return (
    <section className="ml-auc-analysis" aria-label="데이터 분석">
      <header className="ml-auc-analysis__head">
        <h2>데이터 · 분포</h2>
        <p>
          AUC 해석에 필요한 라벨·소요시간·구간 분포만 표시합니다.
          {distribution ? ` 표본 ${distribution.n}건 · 임계 ${slowMin}분.` : ''}
        </p>
      </header>

      {distribution && (
        <>
          <div className="ml-auc-analysis__block">
            <h3>1. 라벨 비율</h3>
            <p className="ml-auc-analysis__hint">
              이진 분류 라벨입니다. 느림/빠름이 비슷해야 ROC-AUC를 공정히 비교할 수 있습니다.
            </p>
            <LabelBalanceChart
              positives={distribution.positives}
              negatives={distribution.negatives}
              slowRate={distribution.slowRate}
            />
          </div>

          <div className="ml-auc-analysis__block">
            <h3>2. 소요시간 분포</h3>
            <p className="ml-auc-analysis__hint">
              실제 duration 분포입니다. 임계({slowMin}분) 오른쪽이 느림 라벨이 됩니다.
              {duration ? ` 중앙값 ${num(duration.median, 1)}분 · 평균 ${num(duration.mean, 1)}분.` : ''}
            </p>
            {histogram.length > 0 && <DurationHistogram bins={histogram} slowMin={slowMin} />}
          </div>

          {topRoutes.length > 0 && (
            <div className="ml-auc-analysis__block">
              <h3>3. 구간 분포</h3>
              <p className="ml-auc-analysis__hint">
                출발→도착 구간별 건수와 느림 비율입니다. 조건부확률·구간 중앙값 모델이 이 패턴을 씁니다.
              </p>
              <RouteDistributionChart routes={topRoutes} />
            </div>
          )}
        </>
      )}

      {ranked.length > 0 && (
        <div className="ml-auc-analysis__block">
          <h3>4. 모델 성과</h3>
          <p className="ml-auc-analysis__hint">같은 라벨·점수로 비교한 ROC-AUC / 정확도 / 균형 정확도입니다.</p>
          <div className="ml-auc-table-wrap">
            <table className="ml-auc-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>모델</th>
                  <th>AUC</th>
                  <th>정확도</th>
                  <th>균형</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((row, index) => (
                  <tr key={row.model} className={index === 0 ? 'is-best' : undefined}>
                    <td>{index + 1}</td>
                    <td>{modelLabel[row.model] || row.model}</td>
                    <td>{num(row.auc, 4)}</td>
                    <td>{num(row.accuracy, 3)}</td>
                    <td>{num(row.balancedAccuracy, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
