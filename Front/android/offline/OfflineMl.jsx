import { useMemo, useState, useTransition } from 'react'
import { ArrowClockwise, ChartBar } from '@phosphor-icons/react'
import { compareMovementAuc } from '../../../Back/src/utils/ml-auc-compare'
import SectionCard from '../../src/components/common/SectionCard/SectionCard'
import MlAucCharts from '../../src/pages/MlAucCharts'
import MlAucAnalysis from '../../src/pages/MlAucAnalysis'
import MlAucScatter from '../../src/pages/MlAucScatter'
import '../../src/pages/MlAucPage.css'
import observations from './mlObservations.json'

const MODEL_LABEL = {
  conditional_prob: '조건부확률',
  gaussian_nb: 'Gaussian NB',
  mle_linear: 'MLE 선형회귀',
  bayesian_linear: '베이지안 선형',
  lda: 'LDA',
  logistic: '로지스틱 회귀',
  kmeans: 'KMeans',
  gmm: 'GMM',
  gaussian_process: '가우시안 프로세스',
  perceptron: '퍼셉트론',
  route_median: '구간 중앙값',
}

const MODEL_SECTORS = [
  {
    id: 'prob-discriminant',
    title: '확률 · 판별 분류',
    models: ['conditional_prob', 'gaussian_nb', 'lda', 'logistic'],
    loss: '이동 로그를 이진 라벨로 둡니다. 소요시간 ≥ 임계(기본 5분)이면 느림(y=1), 아니면 빠름(y=0).',
    derivation: '각 모델이 낸 점수로 ROC-AUC·임계 정확도를 계산합니다. 학습·평가는 기기 안에서만 수행합니다.',
  },
  {
    id: 'regression',
    title: '회귀 · 소요시간 예측',
    models: ['mle_linear', 'bayesian_linear', 'gaussian_process'],
    loss: '연속 소요시간(분)을 예측합니다. MLE·베이지안 선형은 제곱오차, GP는 RBF 커널 회귀입니다.',
    derivation: '예측 소요시간을 점수로 쓰고 임계 이상이면 느림으로 보고 ROC-AUC를 산출합니다.',
  },
  {
    id: 'clustering',
    title: '군집 · 혼합 모델',
    models: ['kmeans', 'gmm'],
    loss: '특징 공간 군집/혼합을 맞춥니다. KMeans는 할당 거리, GMM은 성분 가능도(EM)입니다.',
    derivation: 'KMeans는 클러스터 느림 비율, GMM은 느림 성분 responsibility를 점수로 씁니다.',
  },
  {
    id: 'online',
    title: '온라인 선형',
    models: ['perceptron'],
    loss: '퍼셉트론 오분류 업데이트로 가중치를 보정합니다.',
    derivation: '결정함수 값을 점수로 쓰고 ROC-AUC를 계산합니다.',
  },
  {
    id: 'baseline',
    title: '기준선',
    models: ['route_median'],
    loss: '동일 출발→도착 구간 중앙값을 점수로 둡니다.',
    derivation: '다른 모델과 같은 ROC-AUC·정확도 지표로 비교합니다.',
  },
]

function ModelCard({ row, isBest }) {
  return (
    <li className={isBest ? 'is-best' : undefined}>
      <div className="ml-auc-cards__head">
        <strong>{MODEL_LABEL[row.model] || row.model}</strong>
      </div>
      <div className="ml-auc-bars__track" aria-hidden="true">
        <i style={{ width: `${Math.max(4, Math.min(100, (row.auc ?? 0) * 100))}%` }} />
      </div>
      <dl>
        <div>
          <dt>AUC</dt>
          <dd>{row.auc == null ? '—' : row.auc.toFixed(4)}</dd>
        </div>
        <div>
          <dt>정확도</dt>
          <dd>{row.accuracy == null ? '—' : row.accuracy.toFixed(3)}</dd>
        </div>
        <div>
          <dt>균형</dt>
          <dd>{row.balancedAccuracy == null ? '—' : row.balancedAccuracy.toFixed(3)}</dd>
        </div>
      </dl>
    </li>
  )
}

