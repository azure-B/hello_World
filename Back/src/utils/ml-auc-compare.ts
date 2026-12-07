/**
 * MovementObservation 로그 → 고전 ML 점수 ROC-AUC 비교
 * ML 폴더(3~14주) 실습 방법을 참고해 동일 로그에서 점수를 만든다.
 *  - 3주 결합/조건부확률, 4주 Gaussian NB, 5주 MLE·베이지안 선형,
 *  - 6주 LDA, 7주 로지스틱, 11주 KMeans, 12주 GMM, 13주 GP, 14주 퍼셉트론
 * (+ 캠퍼스 기준 구간 중앙값)
 */
import { CAMPUS_BUILDINGS } from '../data/campusBuildings'
import campusMapLayout from '../data/campus-map-layout.json'
import { buildScatterPanels } from './ml-auc-scatter'

export type MovementRow = {
  origin_building_id?: string | null
  dest_building_id: string
  duration_min: number
  weekday?: number | null
  slot_hour?: number | null
}

export type AucModelResult = {
  model: string
  week?: string
  auc: number | null
  accuracy: number | null
  balancedAccuracy: number | null
  positives: number
  negatives: number
  n: number
}

const SLOW_MIN = 5

const BUILDING_NAME = new Map<string, string>([
  ...CAMPUS_BUILDINGS.map((b) => [b.id, b.name] as const),
  ...((campusMapLayout as { buildings?: { id: string; name: string }[] }).buildings || []).map(
    (b) => [b.id, b.name] as const,
  ),
])

function buildingLabel(id?: string | null) {
  if (!id || id === 'unknown') return '미상'
  return BUILDING_NAME.get(id) || id.replace(/^bldg-/, '')
}

function routeKey(row: MovementRow) {
  return `${row.origin_building_id || 'unknown'}→${row.dest_building_id}`
}

function routeLabel(key: string) {
  const [from, to] = key.split('→')
  return `${buildingLabel(from)} → ${buildingLabel(to)}`
}

function features(row: MovementRow, routeIndex: number, routeCount: number) {
  return [
    Number(row.weekday ?? 0) / 6,
    Number(row.slot_hour ?? 12) / 23,
    routeCount > 1 ? routeIndex / (routeCount - 1) : 0,
  ]
}

/** Mann–Whitney / trapezoid ROC-AUC */
export function rocAuc(labels: number[], scores: number[]) {
  const pairs = labels.map((y, i) => ({ y, s: scores[i] })).filter((p) => Number.isFinite(p.s))
  const pos = pairs.filter((p) => p.y === 1)
  const neg = pairs.filter((p) => p.y === 0)
  if (!pos.length || !neg.length) return null
  const sorted = [...pairs].sort((a, b) => a.s - b.s)
  let rank = 1
  let sumPosRanks = 0
  for (let i = 0; i < sorted.length; ) {
    let j = i
    while (j < sorted.length && sorted[j].s === sorted[i].s) j += 1
    const avg = (rank + (rank + (j - i) - 1)) / 2
    for (let k = i; k < j; k += 1) if (sorted[k].y === 1) sumPosRanks += avg
    rank += j - i
    i = j
  }
  return (sumPosRanks - (pos.length * (pos.length + 1)) / 2) / (pos.length * neg.length)
}

function accuracyAtThreshold(labels: number[], scores: number[], threshold: number) {
  let tp = 0
  let tn = 0
  let fp = 0
  let fn = 0
  for (let i = 0; i < labels.length; i += 1) {
    const pred = scores[i] >= threshold ? 1 : 0
    if (pred === 1 && labels[i] === 1) tp += 1
    else if (pred === 0 && labels[i] === 0) tn += 1
    else if (pred === 1) fp += 1
    else fn += 1
  }
  const n = labels.length || 1
  const tpr = tp + fn ? tp / (tp + fn) : 0
  const tnr = tn + fp ? tn / (tn + fp) : 0
  return {
    accuracy: (tp + tn) / n,
    balancedAccuracy: (tpr + tnr) / 2,
  }
}

function sigmoid(z: number) {
  if (z > 20) return 1
  if (z < -20) return 0
  return 1 / (1 + Math.exp(-z))
}

