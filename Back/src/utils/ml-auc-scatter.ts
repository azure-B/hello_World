/**
 * plt 스타일 산점도 + 결정경계 (섹션별 SVM·로지스틱 등)
 * 2D: x=소요시간(분), y=구간 인덱스
 */
import type { MovementRow } from './ml-auc-compare'

type Point2 = { x: number; y: number; label: number; route: string }

function mean(vals: number[]) {
  return vals.reduce((a, b) => a + b, 0) / (vals.length || 1)
}

function variance(vals: number[], mu = mean(vals)) {
  if (vals.length < 2) return 1e-3
  return vals.reduce((s, v) => s + (v - mu) ** 2, 0) / (vals.length - 1) + 1e-6
}

function sigmoid(z: number) {
  if (z > 20) return 1
  if (z < -20) return 0
  return 1 / (1 + Math.exp(-z))
}

function routeKey(row: MovementRow) {
  return `${row.origin_building_id || 'unknown'}→${row.dest_building_id}`
}

/** 선형 SVM (hinge + L2) — 결정함수 점수 */
function linearSvmScores(xs: number[][], labels: number[], epochs = 40, lr = 0.05, lambda = 0.01) {
  const d = xs[0].length
  let w = Array(d).fill(0)
  let b = 0
  for (let e = 0; e < epochs; e += 1) {
    for (let i = 0; i < xs.length; i += 1) {
      const y = labels[i] === 1 ? 1 : -1
      const margin = y * (b + xs[i].reduce((s, v, j) => s + w[j] * v, 0))
      for (let j = 0; j < d; j += 1) w[j] *= 1 - lr * lambda
      if (margin < 1) {
        b += lr * y
        for (let j = 0; j < d; j += 1) w[j] += lr * y * xs[i][j]
      }
    }
  }
  return xs.map((x) => b + x.reduce((s, v, j) => s + w[j] * v, 0))
}

function logisticScores(xs: number[][], labels: number[], steps = 200, lr = 0.4) {
  const d = xs[0].length
  let w = Array(d).fill(0)
  let b = 0
  for (let step = 0; step < steps; step += 1) {
    let gb = 0
    const gw = Array(d).fill(0)
    for (let i = 0; i < xs.length; i += 1) {
      const z = b + xs[i].reduce((s, v, j) => s + w[j] * v, 0)
      const err = sigmoid(z) - labels[i]
      gb += err
      for (let j = 0; j < d; j += 1) gw[j] += err * xs[i][j]
    }
    b -= (lr * gb) / xs.length
    for (let j = 0; j < d; j += 1) w[j] -= (lr * gw[j]) / xs.length
  }
  return { predict: (x: number[]) => sigmoid(b + x.reduce((s, v, j) => s + w[j] * v, 0)), threshold: 0.5 }
}

function ldaPredict(xs: number[][], labels: number[]) {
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
  // 2x2 solve
  const det = Sw[0][0] * Sw[1][1] - Sw[0][1] * Sw[1][0]
  if (Math.abs(det) < 1e-12) return null
  const w = [
    (Sw[1][1] * diff[0] - Sw[0][1] * diff[1]) / det,
    (-Sw[1][0] * diff[0] + Sw[0][0] * diff[1]) / det,
  ]
  const mid = means[0].map((v, i) => (v + means[1][i]) / 2)
  const bias = -(w[0] * mid[0] + w[1] * mid[1])
  return { predict: (x: number[]) => w[0] * x[0] + w[1] * x[1] + bias, threshold: 0 }
}

function gaussianNbPredict(xs: number[][], labels: number[]) {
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
  return {
    predict: (x: number[]) => {
      const logPost = [0, 1].map((c) => {
        let s = Math.log(Math.max(priors[c], 1e-9))
        for (let d = 0; d < dim; d += 1) s += logGauss(x[d], stats[c][d].mu, stats[c][d].var)
        return s
      })
      return logPost[1] - logPost[0]
    },
    threshold: 0,
  }
}

function perceptronPredict(xs: number[][], labels: number[], epochs = 20) {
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
  return { predict: (x: number[]) => b + x.reduce((s, v, j) => s + w[j] * v, 0), threshold: 0 }
}

function svmPredict(xs: number[][], labels: number[]) {
  const scores = linearSvmScores(xs, labels)
  // re-fit to get predictor — run same training and capture w,b
  const d = xs[0].length
  let w = Array(d).fill(0)
  let b = 0
  const epochs = 40
  const lr = 0.05
  const lambda = 0.01
  for (let e = 0; e < epochs; e += 1) {
    for (let i = 0; i < xs.length; i += 1) {
      const y = labels[i] === 1 ? 1 : -1
      const margin = y * (b + xs[i].reduce((s, v, j) => s + w[j] * v, 0))
      for (let j = 0; j < d; j += 1) w[j] *= 1 - lr * lambda
      if (margin < 1) {
        b += lr * y
        for (let j = 0; j < d; j += 1) w[j] += lr * y * xs[i][j]
      }
    }
  }
  void scores
  return { predict: (x: number[]) => b + x.reduce((s, v, j) => s + w[j] * v, 0), threshold: 0 }
}

