import { ACADEMIC_EVENTS_2026 } from '../../src/data/academicCalendar'

const semesterStart = ACADEMIC_EVENTS_2026.find(e => e.id === 'open-2').from
const semesterEnd = ACADEMIC_EVENTS_2026.find(e => e.id === 'close-2').from
const dayMs = 86400000

export function nextCourse(courses, now) {
  const koreanTime = new Date(now.getTime() + 9 * 3600000)
  const today = koreanTime.toISOString().slice(0, 10)
  if (today > semesterEnd) return null
  const first = today < semesterStart ? semesterStart : today
  const midnight = Date.parse(first + 'T00:00:00Z')
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(midnight + offset * dayMs)
    const date = day.toISOString().slice(0, 10)
    if (date > semesterEnd) break
    const upcoming = courses.filter(c => c.day === day.getUTCDay())
      .sort((a, b) => a.start.localeCompare(b.start))
      .find(c => Date.parse(date + 'T' + c.start + ':00+09:00') >= now.getTime())
    if (upcoming) return { course: upcoming, date }
  }
  return null
}
