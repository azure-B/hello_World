/** 강의실 코드에서 층 추정: 본부514 → 5, 목양B101 → -1, 백석홀대강당 → null */
export function floorFromRoom(room = '') {
  // 건물명 + 단일 호실. 여러 호실을 나열한 문자열에서 마지막 숫자만 읽지 않는다.
  const m = String(room).trim().match(/^[가-힣\s]*(B)?([1-9]\d?)\d{2}[A-Z]?(?:\s*호(?:실)?)?(?:\s*\([^()\d]*\))?$/i)
  if (!m) return null
  return Number(m[2]) * (m[1] ? -1 : 1)
}
