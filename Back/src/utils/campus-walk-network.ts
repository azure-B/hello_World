import network from '../data/campus-walk-network.json'
import { walkMinutesBetween } from '../data/campusBuildings'
import { haversineMeters } from './kakao-walking'
import { CAMPUS_HILL_M_PER_MIN } from './walk-speed'
import { personalizedMovement, type CampusPersonalization } from './campus-personalization'

/** draft 적용본: ways 전부(일반/계단/입구) 보행 그래프로 사용 */
export { network as walkNetwork }
export type Point = [number, number]
type Building = { id: string; name: string; x: number | string | null; y: number | string | null }
type Entrance = { building: string; buildingId?: string; pointIndex: number }
type ViaBuilding = { id: string; name: string }
type Edge = { meters: number; through?: ViaBuilding }
type RoutePoint = { point: Point; node?: number }

const points = network.points as Point[]
const entrances: Entrance[] = network.entrances ?? []
const distance = (a: Point, b: Point) => haversineMeters(...a, ...b)
const neighbors = points.map(() => new Map<number, Edge>())
const segments: [number, number][] = []

function link(a: number, b: number, through?: ViaBuilding) {
  if (a === b) return
  const meters = distance(points[a], points[b])
  const prev = neighbors[a].get(b)
  if (prev && prev.meters <= meters) return
  const edge = { meters, through }
  neighbors[a].set(b, edge)
  neighbors[b].set(a, edge)
}

// OSM + 그린 길(walk/stairs/entrance) 모두 동일 가중치로 그래프에 포함
for (const way of network.ways) {
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]
    const b = way[i]
    if (a === b) continue
    if (!neighbors[a].has(b)) segments.push([a, b])
    link(a, b)
  }
}

const mappedBuildings = new Map(network.buildings.map(({ id, name }) => [id, { id, name }]))
const mappedNames = new Map(network.buildings.flatMap(({ id, name, aliases }) =>
  [name, ...(aliases ?? [])].map((label) => [label, id] as const),
))
const byBuilding = new Map<string, Set<number>>()
for (const e of entrances) {
  if (!neighbors[e.pointIndex]?.size) continue
  const key = e.buildingId ?? mappedNames.get(e.building) ?? e.building
  const nodes = byBuilding.get(key) ?? new Set<number>()
  nodes.add(e.pointIndex)
  byBuilding.set(key, nodes)
}

// Two drawn doors at the same mapped building can be joined by an estimated indoor passage.
for (const [key, nodes] of byBuilding) {
  const building = mappedBuildings.get(key)
  if (building) {
    const doors = [...nodes]
    for (let i = 0; i < doors.length; i++) {
      for (const next of doors.slice(i + 1)) link(doors[i], next, building)
    }
  }
}

const MAX_CONNECTOR_METERS = 60
export const CAMPUS_SNAP_METERS = 180

type Snap = { a: number; b: number; point: Point; offset: number }
function snap(p: Point) {
  let best: Snap | null = null
  const scale = Math.cos((p[0] * Math.PI) / 180)
  for (const [a, b] of segments) {
    const start = points[a]
    const end = points[b]
    const x = (end[1] - start[1]) * scale
    const y = end[0] - start[0]
    const dot = (p[1] - start[1]) * scale * x + (p[0] - start[0]) * y
    const t = Math.min(1, Math.max(0, dot / (x * x + y * y || 1)))
    const point: Point = [start[0] + t * y, start[1] + t * (end[1] - start[1])]
    const offset = distance(p, point)
    if (offset <= MAX_CONNECTOR_METERS && (!best || offset < best.offset)) best = { a, b, point, offset }
  }
  return best
}

function attach(endpoint: RoutePoint): Snap | null {
  if (endpoint.node === undefined) return snap(endpoint.point)
  return { a: endpoint.node, b: endpoint.node, point: endpoint.point, offset: 0 }
}

function routeBetween(originPoint: RoutePoint, destPoint: RoutePoint) {
  const origin = attach(originPoint)
  const dest = attach(destPoint)
  if (!origin || !dest) return null
  const start = originPoint.point
  const end = destPoint.point
  const viaBuildings: ViaBuilding[] = []
  if (distance(start, end) < 0.01) return { meters: 0, street: [start], connectors: [] as Point[][], viaBuildings }
  let street: Point[]
  if (origin.a === dest.a && origin.b === dest.b) {
    street = [origin.point, dest.point]
  } else {
    const costs = points.map(() => Infinity)
    const previous = points.map(() => -1)
    const queue = new Set([origin.a, origin.b])
    for (const i of queue) costs[i] = distance(origin.point, points[i])
    let best = Infinity
    let finish = -1
    while (queue.size) {
      let node = -1
      for (const i of queue) if (node < 0 || costs[i] < costs[node]) node = i
      if (costs[node] >= best) break
      queue.delete(node)
      if (node === dest.a || node === dest.b) {
        const total = costs[node] + distance(points[node], dest.point)
        if (total < best) {
          best = total
          finish = node
        }
      }
      for (const [next, edge] of neighbors[node]) {
        const via = costs[node] + edge.meters
        if (via >= costs[next]) continue
        costs[next] = via
        previous[next] = node
        queue.add(next)
      }
    }
    if (finish < 0) return null
    const nodes = []
    for (let i = finish; i >= 0; i = previous[i]) nodes.push(i)
    nodes.reverse()
    for (let i = 1; i < nodes.length; i++) {
      const building = neighbors[nodes[i - 1]].get(nodes[i])?.through
      if (building && viaBuildings[viaBuildings.length - 1]?.id !== building.id) viaBuildings.push(building)
    }
    street = [origin.point, ...nodes.map((node) => points[node]), dest.point]
  }
  street = street.filter((point, i) => i === 0 || distance(street[i - 1], point) >= 0.01)
  const roadMeters = street.slice(1).reduce((sum, p, i) => sum + distance(street[i], p), 0)
  return {
    meters: origin.offset + roadMeters + dest.offset,
    street,
    connectors: [
      [start, origin.point],
      [dest.point, end],
    ],
    viaBuildings,
  }
}

