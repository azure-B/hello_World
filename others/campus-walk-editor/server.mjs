import { createServer } from 'node:http'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const port = Number(process.argv[2] ?? 4762)
const host = '127.0.0.1'
const origin = `http://${host}:${port}`
const draft = new URL('./campus-walk-draft.json', import.meta.url)
const reference = new URL('../../Back/src/data/campus-walk-network.json', import.meta.url)
const width = 1726
const height = 1388
const map = 'baekseok-campus-v1'
const assets = new Map([
  ['/', [new URL('./index.html', import.meta.url), 'text/html; charset=utf-8']],
  ['/map.png', [new URL('./map.png', import.meta.url), 'image/png']],
  ['/reference.json', [reference, 'application/json']],
])

const validPoint = (point) => Array.isArray(point) && point.length === 2 &&
  point.every(Number.isFinite) && point[0] >= 0 && point[0] <= width &&
  point[1] >= 0 && point[1] <= height
const validNodes = (nodes) => Array.isArray(nodes) && nodes.length === 2 && nodes[0] !== nodes[1] &&
  nodes.every((node) => Number.isSafeInteger(node) && node >= 0)

function normalizeDraft(input) {
  if (input?.map !== map || input.coordinateSpace !== 'image-pixels' ||
      input.width !== width || input.height !== height || !Array.isArray(input.paths)) return null
  const paths = []
  for (const path of input.paths) {
    if (!['walk', 'stairs', 'entrance'].includes(path?.type) ||
        !Array.isArray(path.points) || path.points.length < 2 || !path.points.every(validPoint) ||
        path.points.some(([x, y], i) => i > 0 && x === path.points[i - 1][0] && y === path.points[i - 1][1])) return null
    const { type, points, anchors = [] } = path
    const item = { type, points }
    if (type === 'entrance') {
      if (typeof path.building !== 'string' || !path.building.trim() || path.building.length > 80) return null
      item.building = path.building.trim()
    }
    if (!Array.isArray(anchors)) return null
    const anchorIndices = new Set()
    const normalizedAnchors = []
    for (const anchor of anchors) {
      const { pointIndex, nodes, fraction } = anchor ?? {}
      if (!Number.isSafeInteger(pointIndex) || pointIndex < 0 || pointIndex >= points.length ||
          anchorIndices.has(pointIndex) || (type === 'entrance' && pointIndex === 0) ||
          !validNodes(nodes) ||
          !Number.isFinite(fraction) || fraction < 0 || fraction > 1) return null
      anchorIndices.add(pointIndex)
      normalizedAnchors.push({ pointIndex, nodes, fraction })
    }
    if (normalizedAnchors.length) item.anchors = normalizedAnchors
    paths.push(item)
  }
  const { removedSegments = [] } = input
  if (!Array.isArray(removedSegments) || !removedSegments.every(validNodes)) return null
  const unique = new Map()
  for (const nodes of removedSegments) {
    const pair = [...nodes].sort((a, b) => a - b)
    unique.set(pair.join(':'), pair)
  }
  return {
    map, coordinateSpace: 'image-pixels', width, height, paths,
    ...(unique.size ? { removedSegments: [...unique.values()] } : {}),
  }
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.headers.host !== `${host}:${port}`) return res.writeHead(403).end()
  try {
    if (req.method === 'GET' && assets.has(req.url)) {
      const [file, contentType] = assets.get(req.url)
      const data = await readFile(file)
      return res.writeHead(200, { 'Content-Type': contentType }).end(data)
    }
    if (req.method === 'GET' && req.url === '/draft') {
      const data = await readFile(draft).catch((error) => {
        if (error.code === 'ENOENT') return JSON.stringify({ map, coordinateSpace: 'image-pixels', width, height, paths: [] })
        throw error
      })
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(data)
    }
    if (req.method === 'POST' && req.url === '/draft') {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
        return res.writeHead(403).end()
      }
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 2_000_000) return res.writeHead(413).end()
        chunks.push(chunk)
      }
      let data
      try {
        data = normalizeDraft(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        return res.writeHead(400).end()
      }
      if (!data) return res.writeHead(400).end()
      const temporary = new URL(`./.draft-${randomUUID()}.tmp`, import.meta.url)
      try {
        await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
        await rename(temporary, draft)
      } finally {
        await rm(temporary, { force: true })
      }
      return res.writeHead(204).end()
    }
    return res.writeHead(404).end()
  } catch (error) {
    console.error(error.message)
    return res.writeHead(500).end()
  }
})

server.listen(port, host, () => console.log(`Local: ${origin}/`))