function kmeansPredict(xs: number[][], labels: number[], k = 3) {
  const n = xs.length
  const d = xs[0].length
  const centers = xs.slice(0, Math.min(k, n)).map((row) => [...row])
  while (centers.length < k) centers.push(xs[centers.length % n].map((v) => v + Math.random() * 0.01))
  const assign = Array(n).fill(0)
  for (let t = 0; t < 20; t += 1) {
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
  return {
    predict: (x: number[]) => {
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < k; c += 1) {
        let dist = 0
        for (let j = 0; j < d; j += 1) dist += (x[j] - centers[c][j]) ** 2
        if (dist < bestD) {
          bestD = dist
          best = c
        }
      }
      return rates[best]
    },
    threshold: 0.5,
  }
}

type Predictor = { predict: (x: number[]) => number; threshold: number }

function meshDecision(
  predictor: Predictor,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  nx = 36,
  ny = 28,
) {
  const cells: number[] = []
  for (let j = 0; j < ny; j += 1) {
    const y = yMin + ((j + 0.5) / ny) * (yMax - yMin)
    for (let i = 0; i < nx; i += 1) {
      const x = xMin + ((i + 0.5) / nx) * (xMax - xMin)
      cells.push(predictor.predict([x, y]) >= predictor.threshold ? 1 : 0)
    }
  }
  return { nx, ny, xMin, xMax, yMin, yMax, cells }
}

function subsample<T>(arr: T[], max = 140): T[] {
  if (arr.length <= max) return arr
  const step = arr.length / max
  const out: T[] = []
  for (let i = 0; i < max; i += 1) out.push(arr[Math.floor(i * step)])
  return out
}

const SECTIONS: {
  id: string
  title: string
  models: { id: string; name: string; fit: (xs: number[][], labels: number[]) => Predictor | null }[]
}[] = [
  {
    id: 'prob-discriminant',
    title: '확률 · 판별 분류',
    models: [
      { id: 'logistic', name: '로지스틱', fit: (xs, y) => logisticScores(xs, y) },
      { id: 'lda', name: 'LDA', fit: (xs, y) => ldaPredict(xs, y) },
      { id: 'gaussian_nb', name: 'Gaussian NB', fit: (xs, y) => gaussianNbPredict(xs, y) },
      { id: 'svm', name: '선형 SVM', fit: (xs, y) => svmPredict(xs, y) },
    ],
  },
  {
    id: 'clustering',
    title: '군집 · 혼합',
    models: [
      { id: 'kmeans', name: 'KMeans', fit: (xs, y) => kmeansPredict(xs, y) },
      { id: 'svm', name: '선형 SVM', fit: (xs, y) => svmPredict(xs, y) },
    ],
  },
  {
    id: 'online',
    title: '온라인 · 마진',
    models: [
      { id: 'perceptron', name: '퍼셉트론', fit: (xs, y) => perceptronPredict(xs, y) },
      { id: 'svm', name: '선형 SVM', fit: (xs, y) => svmPredict(xs, y) },
    ],
  },
]

