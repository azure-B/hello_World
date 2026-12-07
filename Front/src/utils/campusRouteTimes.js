import { getRouteAndLateness } from '../api/dashboardApi'
import { CAMPUS_ACTIVITIES, STUDY_LOUNGES } from '../data/campusSpots'
import { pickOngoingClass } from './classEngagement'

const CACHE_TTL_MS = 5 * 60 * 1000
const routeCache = new Map()

function buildingPoint(buildings, id) {
  const b = (buildings || []).find((x) => x.id === id)
  if (!b) return null
  const lat = Number(b.x)
  const lng = Number(b.y)
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}

/** 강의실 코드에서 층 추정: 본부514 → 5, 목양B101 → -1, 백석홀대강당 → null */
export function floorFromRoom(room = '') {
  // 건물명 + 단일 호실. 여러 호실을 나열한 문자열에서 마지막 숫자만 읽지 않는다.
  const m = String(room).trim().match(/^[가-힣\s]*(B)?([1-9]\d?)\d{2}[A-Z]?(?:\s*호(?:실)?)?(?:\s*\([^()\d]*\))?$/i)
  if (!m) return null
  return Number(m[2]) * (m[1] ? -1 : 1)
}

/** 진행 중 수업 → 오늘 마지막으로 끝난 수업 → 본부동 */
function currentOrLastClass(today = [], now = new Date()) {
  const ongoing = pickOngoingClass(today, now)
  if (ongoing?.buildingId) return ongoing
  const ended = [...today]
    .filter((s) => s.buildingId && new Date(s.endAt) <= now)
    .sort((a, b) => new Date(b.endAt) - new Date(a.endAt))
  return ended[0] || null
}

/** 좌표가 출발점을 결정한다. 건물을 명시한 테스트 위치에서만 시간표의 층을 활용한다. */
export function resolveRouteOrigin({ today, now, position }) {
  if (!Number.isFinite(position?.lat) || !Number.isFinite(position?.lng)) return null
  const cls = position.buildingId ? currentOrLastClass(today, now) : null
  return {
    currentBuildingId: position.buildingId,
    floor: cls && position.buildingId === cls.buildingId ? floorFromRoom(cls.room) : null,
    lat: position.lat,
    lng: position.lng,
  }
}

async function cachedRoute(args) {
  const key = JSON.stringify(args)
  const hit = routeCache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data
  const data = await getRouteAndLateness(args)
  routeCache.set(key, { at: Date.now(), data })
  return data
}

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** 학습 공간·캠퍼스 활동이 있는 건물들 */
function spotBuildingIds() {
  const ids = new Set()
  for (const s of [...STUDY_LOUNGES, ...CAMPUS_ACTIVITIES]) {
    if (s.buildingId) ids.add(s.buildingId)
  }
  return [...ids]
}

/**
 * 틈새 추천용 이동 시간 (서버 경로 계산 = 이동&강의 안내와 동일 기준)
 * - toNextTotal: 출발점 → 다음 강의실 (도보 + 엘리베이터)
 * - originBuildingId / originElevator: 지금 건물에서 내려올 때 엘리베이터 (캠퍼스 안일 때만)
 * - buildingLegs[id]: { travel: 출발점→건물 도보, elevator: 그 건물 엘리베이터, toNextTotal: 건물→다음 강의실(도보+엘리베이터) }
 */
export async function fetchGapRouteTimes({ origin, nextClass, buildings, nowAt, includeBuildings = true }) {
  if (!nextClass?.buildingId || !nextClass?.startAt || !origin) return null
  const base = { nextClassStartAt: nextClass.startAt, nowAt }
  const originArgs = {
    currentBuildingId: origin.currentBuildingId,
    lat: origin.lat,
    lng: origin.lng,
  }

  const toNext = await cachedRoute({
    ...base,
    ...originArgs,
    currentFloor: origin.floor,
    nextClassFloor: floorFromRoom(nextClass.room),
    nextClassBuildingId: nextClass.buildingId,
  }).catch(() => null)

  // 서버가 캠퍼스 건물로 스냅했고 3층 이상(또는 층 모름)일 때만 "내려오는" 엘리베이터를 붙임
  const originBuildingId = toNext?.fromBuildingId || null
  const lowFloor = typeof origin.floor === 'number' && origin.floor < 3
  let originElevator = 0
  if (originBuildingId && !lowFloor) {
    const here = await cachedRoute({
      currentBuildingId: originBuildingId,
      lat: origin.lat,
      lng: origin.lng,
      nextClassBuildingId: originBuildingId,
      nextClassStartAt: nowAt,
      nowAt,
    }).catch(() => null)
    originElevator = num(here?.elevatorMinutes) ?? 3
  }

  const result = {
    toNextTotal: num(toNext?.totalMinutes),
    nextElevator: num(toNext?.elevatorMinutes),
    originBuildingId,
    originElevator,
    buildingLegs: {},
  }
  if (!includeBuildings) return result

  await Promise.all(
    spotBuildingIds().map(async (bid) => {
      const p = buildingPoint(buildings, bid)
      if (!p) return
      const [inRoute, outRoute] = await Promise.all([
        cachedRoute({ ...base, ...originArgs, nextClassBuildingId: bid }).catch(() => null),
        cachedRoute({
          ...base,
          currentBuildingId: bid,
          nextClassFloor: floorFromRoom(nextClass.room),
          lat: p.lat,
          lng: p.lng,
          nextClassBuildingId: nextClass.buildingId,
        }).catch(() => null),
      ])
      result.buildingLegs[bid] = {
        travel: num(inRoute?.travelMinutes ?? inRoute?.walkingMinutes),
        elevator: num(inRoute?.elevatorMinutes),
        toNextTotal: num(outRoute?.totalMinutes),
      }
    }),
  )
  return result
}
