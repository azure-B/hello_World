/**
 * 발표용 URL 파라미터
 *
 * 예)
 *   /?time=0700
 *   /?time=12:30&date=2026-10-28
 *   /?demoTime=live
 *
 * time / demoTime
 *   - 0700, 7:00, 12:30 → 데모 일자 해당 시각
 *   - live → 실제 시·분을 데모 일자에 얹음
 *
 * date
 *   - 2026-10-27 / 20261027 → 데모 기준 일자
 *
 * account / demoUser — 단일 계정 체제에서는 무시하고 이승빈으로 고정
 */

import { DEMO_ACCOUNTS } from '../data/demoAccounts'

export const DEMO_DEFAULT_DATE = { year: 2026, monthIndex: 9, day: 27 }

export function getDemoSearchParams(search = typeof window !== 'undefined' ? window.location.search : '') {
  return new URLSearchParams(typeof search === 'string' ? search : '')
}

/** @returns {{ live: true } | { hours: number, minutes: number } | null } */
export function parseDemoTimeParam(search) {
  const params = getDemoSearchParams(search)
  const raw = params.get('time') ?? params.get('demoTime')
  if (raw == null || raw === '') return null
  const v = String(raw).trim()
  if (v.toLowerCase() === 'live') return { live: true }

  // 0700 / 1230 / 700
  if (/^\d{3,4}$/.test(v)) {
    const padded = v.padStart(4, '0')
    const hours = Number(padded.slice(0, 2))
    const minutes = Number(padded.slice(2))
    if (hours <= 23 && minutes <= 59) return { hours, minutes }
    return null
  }

  // 7:00 / 12:30
  const m = v.match(/^(\d{1,2}):(\d{2})$/)
  if (m) {
    const hours = Number(m[1])
    const minutes = Number(m[2])
    if (hours <= 23 && minutes <= 59) return { hours, minutes }
  }
  return null
}

/**
 * @returns {{ year: number, monthIndex: number, day: number } | null}
 */
export function parseDemoDateParam(search) {
  const params = getDemoSearchParams(search)
  const raw = params.get('date') ?? params.get('demoDate')
  if (raw == null || raw === '') return null
  const v = String(raw).trim()

  // YYYY-MM-DD
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) {
    const year = Number(m[1])
    const monthIndex = Number(m[2]) - 1
    const day = Number(m[3])
    const probe = new Date(year, monthIndex, day)
    if (
      probe.getFullYear() === year &&
      probe.getMonth() === monthIndex &&
      probe.getDate() === day
    ) {
      return { year, monthIndex, day }
    }
    return null
  }

  // YYYYMMDD
  if (/^\d{8}$/.test(v)) {
    const year = Number(v.slice(0, 4))
    const monthIndex = Number(v.slice(4, 6)) - 1
    const day = Number(v.slice(6, 8))
    const probe = new Date(year, monthIndex, day)
    if (
      probe.getFullYear() === year &&
      probe.getMonth() === monthIndex &&
      probe.getDate() === day
    ) {
      return { year, monthIndex, day }
    }
  }
  return null
}

/** URL/기본값 기준 데모 일자 */
export function getDemoDateParts(search) {
  return parseDemoDateParam(search) || DEMO_DEFAULT_DATE
}

/**
 * @returns {{ account: object, index: number } | null}
 * account 쿼리가 숫자면 인덱스, 아니면 이름/학번/slug
 */
export function parseDemoAccountParam() {
  // 단일 계정: 항상 이승빈(index 0)
  return { account: DEMO_ACCOUNTS[0], index: 0 }
}

export function demoAccountIndexLabel(studentId) {
  const index = DEMO_ACCOUNTS.findIndex((a) => a.studentId === studentId)
  return index >= 0 ? index : null
}
