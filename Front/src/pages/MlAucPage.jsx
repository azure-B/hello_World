import { useEffect, useMemo, useState } from 'react'
import { ArrowClockwise, ChartBar } from '@phosphor-icons/react'
import SectionCard from '../components/common/SectionCard'
import api from '../api'
import MlAucCharts from './MlAucCharts'
import MlAucAnalysis from './MlAucAnalysis'
import MlAucScatter from './MlAucScatter'
import './MlAucPage.css'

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

/** 비슷한 학습 계열끼리 묶고, 섹션마다 loss·도출 방식을 고정 표기 */
const MODEL_SECTORS = [
  {
    id: 'prob-discriminant',
    title: '확률 · 판별 분류',
    models: ['conditional_prob', 'gaussian_nb', 'lda', 'logistic'],
    loss: '이동 로그를 이진 라벨로 둡니다. 소요시간 ≥ 임계(기본 5분)이면 느림(y=1), 아니면 빠름(y=0). 각 모델은 느림 사후확률 또는 판별 점수를 최대화하는 쪽으로 맞춥니다.',
    derivation:
      '조건부확률은 구간별 P(느림|경로), NB·로지스틱은 P(y=1|특징), LDA는 선형 판별 점수를 낸 뒤 동일 라벨에 대해 ROC-AUC·임계 정확도를 계산합니다.',
  },
  {
    id: 'regression',
    title: '회귀 · 소요시간 예측',
    models: ['mle_linear', 'bayesian_linear', 'gaussian_process'],
    loss: '라벨이 아니라 연속 소요시간(분)을 예측합니다. MLE·베이지안 선형은 제곱오차(가능도) 계열, GP는 RBF 커널 회귀 가능도로 맞춥니다.',
    derivation:
      '학습된 모델이 예측한 소요시간을 점수로 쓰고, 임계(분) 이상이면 느림으로 간주해 ROC-AUC를 산출합니다. GP는 홀드아웃 일부로만 커널을 맞춰 전 구간에 점수를 냅니다.',
  },
  {
    id: 'clustering',
    title: '군집 · 혼합 모델',
    models: ['kmeans', 'gmm'],
    loss: '직접 분류 손실 대신 특징 공간 군집/혼합을 맞춥니다. KMeans는 할당 거리, GMM은 성분 가능도(EM)입니다.',
    derivation:
      'KMeans는 클러스터마다 느림 비율을 점수화하고, GMM은 느림 쪽 성분 responsibility를 점수로 씁니다. 그 점수로 ROC-AUC를 비교합니다.',
  },
  {
    id: 'online',
    title: '온라인 선형',
    models: ['perceptron'],
    loss: '퍼셉트론 오분류 업데이트: 예측 부호가 틀리면 가중치를 라벨 방향으로 한 번 보정합니다.',
    derivation: '학습 후 결정함수(가중 합) 값을 점수로 쓰고, 0 기준으로 이진 분류·ROC-AUC를 계산합니다.',
  },
  {
    id: 'baseline',
    title: '기준선',
    models: ['route_median'],
    loss: '학습 손실 없음. 동일 출발→도착 구간의 관측 소요시간 중앙값을 점수로 둡니다.',
    derivation: '구간 중앙값 ≥ 임계이면 느림으로 보고, 다른 모델과 같은 ROC-AUC·정확도 지표로 비교합니다.',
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

export default function MlAucPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api
      .get('/ml/auc-compare', { params: { limit: 500, slowMin: 5 } })
      .then((res) => {
        if (active) setData(res.data || res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'AUC 비교를 불러오지 못했어요.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reload])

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

  const orphanRows = useMemo(() => {
    const known = new Set(MODEL_SECTORS.flatMap((s) => s.models))
    return models.filter((row) => !known.has(row.model))
  }, [models])

  const slowMin = data?.slowMin ?? 5

  return (
    <div className="ml-auc-page">
      <section className="ml-auc-page__intro" aria-labelledby="ml-auc-title">
        <h1 id="ml-auc-title">ML AUC 비교</h1>
        <p>이동 로그의 느림/빠름을 같은 기준으로 두고, 계열별 모델 ROC-AUC를 비교합니다.</p>
      </section>

      <SectionCard className="ml-auc-toolbar">
        <div className="ml-auc-toolbar__meta">
          <span>
            <ChartBar size={16} weight="fill" aria-hidden="true" />
          </span>
          <div>
            <strong>{loading ? '불러오는 중…' : `로그 ${data?.logCount ?? 0}건`}</strong>
            <small>
              {data?.source === 'logs' && `임계 ${slowMin}분 · 소요시간 ≥ ${slowMin}분이면 느림`}
              {data?.source === 'survey-fallback' && '로그 부족 → 설문 폴백'}
              {data?.source === 'empty' && '데이터 없음'}
            </small>
          </div>
        </div>
        <button type="button" className="ml-auc-refresh" onClick={() => setReload((n) => n + 1)} disabled={loading}>
          <ArrowClockwise size={16} aria-hidden="true" /> 다시
        </button>
      </SectionCard>

      <SectionCard className="ml-auc-loss">
        <h2>공통 라벨 · 평가</h2>
        <p>
          <strong>라벨</strong> 소요시간 ≥ {slowMin}분이면 느림(1), 아니면 빠름(0).
        </p>
        <p>
          <strong>평가</strong> 모델 점수로 ROC-AUC를 구하고, 계열별 임계에서 정확도·균형 정확도를 함께 표시합니다.
        </p>
      </SectionCard>

      {error && (
        <p className="ml-auc-error" role="alert">
          {error}
        </p>
      )}

      {best && (
        <SectionCard className="ml-auc-best">
          <p>
            최고 AUC · <strong>{MODEL_LABEL[best.model] || best.model}</strong>{' '}
            <em>{best.auc?.toFixed(4)}</em>
          </p>
        </SectionCard>
      )}

      {(data?.distribution || models.length > 0) && (
        <SectionCard className="ml-auc-analysis-card">
          <MlAucAnalysis
            distribution={data?.distribution}
            models={models}
            modelLabel={MODEL_LABEL}
            slowMin={slowMin}
          />
        </SectionCard>
      )}

      {data?.scatter && (
        <SectionCard className="ml-auc-scatter-card">
          <MlAucScatter scatter={data.scatter} />
        </SectionCard>
      )}

      {sectors.length > 0 && (
        <SectionCard className="ml-auc-charts-card">
          <MlAucCharts
            sectors={sectors}
            bestModel={best?.model}
            modelLabel={MODEL_LABEL}
          />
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

      {orphanRows.length > 0 && (
        <SectionCard className="ml-auc-sector">
          <header className="ml-auc-sector__head">
            <h2>기타</h2>
            <span>{orphanRows.length}개</span>
          </header>
          <ol className="ml-auc-cards" aria-label="기타 AUC">
            {orphanRows.map((row) => (
              <ModelCard key={row.model} row={row} isBest={best && row.model === best.model} />
            ))}
          </ol>
        </SectionCard>
      )}

      {!loading && models.length === 0 && !error && (
        <SectionCard className="ml-auc-table-card">
          <p className="ml-auc-empty">표시할 결과가 없습니다.</p>
        </SectionCard>
      )}
    </div>
  )
}