function mean(vals: number[]) {
  return vals.reduce((a, b) => a + b, 0) / (vals.length || 1)
}

function variance(vals: number[], mu = mean(vals)) {
  if (vals.length < 2) return 1e-3
  return vals.reduce((s, v) => s + (v - mu) ** 2, 0) / (vals.length - 1) + 1e-6
}

function routeIndexMap(rows: MovementRow[]) {
  const keys = [...new Set(rows.map(routeKey))]
  const map = new Map(keys.map((k, i) => [k, i]))
  return { map, count: keys.length }
}

function routeMedians(rows: MovementRow[]) {
  const buckets = new Map<string, number[]>()
  for (const row of rows) {
    const key = routeKey(row)
    const list = buckets.get(key) || []
    list.push(Number(row.duration_min))
    buckets.set(key, list)
  }
  const medians = new Map<string, number>()
  for (const [key, vals] of buckets) {
    const sorted = [...vals].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    medians.set(key, sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2)
  }
  return medians
}

function fitLinear(xs: number[][], ys: number[], lambda = 1e-2) {
  const n = xs.length
  const d = xs[0].length + 1
  const A = Array.from({ length: d }, () => Array(d).fill(0))
  const b = Array(d).fill(0)
  for (let i = 0; i < n; i += 1) {
    const phi = [1, ...xs[i]]
    for (let r = 0; r < d; r += 1) {
      b[r] += phi[r] * ys[i]
      for (let c = 0; c < d; c += 1) A[r][c] += phi[r] * phi[c]
    }
  }
  for (let i = 0; i < d; i += 1) A[i][i] += lambda
  return solve(A, b)
}

function solve(A: number[][], b: number[]) {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let col = 0; col < n; col += 1) {
    let pivot = col
    for (let r = col + 1; r < n; r += 1) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    if (Math.abs(M[pivot][col]) < 1e-12) return null
    ;[M[col], M[pivot]] = [M[pivot], M[col]]
    const div = M[col][col]
    for (let c = col; c <= n; c += 1) M[col][c] /= div
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue
      const f = M[r][col]
      for (let c = col; c <= n; c += 1) M[r][c] -= f * M[col][c]
    }
  }
  return M.map((row) => row[n])
}

function predictLinear(coef: number[], x: number[]) {
  let y = coef[0]
  for (let i = 0; i < x.length; i += 1) y += coef[i + 1] * x[i]
  return y
}

/** 4주 Gaussian Naive Bayes — P(y=1|x) */
function gaussianNbScores(xs: number[][], labels: number[]) {
  const dim = xs[0].length
  const byClass = [0, 1].map((c) => xs.filter((_, i) => labels[i] === c))
  const priors = byClass.map((g) => g.length / xs.length)
  const stats = byClass.map((g) => {
    const cols = Array.from({ length: dim }, (_, d) => g.map((row) => row[d]))
    return cols.map((col) => {
      const mu = mean(col)
      return { mu, var: variance(col, mu) }
    })
  })
  const logGauss = (x: number, mu: number, v: number) => -0.5 * (Math.log(2 * Math.PI * v) + ((x - mu) ** 2) / v)
  return xs.map((x) => {
    const logPost = [0, 1].map((c) => {
      let s = Math.log(Math.max(priors[c], 1e-9))
      for (let d = 0; d < dim; d += 1) s += logGauss(x[d], stats[c][d].mu, stats[c][d].var)
      return s
    })
    const m = Math.max(logPost[0], logPost[1])
    const e0 = Math.exp(logPost[0] - m)
    const e1 = Math.exp(logPost[1] - m)
    return e1 / (e0 + e1)
  })
}

/** 6주 LDA — 선형 판별 점수 */
function ldaScores(xs: number[][], labels: number[]) {
  const dim = xs[0].length
  const groups = [0, 1].map((c) => xs.filter((_, i) => labels[i] === c))
  if (groups.some((g) => g.length < 2)) return null
  const means = groups.map((g) => Array.from({ length: dim }, (_, d) => mean(g.map((row) => row[d]))))
  const Sw = Array.from({ length: dim }, () => Array(dim).fill(0))
  for (let c = 0; c < 2; c += 1) {
    for (const x of groups[c]) {
      for (let r = 0; r < dim; r += 1) {
        for (let col = 0; col < dim; col += 1) {
          Sw[r][col] += (x[r] - means[c][r]) * (x[col] - means[c][col])
        }
      }
    }
  }
  for (let i = 0; i < dim; i += 1) Sw[i][i] += 1e-3
  const diff = means[1].map((v, i) => v - means[0][i])
  const w = solve(Sw, diff)
  if (!w) return null
  return xs.map((x) => x.reduce((s, v, i) => s + w[i] * v, 0))
}

