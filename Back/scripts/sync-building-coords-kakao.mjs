/**
 * 카카오 로컬 키워드 검색 + draft 입구 중심점 → Building.x/y(lat/lng) upsert
 * 사용: node scripts/sync-building-coords-kakao.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const env = Object.fromEntries(
  readFileSync(resolve(root, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.trimStart().startsWith('#') && line.includes('='))
    .map((line) => {
      const i = line.indexOf('=')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
)

const URL = env.SUPABASE_URL
const KEY = env.SUPABASE_SERVICE_ROLE_KEY
const KAKAO = env.KAKAO_REST_API_KEY
if (!URL || !KEY) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 필요')
if (!KAKAO) throw new Error('KAKAO_REST_API_KEY 필요')

const network = JSON.parse(readFileSync(resolve(root, 'Back/src/data/campus-walk-network.json'), 'utf8'))

/** Draft/에디터 이름 → Building 레코드 */
const BUILDINGS = [
  { id: 'bldg-hq', name: '본부동', code: 'HQ', kakao: '백석대학교 본부동', aliases: ['본부동'] },
  { id: 'bldg-truth', name: '진리관', code: 'TRUTH', kakao: '백석대학교 진리관', aliases: ['진리관'] },
  { id: 'bldg-wisdom', name: '지혜관', code: 'WISDOM', kakao: '백석대학교 지혜관', aliases: ['지혜관'] },
  { id: 'bldg-mogyang', name: '목양관', code: 'MOG', kakao: '백석대학교 목양관', aliases: ['목양관'] },
  { id: 'bldg-hall', name: '백석홀', code: 'HALL', kakao: '백석대학교 백석홀', aliases: ['백석홀'] },
  { id: 'bldg-lib', name: '도서관', code: 'LIB', kakao: '백석대학교 학술정보관', aliases: ['백석학술정보관', '도서관'] },
  { id: 'bldg-stu', name: '학생회관', code: 'STU', kakao: '백석대학교 학생복지관', aliases: ['학생복지관', '학생회관'] },
  { id: 'bldg-gym', name: '체육관', code: 'GYM', kakao: '백석대학교 체육관', aliases: ['체육관'] },
  { id: 'bldg-art', name: '조형관', code: 'ART', kakao: '백석대학교 조형관', aliases: ['조형관'] },
  { id: 'bldg-arts', name: '예술대학동', code: 'ARTS', kakao: '백석대학교 예술대학', aliases: ['예술대학동'] },
  { id: 'bldg-inseong', name: '인성관', code: 'INSEONG', kakao: '백석대학교 인성관', aliases: ['인성관'] },
  { id: 'bldg-dorm', name: '기숙사', code: 'DORM', kakao: '백석대학교 생활관', aliases: ['기숙사', '생활관', '백석생활관'] },
  { id: 'bldg-food', name: '글로벌외식산업관', code: 'FOOD', kakao: '백석대학교 글로벌외식산업관', aliases: ['글로벌외식산업관', '외식산업관', '외식글로벌학습관'] },
  { id: 'bldg-field', name: '운동장', code: 'FIELD', kakao: '백석대학교 운동장', aliases: ['운동장'] },
  { id: 'bldg-faculty', name: '교수회관', code: 'FAC', kakao: '백석대학교 교수회관', aliases: ['교수회관'] },
  { id: 'bldg-changjo', name: '창조관', code: 'CHANGJO', kakao: '백석대학교 창조관', aliases: ['창조관'] },
  { id: 'bldg-jayu', name: '자유관', code: 'JAYU', kakao: '백석대학교 자유관', aliases: ['자유관'] },
  { id: 'bldg-seungni', name: '승리관', code: 'SEUNGNI', kakao: '백석대학교 승리관', aliases: ['승리관'] },
  { id: 'bldg-music', name: '음악관', code: 'MUSIC', kakao: '백석대학교 음악관', aliases: ['음악관'] },
]

