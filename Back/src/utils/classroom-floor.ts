import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { personalizedMovement, type CampusPersonalization } from './campus-personalization'

// 72명 설문, 각 건물 1층 → 5층 이동시간 중앙값(분).
const survey: Record<string, { name: string; minutes: number }> = {
  'bldg-hq': { name: '본부동', minutes: 8 },
  'bldg-truth': { name: '진리관', minutes: 3 },
  'bldg-mogyang': { name: '목양관', minutes: 3 },
}

type CrowdModel = {
  thresholds: Record<string, number[][]>
  slot_minutes: number
  active_slots: [string, number, number, number, number, number, number][]
}
let weekly: CrowdModel | null | undefined

function outgoingLevel(building: string, time: Date) {
  if (weekly === undefined) {
    try {
      weekly = JSON.parse(readFileSync(resolve(__dirname, '../../../others/campus-movement-v1/model.json'), 'utf8'))
    } catch { weekly = null }
  }
  const kst = new Date(time.getTime() + 9 * 3600000)
  const day = kst.getUTCDay()
  const cuts = weekly?.thresholds[building]?.[1]
  if (!weekly || !cuts || day === 0 || day === 6) return null
  const minute = kst.getUTCHours() * 60 + kst.getUTCMinutes()
  const slot = minute - minute % weekly.slot_minutes
  const seats = weekly.active_slots.find(([name, d, m]) => name === building && d === day && m === slot)?.[4] ?? 0
  return seats <= cuts[0] ? 0 : seats <= cuts[1] ? 1 : 2
}

function floorLeg(id: string, from: number, to: number, at: Date, profile: CampusPersonalization | null) {
  const building = survey[id]
  // B1과 1층 사이에는 한 층만 있다.
  const index = (floor: number) => floor < 0 ? floor + 1 : floor
  const span = Math.abs(index(from) - index(to))
  const level = to < from ? outgoingLevel(building.name, at) : null
  const ratio = to < from ? [0.7, 0.8, 0.9][level ?? 1] : 1
  const learned = personalizedMovement(profile, id, id, from, to)
  const minutes = learned ?? Math.round(building.minutes * span / 4 * ratio * 100) / 100
  return { building: building.name, from, to, minutes, outgoingLevel: level, ratio, personalized: learned != null }
}

export function classroomTrip(dest: string, floor: number | null | undefined, origin: string | undefined,
  startFloor: number | undefined, start: Date, travelMinutes: number, profile: CampusPersonalization | null = null) {
  if (!Object.prototype.hasOwnProperty.call(survey, dest) || floor === undefined) return null
  const same = origin === dest
  const departure = !same && origin && Object.prototype.hasOwnProperty.call(survey, origin) && startFloor != null
    ? floorLeg(origin, startFloor, 1, start, profile) : null
  const entry = same && startFloor != null ? startFloor : 1
  const atBuilding = new Date(start.getTime() + ((departure?.minutes ?? 0) + travelMinutes) * 60000)
  const arrival = floor != null ? floorLeg(dest, entry, floor, atBuilding, profile) : null
  return { floor, departure, arrival, corridorMinutes: null }
}