/** 7주 로지스틱 회귀 (GD) */
function logisticScores(xs: number[][], labels: number[], steps = 250, lr = 0.35) {
  const d = xs[0].length
  let w = Array(d).fill(0)
  let b = 0
  for (let step = 0; step < steps; step += 1) {
    let gb = 0
    const gw = Array(d).fill(0)
    for (let i = 0; i < xs.length; i += 1) {
      const z = b + xs[i].reduce((s, v, j) => s + w[j] * v, 0)
      const p = sigmoid(z)
      const err = p - labels[i]
      gb += err
      for (let j = 0; j < d; j += 1) gw[j] += err * xs[i][j]
    }
    b -= (lr * gb) / xs.length
    for (let j = 0; j < d; j += 1) w[j] -= (lr * gw[j]) / xs.length
  }
  return xs.map((x) => sigmoid(b + x.reduce((s, v, j) => s + w[j] * v, 0)))
}

/** 11주 KMeans → 클러스터 양성 비율 점수 */
function kmeansScores(xs: number[][], labels: number[], k = 3, iters = 25) {
  const n = xs.length
  const d = xs[0].length
  const centers = xs.slice(0, Math.min(k, n)).map((row) => [...row])
  while (centers.length < k) centers.push(xs[centers.length % n].map((v) => v + Math.random() * 0.01))
  const assign = Array(n).fill(0)
  for (let t = 0; t < iters; t += 1) {
    for (let i = 0; i < n; i += 1) {
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < k; c += 1) {
        let dist = 0
        for (let j = 0; j < d; j += 1) dist += (xs[i][j] - centers[c][j]) ** 2
        if (dist < bestD) {
          bestD = dist
          best = c
        }
      }
      assign[i] = best
    }
    for (let c = 0; c < k; c += 1) {
      const members = xs.filter((_, i) => assign[i] === c)
      if (!members.length) continue
      for (let j = 0; j < d; j += 1) centers[c][j] = mean(members.map((row) => row[j]))
    }
  }
  const rates = Array.from({ length: k }, (_, c) => {
    const idx = assign.map((a, i) => (a === c ? i : -1)).filter((i) => i >= 0)
    if (!idx.length) return 0.5
    return mean(idx.map((i) => labels[i]))
  })
  return assign.map((c) => rates[c])
}

/** 12주 GMM on features — 느린 쪽 성분 responsibility */
function gmmFeatureScores(xs: number[][], labels: number[], iters = 35) {
  const n = xs.length
  const d = xs[0].length
  const pos = xs.filter((_, i) => labels[i] === 1)
  const neg = xs.filter((_, i) => labels[i] === 0)
  let mu0 = Array.from({ length: d }, (_, j) => mean(neg.map((x) => x[j])))
  let mu1 = Array.from({ length: d }, (_, j) => mean(pos.map((x) => x[j])))
  let v0 = Array.from({ length: d }, (_, j) => variance(neg.map((x) => x[j]), mu0[j]))
  let v1 = Array.from({ length: d }, (_, j) => variance(pos.map((x) => x[j]), mu1[j]))
  let pi1 = pos.length / n
  const logPdf = (x: number[], mu: number[], v: number[]) => {
    let s = 0
    for (let j = 0; j < d; j += 1) s += -0.5 * (Math.log(2 * Math.PI * v[j]) + ((x[j] - mu[j]) ** 2) / v[j])
    return s
  }
  let resp = Array(n).fill(0.5)
  for (let t = 0; t < iters; t += 1) {
    resp = xs.map((x) => {
      const a = Math.log(Math.max(pi1, 1e-9)) + logPdf(x, mu1, v1)
      const b = Math.log(Math.max(1 - pi1, 1e-9)) + logPdf(x, mu0, v0)
      const m = Math.max(a, b)
      const ea = Math.exp(a - m)
      const eb = Math.exp(b - m)
      return ea / (ea + eb)
    })
    const s1 = resp.reduce((a, b) => a + b, 0)
    const s0 = n - s1
    pi1 = s1 / n
    mu1 = Array.from({ length: d }, (_, j) => resp.reduce((s, r, i) => s + r * xs[i][j], 0) / Math.max(s1, 1e-9))
    mu0 = Array.from({ length: d }, (_, j) => resp.reduce((s, r, i) => s + (1 - r) * xs[i][j], 0) / Math.max(s0, 1e-9))
    v1 = Array.from({ length: d }, (_, j) => resp.reduce((s, r, i) => s + r * (xs[i][j] - mu1[j]) ** 2, 0) / Math.max(s1, 1e-9) + 1e-6)
    v0 = Array.from({ length: d }, (_, j) => resp.reduce((s, r, i) => s + (1 - r) * (xs[i][j] - mu0[j]) ** 2, 0) / Math.max(s0, 1e-9) + 1e-6)
  }
  return resp
}