const CAMPUS = { lat: 36.8395, lng: 127.1845, radiusM: 900 }

function haversine(aLat, aLng, bLat, bLng) {
  const R = 6371000
  const toR = Math.PI / 180
  const dLat = (bLat - aLat) * toR
  const dLng = (bLng - aLng) * toR
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * toR) * Math.cos(bLat * toR) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

function entranceCentroid(aliases) {
  const pts = (network.entrances || []).filter((e) => aliases.includes(e.building))
  if (!pts.length) return null
  const lat = pts.reduce((s, p) => s + p.lat, 0) / pts.length
  const lng = pts.reduce((s, p) => s + p.lng, 0) / pts.length
  return { lat: round7(lat), lng: round7(lng), source: 'entrance-centroid', n: pts.length }
}

function round7(n) {
  return Math.round(n * 1e7) / 1e7
}

async function kakaoSearch(query) {
  const qs =
    `query=${encodeURIComponent(query)}` +
    `&x=${encodeURIComponent(String(CAMPUS.lng))}` +
    `&y=${encodeURIComponent(String(CAMPUS.lat))}` +
    `&radius=2000&size=15`
  const res = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${qs}`, {
    headers: { Authorization: `KakaoAK ${KAKAO}` },
  })
  if (!res.ok) throw new Error(`kakao ${res.status} ${await res.text()}`)
  const data = await res.json()
  const docs = data.documents || []
  let best = null
  for (const d of docs) {
    const lat = Number(d.y)
    const lng = Number(d.x)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const dist = haversine(CAMPUS.lat, CAMPUS.lng, lat, lng)
    if (dist > CAMPUS.radiusM) continue
    if (!best || dist < best.dist) best = { lat: round7(lat), lng: round7(lng), dist, place: d.place_name, source: 'kakao' }
  }
  return best
}

/** 입구 없는 POI 폴백 (카카오·버스정류장 공개좌표 기준) */
const MANUAL_FALLBACK = {
  운동장: { lat: 36.84071, lng: 127.18537, source: 'manual-field' },
}

const rows = []
for (const b of BUILDINGS) {
  const fromEntrance = entranceCentroid(b.aliases)
  let fromKakao = null
  try {
    fromKakao = await kakaoSearch(b.kakao)
  } catch (err) {
    console.warn('kakao fail', b.name, err.message)
  }
  // 입구가 있으면 맵 투영에 맞춘 입구 중심을 우선 (카카오는 검증·폴백)
  const pick = fromEntrance || fromKakao || MANUAL_FALLBACK[b.name] || null
  if (!pick) {
    console.warn('NO COORDS', b.name)
    continue
  }
  const row = {
    id: b.id,
    name: b.name,
    code: b.code,
    x: pick.lat,
    y: pick.lng,
  }
  rows.push(row)
  console.log(
    `${b.name.padEnd(12)} ${row.x}, ${row.y}  [${fromEntrance ? 'entrance' : 'kakao'}${fromKakao && fromEntrance ? ` · kakao ${fromKakao.lat},${fromKakao.lng}` : ''}]`,
  )
}

const outPath = resolve(root, 'Back/src/data/campus-building-coords.json')
writeFileSync(
  outPath,
  `${JSON.stringify({ updatedAt: new Date().toISOString(), source: 'kakao+entrance', buildings: rows }, null, 2)}\n`,
  'utf8',
)
console.log('wrote', outPath, rows.length)

const res = await fetch(`${URL}/rest/v1/Building?on_conflict=id`, {
  method: 'POST',
  headers: {
    apikey: KEY,
    Authorization: `Bearer ${KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=representation',
  },
  body: JSON.stringify(rows),
})
const text = await res.text()
if (!res.ok) throw new Error(`Building upsert ${res.status} ${text}`)
const saved = text ? JSON.parse(text) : []
console.log(`Building upsert OK (${Array.isArray(saved) ? saved.length : rows.length})`)
