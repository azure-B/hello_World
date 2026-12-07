import api from './index'
import {
  cachedBuildings,
  cachedFacilities,
  cachedPrioritizedTasks,
  cachedSchedules,
  cachedTasks,
  invalidateDashboardCache,
} from './dashboardCache'

export { invalidateDashboardCache }

/**
 * 대시보드 통합 데이터 조회
 */
export const getTodayDashboard = async () => {
  const res = await api.get('/dashboard/today')
  return res.data
}

export const getCampusPersonalization = async () => {
  const res = await api.get('/ml/personalization')
  return res.data
}

/**
 * 조장님 계산 모듈 기반 '오늘의 할 일 Top 3' 조회
 */
export const getPrioritizedTasks = async ({ force = false } = {}) => {
  return cachedPrioritizedTasks(async () => {
    const res = await api.get('/tasks/today/recommendations')
    return res.data
  }, { force })
}

/**
 * 전체 과제 목록 조회
 */
export const getTasks = async ({ force = false } = {}) => {
  return cachedTasks(async () => {
    const res = await api.get('/tasks')
    return res.data
  }, { force })
}

/**
 * 과제 생성
 */
export const createTask = async (taskData) => {
  const res = await api.post('/tasks', taskData)
  return res.data
}

/** 공지 목록 — 공지 API 미포함 (빈 목록) */
export const getNotices = async () => {
  return { success: true, total: 0, notices: [] }
}

/**
 * 날짜 범위별 일정(시간표) 목록 조회
 * from/to 없으면 대시보드용 짧은 캐시·동시요청 합치기
 */
export const getSchedules = async (from, to, { force = false } = {}) => {
  const params = {}
  if (from) params.from = from
  if (to) params.to = to
  const load = async () => {
    const res = await api.get('/schedules', { params })
    return res.data
  }
  if (from || to) return load()
  return cachedSchedules(load, { force })
}

/**
 * 일정 추가 (서버 DB 등록)
 */
export const createSchedule = async (scheduleData) => {
  invalidateDashboardCache(['schedules'])
  const res = await api.post('/schedules', scheduleData)
  return res.data
}

/**
 * 일정 수정
 */
export const updateSchedule = async (id, scheduleData) => {
  invalidateDashboardCache(['schedules'])
  const res = await api.patch(`/schedules/${id}`, scheduleData)
  return res.data
}

/**
 * 일정 삭제
 */
export const deleteSchedule = async (id) => {
  invalidateDashboardCache(['schedules'])
  const res = await api.delete(`/schedules/${id}`)
  return res.data
}

/**
 * 특정 일정(수업)에 연계된 과제 목록 조회 (일정 ↔ 과제 연계 기능)
 */
export const getScheduleTasks = async (scheduleId) => {
  const res = await api.get(`/schedules/${scheduleId}/tasks`)
  return res.data
}

/**
 * 캠퍼스 동선 및 지각 위험도 계산
 * GPS(lat/lng) 우선 — 카카오 도보(서버) + CampusEdge + 엘리베이터 반영
 */
export const getRouteAndLateness = async ({
  currentBuildingId,
  currentFloor,
  nextClassFloor,
  lat,
  lng,
  nextClassBuildingId,
  nextClassStartAt,
  nowAt,
} = {}) => {
  const body = { nextClassBuildingId, nextClassStartAt }
  if (Number.isInteger(currentFloor)) body.currentFloor = currentFloor
  if (nextClassFloor !== undefined) body.nextClassFloor = nextClassFloor
  if (currentBuildingId) body.currentBuildingId = currentBuildingId
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    body.lat = lat
    body.lng = lng
  }
  if (nowAt) body.nowAt = nowAt
  const res = await api.post('/campus/route/lateness', body)
  return res.data
}

/** 건물 목록 */
export const getBuildings = async ({ force = false } = {}) => {
  return cachedBuildings(async () => {
    const res = await api.get('/campus/buildings')
    return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  }, { force })
}

/** 캠퍼스 시설 (학식·카페 등) */
export const getFacilities = async (type, { force = false } = {}) => {
  if (type) {
    const res = await api.get('/campus/facilities', { params: { type } })
    return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  }
  return cachedFacilities(async () => {
    const res = await api.get('/campus/facilities')
    return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : []
  }, { force })
}
