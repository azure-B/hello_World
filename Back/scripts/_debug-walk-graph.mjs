import network from '../src/data/campus-walk-network.json'
import { outdoorPath } from '../src/utils/campus-walk-network.ts'

const points = network.points
const n = points.length
const adj = Array.from({ length: n }, () => [])
for (const way of network.ways) {
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], b = way[i]
    if (a === b) continue
    adj[a].push(b)
    adj[b].push(a)
  }
}
const seen = new Uint8Array(n)
let comps = 0
let largest = 0
for (let i = 0; i < n; i++) {
  if (seen[i] || !adj[i].length) continue
  comps++
  let size = 0
  const q = [i]
  seen[i] = 1
  while (q.length) {
    const u = q.pop()
    size++
    for (const v of adj[u]) if (!seen[v]) { seen[v] = 1; q.push(v) }
  }
  largest = Math.max(largest, size)
}
const isolated = adj.filter((a) => a.length === 0).length
console.log({ nodes: n, ways: network.ways.length, comps, largest, isolated })

const hq = network.entrances.filter((e) => e.building === '본부동')
const hall = network.entrances.filter((e) => e.building === '백석홀')
console.log('hq entrances', hq.length, 'hall', hall.length)
for (const a of hq.slice(0, 2)) {
  for (const b of hall.slice(0, 2)) {
    const p = outdoorPath([a.lat, a.lng], [b.lat, b.lng])
    console.log(`hq#${a.pointIndex} -> hall#${b.pointIndex}`, p ? `${p.meters}m` : null)
  }
}
const p2 = outdoorPath([36.8395, 127.1859], [36.8402, 127.1835])
console.log('centers', p2 ? `${p2.meters}m` : null)