export function outdoorPath(start: Point, end: Point) {
  const route = routeBetween({ point: start }, { point: end })
  return route && { ...route, meters: Math.round(route.meters) }
}

function buildingPoint(b?: Building): Point | null {
  if (b?.x == null || b.y == null || b.x === '' || b.y === '') return null
  const point: Point = [Number(b.x), Number(b.y)]
  return point.every(Number.isFinite) ? point : null
}

function buildingAccess(building?: Building): RoutePoint[] {
  if (!building) return []
  const doors = byBuilding.get(building.id) ?? byBuilding.get(mappedNames.get(building.name) ?? building.name)
  if (doors?.size) return [...doors].map((node) => ({ node, point: points[node] }))
  const center = buildingPoint(building)
  return center ? [{ point: center }] : []
}

function bestOutdoorPath(starts: RoutePoint[], ends: RoutePoint[]) {
  let best: ReturnType<typeof routeBetween> = null
  for (const s of starts) {
    for (const e of ends) {
      const path = routeBetween(s, e)
      if (!path) continue
      if (!best || path.meters < best.meters) best = path
    }
  }
  return best && { ...best, meters: Math.round(best.meters) }
}

function buildingReference(origin: Building, dest: Building): { minutes: number; source: 'survey' | 'guide' } | null {
  if (origin.id === 'bldg-hq' && dest.id === 'bldg-hall') {
    return { minutes: 6.5, source: 'survey' }
  } else if (origin.id !== dest.id) {
    const gymArt = [origin.id, dest.id].sort().join('/') === 'bldg-art/bldg-gym'
    const minutes = gymArt ? 3 : walkMinutesBetween(origin.name, dest.name)
    if (minutes != null) return { minutes, source: 'guide' }
  }
  return null
}

export function campusWalk(
  buildings: Building[], destId: string, gps?: Point, originId?: string,
  personalization: CampusPersonalization | null = null,
) {
  const dest = buildings.find((b) => b.id === destId)
  const known = originId ? buildings.find((b) => b.id === originId) : undefined
  const knownPoint = buildingPoint(known)
  const unavailable = {
    mode: 'unavailable' as const,
    originId: null,
    nearest: null,
    path: null,
    reference: null,
    minutes: null,
    personalized: false,
  }
  if (!dest) return unavailable
  const origin = known && (!gps || (knownPoint && distance(gps, knownPoint) < 0.5)) ? known : undefined
  const startCandidates = origin ? buildingAccess(origin) : gps ? [{ point: gps }] : []
  const endCandidates = buildingAccess(dest)
  if (!startCandidates.length || !endCandidates.length) return unavailable

  const direct = bestOutdoorPath(startCandidates, endCandidates)
  if (direct || !gps) {
    // 그린 보행망 경로가 있으면 그 거리로 분 계산 (설문/안내 reference는 참고만)
    const pathMinutes = direct ? direct.meters / CAMPUS_HILL_M_PER_MIN : null
    const reference = origin ? buildingReference(origin, dest) : null
    const learned = origin && direct ? personalizedMovement(personalization, origin.id, dest.id) : undefined
    return {
      mode: 'direct' as const,
      originId: origin?.id ?? null,
      nearest: null,
      path: direct,
      reference,
      minutes: learned ?? pathMinutes ?? reference?.minutes ?? null,
      personalized: learned != null,
    }
  }

  let nearest: Building | undefined
  let gap = Infinity
  for (const building of buildings) {
    const p = buildingPoint(building)
    if (!p) continue
    const meters = distance(gps, p)
    if (meters <= CAMPUS_SNAP_METERS && meters < gap) {
      nearest = building
      gap = meters
    }
  }
  if (!nearest || nearest.id === destId) return unavailable

  const path = bestOutdoorPath(buildingAccess(nearest), endCandidates)
  const reference = buildingReference(nearest, dest)
  const pathMinutes = path ? path.meters / CAMPUS_HILL_M_PER_MIN : null
  return {
    mode: 'building-fallback' as const,
    originId: nearest.id,
    nearest: { id: nearest.id, name: nearest.name, meters: Math.round(gap) },
    path,
    reference,
    minutes: pathMinutes ?? reference?.minutes ?? null,
    personalized: false,
  }
}
