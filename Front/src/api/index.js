import axios from 'axios'
import { createCourseCatalogCache } from './courseCatalogCache'

/**
 * Axios 인스턴스
 * baseURL은 .env의 VITE_API_URL을 사용
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 25000,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.message || error.message || '네트워크 오류가 발생했습니다.'
    return Promise.reject(new Error(message))
  },
)

export default api

async function fetchCourseCatalog() {
  const courses = []
  const limit = 300
  let total = Infinity
  while (courses.length < total) {
    const result = await api.get('/courses', { params: { limit, offset: courses.length } })
    if (!result.success || !Array.isArray(result.courses)) throw new Error('개설 강의 응답을 확인할 수 없습니다.')
    courses.push(...result.courses)
    total = Number(result.total)
    if (!Number.isFinite(total) || result.courses.length < limit) break
  }
  return courses
}

const courseCatalogCache = createCourseCatalogCache(fetchCourseCatalog)

export function getCachedCourseCatalog() {
  return courseCatalogCache.read()
}

export function getCourseCatalog() {
  return courseCatalogCache.load()
}
