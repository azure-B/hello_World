/**
 * MovementObservation / MealFeedback 로컬 SQLite 저장소.
 * Supabase 테이블이 아직 없을 때 API·스모크 테스트용.
 */
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const DATA_DIR = path.resolve(__dirname, '../../data')
const DB_PATH = path.join(DATA_DIR, 'ml-obs.sqlite')

export type MovementRow = {
  id: string
  user_id: string | null
  origin_building_id: string | null
  dest_building_id: string
  origin_floor: number | null
  dest_floor: number | null
  started_at: string
  arrived_at: string
  duration_min: number
  weekday: number
  slot_hour: number
  weather: string | null
  source: string
  created_at: string
}

export type MealRow = {
  id: string
  user_id: string | null
  place_id: string
  waited_min: number | null
  ate_min: number | null
  total_min: number | null
  arrived_at_hour: number | null
  weekday: number | null
  gap_min: number | null
  created_at: string
}

let db: DatabaseSync | null = null

function getDb() {
  if (db) return db
  fs.mkdirSync(DATA_DIR, { recursive: true })
  db = new DatabaseSync(DB_PATH)
  db.exec(`
    create table if not exists MovementObservation (
      id text primary key,
      user_id text,
      origin_building_id text,
      dest_building_id text not null,
      origin_floor integer,
      dest_floor integer,
      started_at text not null,
      arrived_at text not null,
      duration_min real not null,
      weekday integer not null,
      slot_hour integer not null,
      weather text,
      source text not null default 'gps',
      created_at text not null
    );
    create index if not exists movement_observation_route_idx
      on MovementObservation (origin_building_id, dest_building_id);
    create table if not exists MealFeedback (
      id text primary key,
      user_id text,
      place_id text not null,
      waited_min real,
      ate_min real,
      total_min real,
      arrived_at_hour integer,
      weekday integer,
      gap_min real,
      created_at text not null
    );
    create index if not exists meal_feedback_place_idx
      on MealFeedback (place_id, weekday, arrived_at_hour);
  `)
  return db
}

export function localStorePath() {
  return DB_PATH
}

export function insertMovementLocal(input: Omit<MovementRow, 'id' | 'created_at'> & { id?: string; created_at?: string }): MovementRow {
  const row: MovementRow = {
    id: input.id || randomUUID(),
    user_id: input.user_id ?? null,
    origin_building_id: input.origin_building_id ?? null,
    dest_building_id: input.dest_building_id,
    origin_floor: input.origin_floor ?? null,
    dest_floor: input.dest_floor ?? null,
    started_at: input.started_at,
    arrived_at: input.arrived_at,
    duration_min: input.duration_min,
    weekday: input.weekday,
    slot_hour: input.slot_hour,
    weather: input.weather ?? null,
    source: input.source || 'gps',
    created_at: input.created_at || new Date().toISOString(),
  }
  getDb().prepare(`
    insert into MovementObservation (
      id, user_id, origin_building_id, dest_building_id, origin_floor, dest_floor,
      started_at, arrived_at, duration_min, weekday, slot_hour, weather, source, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row.id, row.user_id, row.origin_building_id, row.dest_building_id, row.origin_floor, row.dest_floor,
    row.started_at, row.arrived_at, row.duration_min, row.weekday, row.slot_hour, row.weather, row.source, row.created_at,
  )
  return row
}

export function listMovementsLocal(limit = 20): MovementRow[] {
  return getDb().prepare(
    `select * from MovementObservation order by created_at desc limit ?`,
  ).all(Math.min(Math.max(limit, 1), 200)) as MovementRow[]
}

export function insertMealLocal(input: Omit<MealRow, 'id' | 'created_at'> & { id?: string; created_at?: string }): MealRow {
  const row: MealRow = {
    id: input.id || randomUUID(),
    user_id: input.user_id ?? null,
    place_id: input.place_id,
    waited_min: input.waited_min ?? null,
    ate_min: input.ate_min ?? null,
    total_min: input.total_min ?? null,
    arrived_at_hour: input.arrived_at_hour ?? null,
    weekday: input.weekday ?? null,
    gap_min: input.gap_min ?? null,
    created_at: input.created_at || new Date().toISOString(),
  }
  getDb().prepare(`
    insert into MealFeedback (
      id, user_id, place_id, waited_min, ate_min, total_min,
      arrived_at_hour, weekday, gap_min, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row.id, row.user_id, row.place_id, row.waited_min, row.ate_min, row.total_min,
    row.arrived_at_hour, row.weekday, row.gap_min, row.created_at,
  )
  return row
}

export function listMealsLocal(limit = 20): MealRow[] {
  return getDb().prepare(
    `select * from MealFeedback order by created_at desc limit ?`,
  ).all(Math.min(Math.max(limit, 1), 200)) as MealRow[]
}