export function buildScatterPanels(
  rows: MovementRow[],
  slowMin: number,
  buildingLabel: (id?: string | null) => string,
) {
  const usable = rows.filter((r) => Number.isFinite(Number(r.duration_min)) && r.dest_building_id)
  if (usable.length < 8) return null

  const routeIds = [...new Set(usable.map(routeKey))]
  const routeIndex = new Map(routeIds.map((k, i) => [k, i]))
  const routeLabels = routeIds.map((key) => {
    const [from, to] = key.split('→')
    return `${buildingLabel(from)} → ${buildingLabel(to)}`
  })

  const labels = usable.map((r) => (Number(r.duration_min) >= slowMin ? 1 : 0))
  const pointsAll: Point2[] = usable.map((r) => ({
    x: Number(r.duration_min),
    y: routeIndex.get(routeKey(r)) || 0,
    label: Number(r.duration_min) >= slowMin ? 1 : 0,
    route: routeLabels[routeIndex.get(routeKey(r)) || 0],
  }))

  // 모델 학습용 정규화 좌표
  const xVals = pointsAll.map((p) => p.x)
  const yVals = pointsAll.map((p) => p.y)
  const xMin = Math.min(...xVals)
  const xMax = Math.max(...xVals)
  const yMin = -0.5
  const yMax = Math.max(...yVals) + 0.5
  const xs = pointsAll.map((p) => [
    (p.x - xMin) / Math.max(xMax - xMin, 1e-6),
    (p.y - yMin) / Math.max(yMax - yMin, 1e-6),
  ])

  const points = subsample(pointsAll).map((p) => ({
    x: Math.round(p.x * 100) / 100,
    y: p.y,
    label: p.label,
  }))

  const sections = SECTIONS.map((section) => {
    const plots = section.models
      .map((model) => {
        const pred = model.fit(xs, labels)
        if (!pred) return null
        // mesh는 정규화 공간에서 예측 후 원 좌표 메타만 보관
        const nx = 36
        const ny = Math.max(12, routeIds.length * 6)
        const cells: number[] = []
        for (let j = 0; j < ny; j += 1) {
          const yRaw = yMin + ((j + 0.5) / ny) * (yMax - yMin)
          const yN = (yRaw - yMin) / Math.max(yMax - yMin, 1e-6)
          for (let i = 0; i < nx; i += 1) {
            const xRaw = xMin + ((i + 0.5) / nx) * (xMax - xMin)
            const xN = (xRaw - xMin) / Math.max(xMax - xMin, 1e-6)
            cells.push(pred.predict([xN, yN]) >= pred.threshold ? 1 : 0)
          }
        }
        return {
          model: model.id,
          name: model.name,
          grid: { nx, ny, xMin, xMax, yMin, yMax, cells },
        }
      })
      .filter(Boolean)

    // 기준선: 소요시간 임계 (수직 경계)
    if (section.id === 'prob-discriminant') {
      plots.push({
        model: 'threshold',
        name: `임계 ${slowMin}분`,
        grid: (() => {
          const nx = 36
          const ny = Math.max(12, routeIds.length * 6)
          const cells: number[] = []
          for (let j = 0; j < ny; j += 1) {
            for (let i = 0; i < nx; i += 1) {
              const xRaw = xMin + ((i + 0.5) / nx) * (xMax - xMin)
              cells.push(xRaw >= slowMin ? 1 : 0)
            }
          }
          return { nx, ny, xMin, xMax, yMin, yMax, cells }
        })(),
      })
    }

    return { id: section.id, title: section.title, plots }
  })

  // 기준선 섹션: 구간 중앙값 경계
  const medians = new Map<number, number>()
  for (const id of routeIds) {
    const idx = routeIndex.get(id)!
    const vals = usable.filter((r) => routeKey(r) === id).map((r) => Number(r.duration_min)).sort((a, b) => a - b)
    const mid = Math.floor(vals.length / 2)
    medians.set(idx, vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2)
  }
  sections.push({
    id: 'baseline',
    title: '기준선',
    plots: [
      {
        model: 'route_median',
        name: '구간 중앙값',
        grid: (() => {
          const nx = 36
          const ny = Math.max(12, routeIds.length * 6)
          const cells: number[] = []
          for (let j = 0; j < ny; j += 1) {
            const yRaw = yMin + ((j + 0.5) / ny) * (yMax - yMin)
            const routeIdx = Math.max(0, Math.min(routeIds.length - 1, Math.round(yRaw)))
            const med = medians.get(routeIdx) ?? slowMin
            for (let i = 0; i < nx; i += 1) {
              const xRaw = xMin + ((i + 0.5) / nx) * (xMax - xMin)
              cells.push(xRaw >= med ? 1 : 0)
            }
          }
          return { nx, ny, xMin, xMax, yMin, yMax, cells }
        })(),
      },
      {
        model: 'svm',
        name: '선형 SVM',
        grid: (() => {
          const pred = svmPredict(xs, labels)!
          const nx = 36
          const ny = Math.max(12, routeIds.length * 6)
          const cells: number[] = []
          for (let j = 0; j < ny; j += 1) {
            const yRaw = yMin + ((j + 0.5) / ny) * (yMax - yMin)
            const yN = (yRaw - yMin) / Math.max(yMax - yMin, 1e-6)
            for (let i = 0; i < nx; i += 1) {
              const xRaw = xMin + ((i + 0.5) / nx) * (xMax - xMin)
              const xN = (xRaw - xMin) / Math.max(xMax - xMin, 1e-6)
              cells.push(pred.predict([xN, yN]) >= pred.threshold ? 1 : 0)
            }
          }
          return { nx, ny, xMin, xMax, yMin, yMax, cells }
        })(),
      },
    ],
  })

  return {
    axes: { x: '소요시간(분)', y: '구간' },
    routeLabels,
    points,
    slowMin,
    sections,
  }
}