export default function OfflineMl() {
  const [slowMin, setSlowMin] = useState(5)
  const [nonce, setNonce] = useState(0)
  const [pending, startTransition] = useTransition()

  const data = useMemo(() => {
    void nonce
    const rows = observations.rows || []
    const comparison = compareMovementAuc(rows, slowMin)
    return {
      logCount: rows.length,
      store: 'on-device',
      ...comparison,
    }
  }, [slowMin, nonce])

  const models = data?.models || []
  const best = models.find((m) => m.auc != null)
  const byModel = useMemo(() => {
    const map = new Map()
    for (const row of models) map.set(row.model, row)
    return map
  }, [models])

  const sectors = useMemo(
    () =>
      MODEL_SECTORS.map((sector) => ({
        ...sector,
        rows: sector.models
          .map((id) => byModel.get(id))
          .filter(Boolean)
          .sort((a, b) => (b.auc ?? -1) - (a.auc ?? -1)),
      })).filter((sector) => sector.rows.length > 0),
    [byModel],
  )

  return (
    <div className="ml-auc-page">
      <section className="ml-auc-page__intro" aria-labelledby="offline-ml-title">
        <h1 id="offline-ml-title">온디바이스 ML AUC</h1>
        <p>서버 없이 휴대폰에서 설문·이동 로그로 모델을 학습·비교합니다.</p>
      </section>

      <SectionCard className="ml-auc-toolbar">
        <div className="ml-auc-toolbar__meta">
          <span>
            <ChartBar size={16} weight="fill" aria-hidden="true" />
          </span>
          <div>
            <strong>{pending ? '다시 계산 중…' : `로그 ${data.logCount}건 · 기기 로컬`}</strong>
            <small>임계 {slowMin}분 · 소요시간 ≥ {slowMin}분이면 느림</small>
          </div>
        </div>
        <button
          type="button"
          className="ml-auc-refresh"
          onClick={() => startTransition(() => setNonce((n) => n + 1))}
          disabled={pending}
        >
          <ArrowClockwise size={16} aria-hidden="true" /> 다시
        </button>
      </SectionCard>

      <SectionCard className="ml-auc-loss">
        <h2>공통 라벨 · 평가</h2>
        <p>
          <strong>라벨</strong> 소요시간 ≥ {slowMin}분이면 느림(1), 아니면 빠름(0).
        </p>
        <label className="offline-ml__slow">
          느림 임계(분)
          <input
            type="number"
            min={1}
            max={30}
            step={1}
            value={slowMin}
            onChange={(e) => {
              const next = Math.max(1, Math.min(30, Number(e.target.value) || 5))
              startTransition(() => setSlowMin(next))
            }}
          />
        </label>
      </SectionCard>

      {best && (
        <SectionCard className="ml-auc-best">
          <p>
            최고 AUC · <strong>{MODEL_LABEL[best.model] || best.model}</strong>{' '}
            <em>{best.auc?.toFixed(4)}</em>
          </p>
        </SectionCard>
      )}

      {(data.distribution || models.length > 0) && (
        <SectionCard className="ml-auc-analysis-card">
          <MlAucAnalysis
            distribution={data.distribution}
            models={models}
            modelLabel={MODEL_LABEL}
            slowMin={slowMin}
          />
        </SectionCard>
      )}

      {data.scatter && (
        <SectionCard className="ml-auc-scatter-card">
          <MlAucScatter scatter={data.scatter} />
        </SectionCard>
      )}

      {sectors.length > 0 && (
        <SectionCard className="ml-auc-charts-card">
          <MlAucCharts sectors={sectors} bestModel={best?.model} modelLabel={MODEL_LABEL} />
        </SectionCard>
      )}

      {sectors.map((sector) => (
        <SectionCard key={sector.id} className="ml-auc-sector">
          <header className="ml-auc-sector__head">
            <h2>{sector.title}</h2>
            <span>{sector.rows.length}개</span>
          </header>
          <dl className="ml-auc-sector__meta">
            <div>
              <dt>Loss</dt>
              <dd>{sector.loss}</dd>
            </div>
            <div>
              <dt>결과 도출</dt>
              <dd>{sector.derivation}</dd>
            </div>
          </dl>
          <ol className="ml-auc-cards" aria-label={`${sector.title} AUC`}>
            {sector.rows.map((row) => (
              <ModelCard key={row.model} row={row} isBest={best && row.model === best.model} />
            ))}
          </ol>
        </SectionCard>
      ))}
    </div>
  )
}