/** 13주 RBF GP — 홀드아웃 학습으로 예측 duration 점수 */
function gpScores(xs: number[][], ys: number[], maxTrain = 72) {
  const n = xs.length
  const trainIdx = Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === 0).slice(0, maxTrain)
  if (trainIdx.length < 8) return null
  const Xt = trainIdx.map((i) => xs[i])
  const yt = trainIdx.map((i) => ys[i])
  const m = Xt.length
  const ell = 0.55
  const sf2 = 1
  const sn2 = 0.12
  const rbf = (a: number[], b: number[]) => {
    let dist = 0
    for (let i = 0; i < a.length; i += 1) dist += (a[i] - b[i]) ** 2
    return sf2 * Math.exp(-dist / (2 * ell * ell))
  }
  const K = Array.from({ length: m }, (_, i) =>
    Array.from({ length: m }, (_, j) => rbf(Xt[i], Xt[j]) + (i === j ? sn2 : 0)),
  )
  const alpha = solve(K, yt)
  if (!alpha) return null
  return xs.map((x) => {
    let y = 0
    for (let i = 0; i < m; i += 1) y += alpha[i] * rbf(Xt[i], x)
    return y
  })
}

/** 14주 퍼셉트론 — 결정함수 점수 */
function perceptronScores(xs: number[][], labels: number[], epochs = 12) {
  const d = xs[0].length
  let w = Array(d).fill(0)
  let b = 0
  for (let e = 0; e < epochs; e += 1) {
    for (let i = 0; i < xs.length; i += 1) {
      const y = labels[i] === 1 ? 1 : -1
      const pred = b + xs[i].reduce((s, v, j) => s + w[j] * v, 0)
      if (y * pred <= 0) {
        b += y
        for (let j = 0; j < d; j += 1) w[j] += y * xs[i][j]
      }
    }
  }
  return xs.map((x) => b + x.reduce((s, v, j) => s + w[j] * v, 0))
}

/** 3주 조건부확률: P(slow | route) */
function conditionalProbScores(rows: MovementRow[], labels: number[]) {
  const buckets = new Map<string, { pos: number; n: number }>()
  rows.forEach((row, i) => {
    const key = routeKey(row)
    const cur = buckets.get(key) || { pos: 0, n: 0 }
    cur.n += 1
    cur.pos += labels[i]
    buckets.set(key, cur)
  })
  const global = mean(labels)
  return rows.map((row) => {
    const cur = buckets.get(routeKey(row))!
    // Laplace 스무딩
    return (cur.pos + 1) / (cur.n + 2) || global
  })
}

/** 5주 베이지안 선형: 사전 N(0, αI) 사후평균 */
function bayesianLinearScores(xs: number[][], ys: number[], alpha = 2, beta = 1) {
  const n = xs.length
  const d = xs[0].length + 1
  const A = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => (i === j ? alpha : 0)))
  const b = Array(d).fill(0)
  for (let i = 0; i < n; i += 1) {
    const phi = [1, ...xs[i]]
    for (let r = 0; r < d; r += 1) {
      b[r] += beta * phi[r] * ys[i]
      for (let c = 0; c < d; c += 1) A[r][c] += beta * phi[r] * phi[c]
    }
  }
  const meanCoef = solve(A, b)
  if (!meanCoef) return null
  return xs.map((x) => predictLinear(meanCoef, x))
}

