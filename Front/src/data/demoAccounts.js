/**
 * 데모 단일 계정 (화 12:30 · Course 실제 과목 기준)
 * 비밀번호: password123
 *
 * URL `?time=1230` 등으로 시각만 전환. 계정 전환은 없음.
 */
export const DEMO_PASSWORD = 'password123'

/** @deprecated 호환용 별칭 — 단일 계정만 유지 */
export const DEMO_ACCOUNTS = [
  {
    studentId: '20221001',
    name: '이승빈',
    slug: 'lee',
    caseLabel: '단일 데모 계정',
    userId: 'mocked_user_id',
  },
]

export const DEMO_ACCOUNT = DEMO_ACCOUNTS[0]

export function addLocalDemoAccount(account) {
  if (!account?.studentId || !account.name) return
  // 단일 계정 체제: 로컬 추가 계정은 무시
}

export function isLocalDemoAccount() {
  return false
}

export function findDemoAccount(raw) {
  if (!raw) return DEMO_ACCOUNT
  const q = String(raw).trim().toLowerCase()
  if (
    DEMO_ACCOUNT.studentId === q
    || DEMO_ACCOUNT.slug === q
    || DEMO_ACCOUNT.name === raw.trim()
    || DEMO_ACCOUNT.name.toLowerCase() === q
    || q === '0'
    || q === 'mocked_user_id'
  ) {
    return DEMO_ACCOUNT
  }
  return DEMO_ACCOUNT
}

export function pickRandomDemoAccount() {
  return DEMO_ACCOUNT
}
