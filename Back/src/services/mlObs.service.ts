import supabase, { unwrap } from '../config/supabase'
import {
  insertMealLocal,
  insertMovementLocal,
  listMealsLocal,
  listMovementsLocal,
  localStorePath,
  type MealRow,
  type MovementRow,
} from '../utils/ml-obs-store'

export type { MovementRow, MealRow }
export type StoreKind = 'supabase' | 'local'

let cachedStore: StoreKind | null = null

async function tableExists(name: string) {
  const { error } = await supabase.from(name).select('id').limit(1)
  if (!error) return true
  const msg = String(error.message || '')
  if (/Could not find the table|schema cache|does not exist/i.test(msg)) return false
  // 권한/기타 오류는 supabase로 간주하고 호출부에서 드러냄
  return true
}

export async function resolveStore(force?: StoreKind): Promise<StoreKind> {
  if (force === 'local' || force === 'supabase') {
    cachedStore = force
    return force
  }
  const env = (process.env.ML_OBS_STORE || 'auto').toLowerCase()
  if (env === 'local') {
    cachedStore = 'local'
    return 'local'
  }
  if (env === 'supabase') {
    cachedStore = 'supabase'
    return 'supabase'
  }
  if (cachedStore) return cachedStore
  const ok =
    (await tableExists('MovementObservation')) && (await tableExists('MealFeedback'))
  cachedStore = ok ? 'supabase' : 'local'
  return cachedStore
}

export async function getStoreStatus() {
  const store = await resolveStore()
  const supabaseReady =
    (await tableExists('MovementObservation')) && (await tableExists('MealFeedback'))
  return {
    store,
    supabaseReady,
    localPath: localStorePath(),
    hint: supabaseReady
      ? 'Supabase 테이블 사용 가능'
      : 'Supabase에 테이블 없음 → Back/supabase/ml_observations.sql 실행 후 서버 재시작. 지금은 로컬 SQLite 사용',
  }
}

function durationFromRange(startedAt: string, arrivedAt: string) {
  const a = new Date(startedAt).getTime()
  const b = new Date(arrivedAt).getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) {
    throw new Error('arrived_at은 started_at 이후여야 합니다.')
  }
  return Math.round(((b - a) / 60000) * 100) / 100
}

export type MovementInput = {
  user_id?: string | null
  origin_building_id?: string | null
  dest_building_id: string
  origin_floor?: number | null
  dest_floor?: number | null
  started_at: string
  arrived_at: string
  duration_min?: number
  weekday?: number
  slot_hour?: number
  weather?: string | null
  source?: 'gps' | 'manual' | 'demo'
}

export async function createMovement(input: MovementInput): Promise<{ store: StoreKind; row: MovementRow }> {
  const started = new Date(input.started_at)
  const duration = input.duration_min ?? durationFromRange(input.started_at, input.arrived_at)
  const weekday = input.weekday ?? started.getDay()
  const slot_hour = input.slot_hour ?? started.getHours()
  const payload = {
    user_id: input.user_id ?? null,
    origin_building_id: input.origin_building_id ?? null,
    dest_building_id: input.dest_building_id,
    origin_floor: input.origin_floor ?? null,
    dest_floor: input.dest_floor ?? null,
    started_at: input.started_at,
    arrived_at: input.arrived_at,
    duration_min: duration,
    weekday,
    slot_hour,
    weather: input.weather ?? null,
    source: input.source || 'gps',
  }

  const store = await resolveStore()
  if (store === 'local') {
    return { store, row: insertMovementLocal(payload) }
  }

  const row = await unwrap(
    supabase.from('MovementObservation').insert(payload).select('*').single(),
  )
  return { store, row: row as MovementRow }
}

export async function listMovements(limit = 20): Promise<{ store: StoreKind; rows: MovementRow[] }> {
  const store = await resolveStore()
  if (store === 'local') return { store, rows: listMovementsLocal(limit) }
  const rows = await unwrap(
    supabase
      .from('MovementObservation')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 1000)),
  )
  return { store, rows: (rows || []) as MovementRow[] }
}

export type MealInput = {
  user_id?: string | null
  place_id: string
  waited_min?: number | null
  ate_min?: number | null
  total_min?: number | null
  arrived_at_hour?: number | null
  weekday?: number | null
  gap_min?: number | null
}

export async function createMeal(input: MealInput): Promise<{ store: StoreKind; row: MealRow }> {
  const waited = input.waited_min ?? null
  const ate = input.ate_min ?? null
  const total =
    input.total_min ??
    (waited != null || ate != null ? Math.round(((waited || 0) + (ate || 0)) * 100) / 100 : null)
  const payload = {
    user_id: input.user_id ?? null,
    place_id: input.place_id,
    waited_min: waited,
    ate_min: ate,
    total_min: total,
    arrived_at_hour: input.arrived_at_hour ?? null,
    weekday: input.weekday ?? null,
    gap_min: input.gap_min ?? null,
  }

  const store = await resolveStore()
  if (store === 'local') {
    return { store, row: insertMealLocal(payload) }
  }

  const row = await unwrap(
    supabase.from('MealFeedback').insert(payload).select('*').single(),
  )
  return { store, row: row as MealRow }
}

export async function listMeals(limit = 20): Promise<{ store: StoreKind; rows: MealRow[] }> {
  const store = await resolveStore()
  if (store === 'local') return { store, rows: listMealsLocal(limit) }
  const rows = await unwrap(
    supabase
      .from('MealFeedback')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 200)),
  )
  return { store, rows: (rows || []) as MealRow[] }
}