/** 브라우저(온디바이스) 번들에서도 안전하게 동작하도록 파일 I/O 폴백은 쓰지 않는다. */
function loadStaticFallback(): AucModelResult[] | null {
  return null
}

function pack(
  name: string,
  week: string,
  labels: number[],
  scores: number[] | null,
  threshold: number,
): AucModelResult | null {
  if (!scores || scores.length !== labels.length) return null
  if (!scores.every(Number.isFinite)) return null
  const auc = rocAuc(labels, scores)
  const { accuracy, balancedAccuracy } = accuracyAtThreshold(labels, scores, threshold)
  return {
    model: name,
    week,
    auc: auc == null ? null : Math.round(auc * 10000) / 10000,
    accuracy: Math.round(accuracy * 10000) / 10000,
    balancedAccuracy: Math.round(balancedAccuracy * 10000) / 10000,
    positives: labels.filter((y) => y === 1).length,
    negatives: labels.filter((y) => y === 0).length,
    n: labels.length,
  }
}

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return null
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo)
}

function buildDistribution(rows: MovementRow[], slowMin: number) {
  const durations = rows.map((r) => Number(r.duration_min)).filter(Number.isFinite).sort((a, b) => a - b)
  const n = durations.length
  const positives = durations.filter((d) => d >= slowMin).length
  const negatives = n - positives
  const mu = n ? mean(durations) : 0
  const sd = n > 1 ? Math.sqrt(variance(durations, mu)) : 0

  const maxDur = durations[n - 1] || slowMin * 2
  const binCount = 8
  const binWidth = Math.max(1, Math.ceil(maxDur / binCount))
  const histogram = Array.from({ length: binCount }, (_, i) => {
    const from = i * binWidth
    const to = i === binCount - 1 ? Infinity : (i + 1) * binWidth
    const count = durations.filter((d) => d >= from && d < to).length
    return {
      from,
      to: i === binCount - 1 ? Math.ceil(maxDur) : (i + 1) * binWidth,
      label: i === binCount - 1 ? `${from}+` : `${from}–${(i + 1) * binWidth}`,
      count,
      slowCount: durations.filter((d) => d >= from && d < to && d >= slowMin).length,
    }
  }).filter((bin) => bin.count > 0)

  const weekdayNames = ['일', '월', '화', '수', '목', '금', '토']
  const byWeekday = Array.from({ length: 7 }, (_, day) => {
    const subset = rows.filter((r) => Number(r.weekday) === day)
    const slow = subset.filter((r) => Number(r.duration_min) >= slowMin).length
    return { day, label: weekdayNames[day], count: subset.length, slowCount: slow }
  })

  const byHourBuckets = new Map<string, { count: number; slowCount: number }>()
  for (const row of rows) {
    const hour = Number(row.slot_hour)
    if (!Number.isFinite(hour)) continue
    const key = String(Math.max(0, Math.min(23, Math.floor(hour))))
    const cur = byHourBuckets.get(key) || { count: 0, slowCount: 0 }
    cur.count += 1
    if (Number(row.duration_min) >= slowMin) cur.slowCount += 1
    byHourBuckets.set(key, cur)
  }
  const byHour = [...byHourBuckets.entries()]
    .map(([hour, v]) => ({ hour: Number(hour), label: `${hour}시`, ...v }))
    .sort((a, b) => a.hour - b.hour)

  const routeBuckets = new Map<string, { count: number; slowCount: number; durations: number[] }>()
  for (const row of rows) {
    const key = routeKey(row)
    const cur = routeBuckets.get(key) || { count: 0, slowCount: 0, durations: [] }
    cur.count += 1
    const d = Number(row.duration_min)
    cur.durations.push(d)
    if (d >= slowMin) cur.slowCount += 1
    routeBuckets.set(key, cur)
  }
  const topRoutes = [...routeBuckets.entries()]
    .map(([route, v]) => ({
      route,
      label: routeLabel(route),
      count: v.count,
      slowCount: v.slowCount,
      slowRate: v.count ? Math.round((v.slowCount / v.count) * 1000) / 1000 : 0,
      medianMin: percentile([...v.durations].sort((a, b) => a - b), 0.5),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)

  return {
    n,
    positives,
    negatives,
    slowRate: n ? Math.round((positives / n) * 1000) / 1000 : 0,
    uniqueRoutes: routeBuckets.size,
    duration: {
      min: n ? Math.round(durations[0] * 100) / 100 : null,
      median: n ? Math.round((percentile(durations, 0.5) ?? 0) * 100) / 100 : null,
      max: n ? Math.round(durations[n - 1] * 100) / 100 : null,
      mean: n ? Math.round(mu * 100) / 100 : null,
      std: n ? Math.round(sd * 100) / 100 : null,
    },
    histogram,
    byWeekday,
    byHour,
    topRoutes,
  }
}

export function compareMovementAuc(rows: MovementRow[], slowMin = SLOW_MIN): {
  source: 'logs' | 'survey-fallback' | 'empty'
  slowMin: number
  models: AucModelResult[]
  methods: string[]
  distribution: ReturnType<typeof buildDistribution> | null
  scatter: ReturnType<typeof buildScatterPanels>
} {
  const methods = [
    '3주 조건부확률',
    '4주 Gaussian NB',
    '5주 MLE 선형',
    '5주 베이지안 선형',
    '6주 LDA',
    '7주 로지스틱',
    '11주 KMeans',
    '12주 GMM',
    '13주 GP',
    '14주 퍼셉트론',
    '기준 구간중앙값',
  ]
  const usable = rows.filter((r) => Number.isFinite(Number(r.duration_min)) && r.dest_building_id)
  if (usable.length < 8) {
    const fallback = loadStaticFallback()
    return {
      source: fallback ? 'survey-fallback' : 'empty',
      slowMin,
      models: fallback || [],
      methods,
      distribution: usable.length ? buildDistribution(usable, slowMin) : null,
      scatter: null,
    }
  }

  const labels = usable.map((r) => (Number(r.duration_min) >= slowMin ? 1 : 0))
  const positives = labels.filter((y) => y === 1).length
  const negatives = labels.length - positives
  const distribution = buildDistribution(usable, slowMin)
  const scatter = buildScatterPanels(usable, slowMin, buildingLabel)
  if (!positives || !negatives) {
    return { source: 'logs', slowMin, models: [], methods, distribution, scatter }
  }

  const { map: routeMap, count: routeCount } = routeIndexMap(usable)
  const xs = usable.map((r) => features(r, routeMap.get(routeKey(r)) || 0, routeCount))
  const durations = usable.map((r) => Number(r.duration_min))
  const medians = routeMedians(usable)
  const globalMedian =
    [...medians.values()].sort((a, b) => a - b)[Math.floor(medians.size / 2)] || slowMin

  const mle = fitLinear(xs, durations)
  const models = [
    pack('conditional_prob', '3week', labels, conditionalProbScores(usable, labels), 0.5),
    pack('gaussian_nb', '4week', labels, gaussianNbScores(xs, labels), 0.5),
    pack(
      'mle_linear',
      '5week',
      labels,
      mle ? xs.map((x) => predictLinear(mle, x)) : null,
      slowMin,
    ),
    pack('bayesian_linear', '5week', labels, bayesianLinearScores(xs, durations), slowMin),
    pack('lda', '6week', labels, ldaScores(xs, labels), 0),
    pack('logistic', '7week', labels, logisticScores(xs, labels), 0.5),
    pack('kmeans', '11week', labels, kmeansScores(xs, labels), 0.5),
    pack('gmm', '12week', labels, gmmFeatureScores(xs, labels), 0.5),
    pack('gaussian_process', '13week', labels, gpScores(xs, durations), slowMin),
    pack('perceptron', '14week', labels, perceptronScores(xs, labels), 0),
    pack(
      'route_median',
      'baseline',
      labels,
      usable.map((r) => medians.get(routeKey(r)) ?? globalMedian),
      slowMin,
    ),
  ].filter(Boolean) as AucModelResult[]

  models.sort((a, b) => (b.auc ?? -1) - (a.auc ?? -1))
  return { source: 'logs', slowMin, models, methods, distribution, scatter }
}
