import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  personalizedFloorMinutes,
  type CampusPersonalization,
} from './campus-personalization'
import crowdModelJson from '../data/campus-crowd-model.json'

const survey: Record<string, { name: string; minutes: number }> = {
  'bldg-hq': { name: '본부동', minutes: 8 },
  'bldg-truth': { name: '진리관', minutes: 3 },
  'bldg-mogyang': { name: '목양관', minutes: 3 },
}

/**
 * 혼잡 0·1·2 → 1층→5층 기본분 (시드: 한산 3–5 / 보통 5–8 / 혼잡 7–12 중앙).
 * 개인화는 같은 단계 실측이 있을 때만 이 값을 대체한다.
 */
const LEVEL_FULL_1_TO_5: Record<string, [number, number, number]> = {
  'bldg-hq': [3.5, 6.5, 9.5],
  'bldg-truth': [2.5, 3.0, 3.5],
  'bldg-mogyang': [2.5, 3.0, 3.5],
}

type CrowdModel = {
  thresholds: Record<string, number[][]>
  slot_minutes: number
  active_slots: [string, number, number, number, number, number, number][]
}
let weekly: CrowdModel | null | undefined

function loadCrowdModel(): CrowdModel | null {
  if (crowdModelJson?.thresholds && crowdModelJson?.active_slots) {
    return crowdModelJson as unknown as CrowdModel
  }
  try {
    return JSON.parse(
      readFileSync(resolve(__dirname, '../../../others/campus-movement-v1/model.json'), 'utf8'),
    ) as CrowdModel
  } catch {
    return null
  }
}

function kstWall(time: Date) {
  const kst = new Date(time.getTime() + 9 * 60 * 60 * 1000)
  return {
    day: kst.getUTCDay(),
    minuteOfDay: kst.getUTCHours() * 60 + kst.getUTCMinutes(),
  }
}

export function crowdLevel(building: string, time: Date, direction: 'in' | 'out'): 0 | 1 | 2 | null {
  if (weekly === undefined) weekly = loadCrowdModel()
  const { day, minuteOfDay } = kstWall(time)
  const cuts = weekly?.thresholds[building]?.[direction === 'in' ? 0 : 1]
  if (!weekly || !cuts || day === 0 || day === 6) return null
  const slot = minuteOfDay - (minuteOfDay % weekly.slot_minutes)
  const seats =
    weekly.active_slots.find(([name, d, m]) => name === building && d === day && m === slot)?.[
      direction === 'in' ? 3 : 4
    ] ?? 0
  return seats <= cuts[0] ? 0 : seats <= cuts[1] ? 1 : 2
}

function floorLeg(
  id: string,
  from: number,
  to: number,
  at: Date,
  profile: CampusPersonalization | null,
) {
  const building = survey[id]
  const index = (floor: number) => (floor < 0 ? floor + 1 : floor)
  const span = Math.abs(index(from) - index(to))
  const down = to < from
  const level = crowdLevel(building.name, at, down ? 'out' : 'in')
  const resolved = (level ?? 1) as 0 | 1 | 2
  const baselineFull = LEVEL_FULL_1_TO_5[id][resolved]

  // 같은 혼잡 단계 실측만 개인화. 수요일 혼잡 103분 ≠ 금요일 한산 예측.
  const learnedFull = personalizedFloorMinutes(profile, id, id, from, to, resolved)
  const full = learnedFull != null ? learnedFull : baselineFull
  const minutes = Math.round(full * (span / 4) * 100) / 100
  const ratio = full / LEVEL_FULL_1_TO_5[id][1]

  return {
    building: building.name,
    from,
    to,
    minutes,
    outgoingLevel: down ? level : null,
    incomingLevel: down ? null : level,
    ratio,
    personalized: learnedFull != null,
  }
}

export function classroomTrip(
  dest: string,
  floor: number | null | undefined,
  origin: string | undefined,
  startFloor: number | undefined,
  start: Date,
  travelMinutes: number,
  profile: CampusPersonalization | null = null,
) {
  if (!Object.prototype.hasOwnProperty.call(survey, dest) || floor === undefined) return null
  const same = origin === dest
  const departure =
    !same && origin && Object.prototype.hasOwnProperty.call(survey, origin) && startFloor != null
      ? floorLeg(origin, startFloor, 1, start, profile)
      : null
  const entry = same && startFloor != null ? startFloor : 1
  const atBuilding = new Date(start.getTime() + ((departure?.minutes ?? 0) + travelMinutes) * 60000)
  const arrival = floor != null ? floorLeg(dest, entry, floor, atBuilding, profile) : null
  return { floor, departure, arrival, corridorMinutes: null }
}
