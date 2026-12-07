import { login, getCurrentUser, getMyProfile } from '../api/authApi'
import { DEMO_ACCOUNT, DEMO_PASSWORD } from '../data/demoAccounts'

const ASSIGNED_KEY = 'bu-demo-account-assigned'

/**
 * 단일 데모 계정(이승빈) 세션 보장.
 */
export async function ensureDemoSession() {
  if (typeof window === 'undefined') return getCurrentUser()

  const pick = DEMO_ACCOUNT
  const current = getCurrentUser()
  if (current?.studentId === pick.studentId && localStorage.getItem('token')) {
    const profile = await getMyProfile().catch(() => null)
    if (profile?.studentId === pick.studentId) {
      sessionStorage.setItem(ASSIGNED_KEY, pick.studentId)
      return current
    }
  }

  await login(pick.studentId, DEMO_PASSWORD)
  sessionStorage.setItem(ASSIGNED_KEY, pick.studentId)
  return getCurrentUser()
}
