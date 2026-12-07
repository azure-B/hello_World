/**
 * 설문 JSON → MovementObservation / MealFeedback 시드
 *
 * 사전: Back/supabase/ml_observations.sql 을 Supabase SQL Editor에서 실행
 * 1) py -3 scripts/export-survey-seed.py
 * 2) npx tsx scripts/seed-survey-ml-obs.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const back = resolve(here, '..')

const envText = readFileSync(resolve(root, '.env'), 'utf8')
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((line) => line && !line.trimStart().startsWith('#') && line.includes('='))
    .map((line) => {
      const i = line.indexOf('=')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
)

const URL = env.SUPABASE_URL
const KEY = env.SUPABASE_SERVICE_ROLE_KEY
if (!URL || !KEY) {
  console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 필요')
  process.exit(1)
}

const seedPath = resolve(back, 'data/survey-seed.json')
const seed = JSON.parse(readFileSync(seedPath, 'utf8'))
const supabase = createClient(URL, KEY)

function sqlLiteral(v) {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'number') return String(v)
  return `'${String(v).replace(/'/g, "''")}'`
}

function buildSqlBundle() {
  const schema = readFileSync(resolve(back, 'supabase/ml_observations.sql'), 'utf8')
  const moveSql = seed.movements.map((m) => {
    const id = randomUUID()
    return `insert into "MovementObservation" (
  id, user_id, origin_building_id, dest_building_id, origin_floor, dest_floor,
  started_at, arrived_at, duration_min, weekday, slot_hour, weather, source
) values (
  '${id}', ${sqlLiteral(m.user_id)}, ${sqlLiteral(m.origin_building_id)}, ${sqlLiteral(m.dest_building_id)},
  ${sqlLiteral(m.origin_floor)}, ${sqlLiteral(m.dest_floor)}, ${sqlLiteral(m.started_at)}, ${sqlLiteral(m.arrived_at)},
  ${sqlLiteral(m.duration_min)}, ${sqlLiteral(m.weekday)}, ${sqlLiteral(m.slot_hour)}, ${sqlLiteral(m.weather)}, ${sqlLiteral(m.source)}
);`
  })
  const mealSql = seed.meals.map((m) => {
    const id = randomUUID()
    return `insert into "MealFeedback" (
  id, user_id, place_id, waited_min, ate_min, total_min, arrived_at_hour, weekday, gap_min
) values (
  '${id}', ${sqlLiteral(m.user_id)}, ${sqlLiteral(m.place_id)}, ${sqlLiteral(m.waited_min)},
  ${sqlLiteral(m.ate_min)}, ${sqlLiteral(m.total_min)}, ${sqlLiteral(m.arrived_at_hour)},
  ${sqlLiteral(m.weekday)}, ${sqlLiteral(m.gap_min)}
);`
  })
  return `${schema}

-- survey seed (${seed.movement_count} movements, ${seed.meal_count} meals)
begin;
delete from "MovementObservation" where user_id = 'mocked_user_id' or user_id like 'survey-%';
delete from "MealFeedback" where user_id = 'mocked_user_id' or user_id like 'survey-%';
${moveSql.join('\n')}
${mealSql.join('\n')}
commit;
`
}

async function tableReady(name) {
  const { error } = await supabase.from(name).select('id').limit(1)
  return !error
}

async function chunkInsert(table, rows, size = 100) {
  let inserted = 0
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size)
    const { error, count } = await supabase.from(table).insert(chunk, { count: 'exact' })
    if (error) throw new Error(`${table} insert failed: ${error.message}`)
    inserted += count ?? chunk.length
  }
  return inserted
}

const sqlOut = resolve(back, 'supabase/ml_observations_with_survey_seed.sql')
mkdirSync(resolve(back, 'supabase'), { recursive: true })
writeFileSync(sqlOut, buildSqlBundle(), 'utf8')
console.log('SQL bundle:', sqlOut)
console.log(`seed movements=${seed.movement_count} meals=${seed.meal_count}`)

const moveOk = await tableReady('MovementObservation')
const mealOk = await tableReady('MealFeedback')
if (!moveOk || !mealOk) {
  console.error('\nSupabase 테이블이 아직 없습니다.')
  console.error('1) https://supabase.com/dashboard/project/svsjbodlmjbfzffkxlrz/sql/new')
  console.error('2) ml_observations_with_survey_seed.sql 내용을 붙여넣고 Run')
  console.error('   또는 ml_observations.sql 실행 후 이 스크립트를 다시 실행하세요.')
  process.exit(2)
}

console.log('clearing previous mocked_user_id / survey-* rows...')
await supabase.from('MovementObservation').delete().or('user_id.eq.mocked_user_id,user_id.like.survey-%')
await supabase.from('MealFeedback').delete().or('user_id.eq.mocked_user_id,user_id.like.survey-%')

const mCount = await chunkInsert('MovementObservation', seed.movements)
const fCount = await chunkInsert('MealFeedback', seed.meals)
console.log(`inserted MovementObservation=${mCount} MealFeedback=${fCount}`)

const { count: mc } = await supabase
  .from('MovementObservation')
  .select('*', { count: 'exact', head: true })
  .eq('user_id', 'mocked_user_id')
const { count: fc } = await supabase
  .from('MealFeedback')
  .select('*', { count: 'exact', head: true })
  .eq('user_id', 'mocked_user_id')
console.log(`verify mocked_user_id rows movements=${mc} meals=${fc}`)
console.log('OK seed-survey-ml-obs')
