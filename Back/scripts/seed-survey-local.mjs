/** 설문 → 로컬 SQLite (Supabase 테이블 없을 때) */
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const envText = readFileSync(resolve(root, '.env'), 'utf8')
for (const line of envText.split(/\r?\n/)) {
  if (!line || line.trimStart().startsWith('#') || !line.includes('=')) continue
  const i = line.indexOf('=')
  const k = line.slice(0, i).trim()
  const v = line.slice(i + 1).trim()
  if (!process.env[k]) process.env[k] = v
}
process.env.ML_OBS_STORE = 'local'

const seed = JSON.parse(readFileSync(resolve(here, '../data/survey-seed.json'), 'utf8'))
const {
  createMovement,
  createMeal,
  listMovements,
  listMeals,
  getStoreStatus,
} = await import('../src/services/mlObs.service.ts')

console.log(await getStoreStatus())
for (const row of seed.movements) await createMovement(row)
for (const row of seed.meals) await createMeal(row)
const moves = await listMovements(5)
const meals = await listMeals(5)
console.log({
  insertedMovements: seed.movement_count,
  insertedMeals: seed.meal_count,
  listMove: moves.rows.length,
  listMeal: meals.rows.length,
  sample: { user: moves.rows[0]?.user_id, meal: meals.rows[0]?.ate_min },
})
console.log('OK seed-survey-local')
