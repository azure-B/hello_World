/**
 * others/campus-walk-editor/campus-walk-draft.json
 * → Back/src/data/campus-walk-network.json
 *
 * 에디터 좌표: image-pixels
 *   x = 402 + (lng - 127.1825) * 170400
 *   y = 839 - (lat - 36.83886) * 208500
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const draftPath = resolve(root, 'others/campus-walk-editor/campus-walk-draft.json')
const osmPath = resolve(root, 'Back/src/data/campus-walk-network.json')
const layoutPath = resolve(root, 'Back/src/data/campus-map-layout.json')

const ORIGIN_LNG = 127.1825
const ORIGIN_LAT = 36.83886
const SX = 170400
const SY = 208500
const OX = 402
const OY = 839

function pixelToLatLng([x, y]) {
  const lng = ORIGIN_LNG + (x - OX) / SX
  const lat = ORIGIN_LAT - (y - OY) / SY
  return [round7(lat), round7(lng)]
}

function round7(n) {
  return Math.round(n * 1e7) / 1e7
}

function withMapLayout(network) {
  const layout = JSON.parse(readFileSync(layoutPath, 'utf8'))
  const project = ({ center, outline, labelAt, ...feature }) => ({
    ...feature,
    ...(center ? { center: pixelToLatLng(center) } : {}),
    ...(outline ? { outline: outline.map(pixelToLatLng) } : {}),
    ...(labelAt ? { labelAt: pixelToLatLng(labelAt) } : {}),
  })
  const buildings = layout.buildings.map(project)
  const buildingsByName = new Map(buildings.flatMap((building) =>
    [building.name, ...(building.aliases ?? [])].map((name) => [name, building.id]),
  ))
  const entrances = (network.entrances ?? []).map((entrance) => {
    const buildingId = buildingsByName.get(entrance.building)
    return buildingId ? { ...entrance, buildingId } : entrance
  })
  return {
    ...network,
    ...(network.entrances ? { entrances } : {}),
    buildings,
    mapLayout: {
      source: layout.source,
      bounds: layout.bounds.map(pixelToLatLng),
      areas: layout.areas.map(project),
      waterways: layout.waterways.map((waterway) => waterway.map(pixelToLatLng)),
      facilities: layout.facilities
        .filter(({ kind, buildingId }) => kind !== 'restaurant' || buildingId)
        .map(project),
    },
  }
}

if (process.argv.includes('--layout-only')) {
  const currentNetwork = JSON.parse(readFileSync(osmPath, 'utf8'))
  const updated = withMapLayout(currentNetwork)
  writeFileSync(osmPath, `${JSON.stringify(updated)}\n`, 'utf8')
  console.log(`Updated ${updated.buildings.length} building footprints in ${osmPath}`)
  process.exit(0)
}

function edgeKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

function removeEdges(ways, removed) {
  const banned = new Set(removed.map(([a, b]) => edgeKey(a, b)))
  const out = []
  for (const way of ways) {
    if (!way?.length) continue
    let cur = [way[0]]
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1]
      const b = way[i]
      if (banned.has(edgeKey(a, b))) {
        if (cur.length >= 2) out.push(cur)
        cur = [b]
      } else {
        cur.push(b)
      }
    }
    if (cur.length >= 2) out.push(cur)
  }
  return out
}

const draft = JSON.parse(readFileSync(draftPath, 'utf8'))
function originalNetwork() {
  const current = JSON.parse(readFileSync(osmPath, 'utf8'))
  if (current.referenceWays && current.referencePointCount) {
    return {
      ...current,
      points: current.points.slice(0, current.referencePointCount),
      ways: current.referenceWays,
      source: current.source.osm,
    }
  }
  if (!current.wayKinds) return current
  const raw = execFileSync('git', ['show', 'HEAD:Back/src/data/campus-walk-network.json'], {
    cwd: root,
    encoding: 'utf8',
  })
  const original = JSON.parse(raw.replace(/^\uFEFF/, ''))
  if (original.wayKinds) throw new Error('기존 보행망의 원본 노드와 구간을 찾을 수 없습니다.')
  return original
}
const osm = originalNetwork()

if (draft.coordinateSpace !== 'image-pixels') {
  throw new Error('draft coordinateSpace must be image-pixels')
}

const points = osm.points.map(([lat, lng]) => [round7(lat), round7(lng)])
const retained = removeEdges(osm.ways, draft.removedSegments ?? [])
const retainedEdges = new Set(retained.flatMap((way) => way.slice(1).map((b, i) => edgeKey(way[i], b))))
const positions = new Map(points.map((point, i) => [point.join(','), i]))

function addPoint(point) {
  const key = point.join(',')
  if (positions.has(key)) return positions.get(key)
  const index = points.length
  positions.set(key, index)
  points.push(point)
  return index
}

const pixelNodes = new Map()
const edgeSplits = new Map()
for (const path of draft.paths) {
  for (const { pointIndex, nodes: [a, b], fraction } of path.anchors ?? []) {
    if (!osm.points[a] || !osm.points[b]) throw new Error(`원본 보행망에서 연결점 ${a}–${b}를 찾을 수 없습니다.`)
    const key = edgeKey(a, b)
    const pixel = path.points[pointIndex].join(',')
    if (fraction === 0 || fraction === 1) {
      pixelNodes.set(pixel, fraction === 0 ? a : b)
      continue
    }
    if (!retainedEdges.has(key)) continue
    const index = addPoint(lerp(points[a], points[b], fraction).map(round7))
    pixelNodes.set(pixel, index)
    const splits = edgeSplits.get(key) ?? new Map()
    splits.set(index, a < b ? fraction : 1 - fraction)
    edgeSplits.set(key, splits)
  }
}

// The editor anchors to positions on an edge, so both incident ways must share the split node.
const ways = retained.map((way) => [way[0], ...way.slice(1).flatMap((b, i) => {
  const a = way[i]
  const nodes = [...(edgeSplits.get(edgeKey(a, b)) ?? [])]
    .sort((p, q) => (a < b ? p[1] - q[1] : q[1] - p[1]))
    .map(([node]) => node)
    .filter((node) => node !== a && node !== b)
  return [...nodes, b]
})])
const wayKinds = ways.map(() => 'osm')

const entrances = []
for (const path of draft.paths || []) {
  if (!path.points || path.points.length < 2) continue
  const idxs = path.points.map((point) => pixelNodes.get(point.join(',')) ?? addPoint(pixelToLatLng(point)))
  const compact = []
  for (const i of idxs) {
    if (!compact.length || compact.at(-1) !== i) compact.push(i)
  }
  if (compact.length < 2) continue
  ways.push(compact)
  const kind = path.type === 'stairs' ? 'stairs' : path.type === 'entrance' ? 'entrance' : 'walk'
  wayKinds.push(kind)
  if (path.type === 'entrance' && path.building) {
    entrances.push({
      building: path.building,
      pointIndex: compact[0],
      lat: points[compact[0]][0],
      lng: points[compact[0]][1],
    })
  }
}

const out = withMapLayout({
  attribution: '© OpenStreetMap contributors; campus-walk-editor draft apply',
  license: osm.license,
  source: {
    osm: osm.source,
    draft: 'others/campus-walk-editor/campus-walk-draft.json',
    appliedAt: new Date().toISOString(),
  },
  points,
  ways,
  wayKinds,
  entrances,
  referencePointCount: osm.points.length,
  referenceWays: osm.ways,
})

writeFileSync(osmPath, `${JSON.stringify(out)}\n`, 'utf8')
const counts = Object.create(null)
for (const k of wayKinds) counts[k] = (counts[k] || 0) + 1
console.log({
  points: points.length,
  ways: ways.length,
  kinds: counts,
  entrances: out.entrances.length,
  removed: draft.removedSegments?.length ?? 0,
  splitEdges: edgeSplits.size,
  wrote: osmPath,
})
