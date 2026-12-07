-- 이동 실측 / 식사 피드백 최소 스키마
-- Supabase SQL Editor에서 실행 후 API 스모크 테스트:
--   cd Back && npx tsx scripts/smoke-ml-obs.mjs

create table if not exists "MovementObservation" (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  origin_building_id text,
  dest_building_id text not null,
  origin_floor int,
  dest_floor int,
  started_at timestamptz not null,
  arrived_at timestamptz not null,
  duration_min numeric(8, 2) not null check (duration_min >= 0),
  weekday int not null check (weekday between 0 and 6),
  slot_hour int not null check (slot_hour between 0 and 23),
  weather text,
  source text not null default 'gps' check (source in ('gps', 'manual', 'demo')),
  created_at timestamptz not null default now()
);

create index if not exists movement_observation_route_idx
  on "MovementObservation" (origin_building_id, dest_building_id);

create index if not exists movement_observation_time_idx
  on "MovementObservation" (weekday, slot_hour);

create table if not exists "MealFeedback" (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  place_id text not null,
  waited_min numeric(8, 2) check (waited_min is null or waited_min >= 0),
  ate_min numeric(8, 2) check (ate_min is null or ate_min >= 0),
  total_min numeric(8, 2) check (total_min is null or total_min >= 0),
  arrived_at_hour int check (arrived_at_hour is null or arrived_at_hour between 0 and 23),
  weekday int check (weekday is null or weekday between 0 and 6),
  gap_min numeric(8, 2) check (gap_min is null or gap_min >= 0),
  created_at timestamptz not null default now()
);

create index if not exists meal_feedback_place_idx
  on "MealFeedback" (place_id, weekday, arrived_at_hour);

-- 서버(service_role)만 쓰도록 anon 쓰기 차단 (선택)
alter table "MovementObservation" enable row level security;
alter table "MealFeedback" enable row level security;

drop policy if exists movement_observation_service_all on "MovementObservation";
create policy movement_observation_service_all
  on "MovementObservation"
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists meal_feedback_service_all on "MealFeedback";
create policy meal_feedback_service_all
  on "MealFeedback"
  for all
  to service_role
  using (true)
  with check (true);

grant select, insert, update, delete on table "MovementObservation" to service_role;
grant select, insert, update, delete on table "MealFeedback" to service_role;
