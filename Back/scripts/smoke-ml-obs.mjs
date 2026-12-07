/**
 * MovementObservation / MealFeedback 스모크 테스트
 * 사용: cd Back && npx tsx scripts/smoke-ml-obs.mjs
 *
 * - 서비스 레이어(로컬 SQLite 강제) insert/list
 * - 서버가 떠 있으면 HTTP API도 호출
 */
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const envText = readFileSync(resolve(root, '.env'), 'utf8')
for (const line of envText.split(/\r?\n/)) {
  if (!line || line.trimStart().startsWith('#') || !line.includes('=')) continue
  const i = line.indexOf('=')
  const k = line.slice(0, i).trim()
  const v = line.slice(i + 1).trim()
  if (!process.env[k]) process.env[k] = v
}

process.env.ML_OBS_STORE = 'local'

const { createMovement, createMeal, listMovements, listMeals, getStoreStatus } = await import(
  '../src/services/mlObs.service.ts'
)

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const started = new Date(Date.now() - 12 * 60_000).toISOString()
const arrived = new Date().toISOString()

console.log('--- store status ---')
const status = await getStoreStatus()
console.log(status)

console.log('--- create movement ---')
const move = await createMovement({
  origin_building_id: 'bldg-hq',
  dest_building_id: 'bldg-hall',
  origin_floor: 5,
  dest_floor: 1,
  started_at: started,
  arrived_at: arrived,
  weather: 'clear',
  source: 'demo',
})
console.log(move)
assert(move.row.dest_building_id === 'bldg-hall', 'movement dest mismatch')
assert(move.row.duration_min > 0, 'duration should be > 0')

console.log('--- create meal ---')
const meal = await createMeal({
  place_id: 'cafeteria-mill',
  waited_min: 8,
  ate_min: 24.5,
  arrived_at_hour: 12,
  weekday: new Date().getDay(),
  gap_min: 90,
})
console.log(meal)
assert(meal.row.total_min === 32.5, `expected total 32.5 got ${meal.row.total_min}`)

console.log('--- list ---')
const moves = await listMovements(5)
const meals = await listMeals(5)
console.log('movements', moves.rows.length, 'meals', meals.rows.length)
assert(moves.rows.some((r) => r.id === move.row.id), 'movement missing in list')
assert(meals.rows.some((r) => r.id === meal.row.id), 'meal missing in list')

const base = process.env.SMOKE_API_BASE || 'http://localhost:5000'
console.log('--- http smoke', base, '---')
try {
  const health = await fetch(`${base}/health`)
  if (!health.ok) throw new Error(`health ${health.status}`)
  const st = await fetch(`${base}/api/v1/ml/status`).then((r) => r.json())
  console.log('GET /ml/status', st)

  const mRes = await fetch(`${base}/api/v1/ml/movements`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin_building_id: 'bldg-truth',
      dest_building_id: 'bldg-hq',
      started_at: new Date(Date.now() - 8 * 60_000).toISOString(),
      arrived_at: new Date().toISOString(),
      source: 'demo',
    }),
  })
  const mBody = await mRes.json()
  console.log('POST /ml/movements', mRes.status, mBody?.data?.row?.id || mBody)
  assert(mRes.status === 201 && mBody.success, 'http movement failed')

  const fRes = await fetch(`${base}/api/v1/ml/meals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      place_id: 'cafeteria-angol',
      waited_min: 0,
      ate_min: 20,
      arrived_at_hour: 12,
      weekday: 2,
      gap_min: 60,
    }),
  })
  const fBody = await fRes.json()
  console.log('POST /ml/meals', fRes.status, fBody?.data?.row?.id || fBody)
  assert(fRes.status === 201 && fBody.success, 'http meal failed')

  const listM = await fetch(`${base}/api/v1/ml/movements?limit=3`).then((r) => r.json())
  const listF = await fetch(`${base}/api/v1/ml/meals?limit=3`).then((r) => r.json())
  console.log('list movements', listM?.data?.rows?.length, 'meals', listF?.data?.rows?.length)
} catch (err) {
  console.warn('HTTP 스모크 스킵(서버 미기동 가능):', err.message || err)
}

console.log('OK smoke-ml-obs')
