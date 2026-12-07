import api from './index'

function storeSession(data) {
  if (data?.token) {
    localStorage.setItem('token', data.token)
    if (data.user) {
      localStorage.setItem('user', JSON.stringify(data.user))
    }
  }
  return data
}

export const login = async (studentId, password) => {
  const res = await api.post('/auth/login', { studentId, password })
  return storeSession(res.data)
}

export const getLocalDemoAccount = async () => {
  const res = await api.get('/auth/local-demo-account', { timeout: 5000 })
  return res.data
}

export const loginLocalDemoAccount = async () => {
  const res = await api.post('/auth/local-demo-account')
  return storeSession(res.data)
}

export const getMyProfile = async () => {
  const res = await api.get('/auth/me')
  return res.data
}

/**
 * 회원가입 API
 */
export const register = async (userData) => {
  const res = await api.post('/auth/register', userData)
  return res.data
}

/**
 * 로그아웃
 */
export const logout = () => {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
}

/**
 * 현재 로그인 유저 정보 조회
 */
export const getCurrentUser = () => {
  try {
    const raw = localStorage.getItem('user')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
