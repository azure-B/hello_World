import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { campusWalk, walkNetwork } from '../../../Back/src/utils/campus-walk-network'
import { estimateClassroomTrip } from '../../../Back/src/utils/floor-estimate'
import weeklyCrowd from '../../../others/campus-movement-v1/model.json'
import CampusWalkDiagram from '../../src/components/dashboard/CampusWalkDiagram'
import { useDashboardLocation } from '../../src/utils/useDashboardLocation'
import { floorFromRoom } from '../../src/utils/floorFromRoom'
import { nextCourse } from './nextCourse'
import OfflineMl from './OfflineMl'
import campus from './campus.json'
import '../../src/styles/global.css'
import '../../src/components/dashboard/CampusWalkMap.css'
import './offline.css'

const { courses, buildings, online } = campus
const weekdays = ['일', '월', '화', '수', '목', '금', '토']
const floorName = (floor) => (floor < 0 ? '지하 ' + Math.abs(floor) + '층' : floor + '층')

function CampusPocket() {
  const [now, setNow] = useState(() => new Date())
  const [choice, setChoice] = useState('next')
  const location = useDashboardLocation()
  const { position } = location
  useEffect(() => {
    const update = () => setNow(new Date())
    const timer = setInterval(update, 15000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const next = nextCourse(courses, now)
  const course = choice === 'next' ? next?.course : courses.find((c) => c.title === choice)
  const building = buildings.find((b) => b.id === (course?.buildingId || choice))
  const route = useMemo(
    () => (position && building ? campusWalk(buildings, building.id, [position.lat, position.lng]) : null),
    [position, building],
  )
  const floor = course ? floorFromRoom(course.room) : null
  const indoor =
    course && route?.minutes != null
      ? estimateClassroomTrip(building.id, floor, undefined, undefined, now, route.minutes, weeklyCrowd)?.arrival
      : null
  const total = route?.minutes != null ? Number((route.minutes + (indoor?.minutes ?? 0)).toFixed(1)) : null
  const arrival =
    total == null
      ? ''
      : new Date(now.getTime() + total * 60000).toLocaleTimeString('ko-KR', {
          timeZone: 'Asia/Seoul',
          hour: '2-digit',
          minute: '2-digit',
        })
  return (
    <div className="campus-panel">
      <header>
        <p>2026년 2학기 · 홍성우</p>
        <h1>백석 캠퍼스</h1>
      </header>
      <section className="trip">
        <h2>{choice === 'next' ? '다음 수업' : '선택한 목적지'}</h2>
        <h3>{course?.title || building?.name || '예정된 수업이 없습니다'}</h3>
        {course && (
          <p>
            {choice === 'next' && next.date.slice(5).replace('-', '/') + ' '}({weekdays[course.day]}) {course.start}–
            {course.end} · {course.room}
          </p>
        )}
        {total != null && (
          <>
            <strong className="eta">
              {indoor ? floorName(floor) : '건물'} 도착까지 약 {total}분
            </strong>
            <p>지금 출발하면 {arrival} 도착 예상</p>
            <p>
              건물까지 도보 약 {Number(route.minutes.toFixed(1))}분{route.path && ' · ' + route.path.meters + 'm'}
            </p>
            {route.nearest && (
              <p>보행로 연결이 어려워 가까운 {route.nearest.name}에서 출발하는 것으로 추정합니다.</p>
            )}
            {indoor && (
              <p>
                1층 → {floorName(floor)} 약 {Number(indoor.minutes.toFixed(1))}분 · 복도 시간 미측정
              </p>
            )}
            {course && !indoor && <p>이 강의실은 건물 도착까지만 계산합니다.</p>}
          </>
        )}
        {building && position && route?.minutes == null && (
          <p>현재 위치에서 연결할 수 있는 캠퍼스 보행로가 없습니다.</p>
        )}
        {building && !position && (
          <p>
            {location.pending
              ? '현재 위치를 확인하고 있습니다.'
              : '경로를 계산하려면 위치 권한과 GPS 신호가 필요합니다.'}
          </p>
        )}
        <label htmlFor="dest">목적지</label>
        <select id="dest" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="next">다음 수업 자동 선택</option>
          <optgroup label="내 강의실">
            {courses.map((c) => (
              <option key={c.title} value={c.title}>
                {c.title} · {c.room}
              </option>
            ))}
          </optgroup>
          <optgroup label="캠퍼스 건물">
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </optgroup>
        </select>
      </section>
      <section className="campus-walk">
        <h2>캠퍼스 도보 지도</h2>
        <CampusWalkDiagram
          map={walkNetwork}
          buildings={buildings}
          position={position}
          route={route}
          destination={building?.id}
        />
        <p>
          {position
            ? '기기 위치 · 정확도 약 ±' + Math.round(position.accuracy) + 'm'
            : location.pending
              ? 'GPS 확인 중'
              : '휴대폰의 위치 설정과 앱 위치 권한을 확인해 주세요.'}
        </p>
        <button type="button" onClick={location.refresh}>
          현재 위치 다시 확인
        </button>
      </section>
      <section>
        <h2>내 주간 시간표</h2>
        {[1, 2, 3, 4, 5].map((day) => (
          <div className="day" key={day}>
            <h3>{weekdays[day]}요일</h3>
            {courses
              .filter((c) => c.day === day)
              .map((c) => (
                <button
                  className="course"
                  key={c.title}
                  onClick={() => {
                    setChoice(c.title)
                    window.scrollTo(0, 0)
                  }}
                >
                  <span>
                    {c.start}–{c.end}
                  </span>
                  <strong>{c.title}</strong>
                  <small>{c.room}</small>
                </button>
              ))}
            {!courses.some((c) => c.day === day) && <p>수업 없음</p>}
          </div>
        ))}
        <div className="day">
          <h3>온라인 · 시간 미지정</h3>
          {online.map((name) => (
            <p key={name}>{name}</p>
          ))}
        </div>
      </section>
    </div>
  )
}

function App() {
  const [tab, setTab] = useState('campus')
  return (
    <main className="pocket">
      <nav className="pocket-tabs" aria-label="앱 메뉴">
        <button type="button" className={tab === 'campus' ? 'is-active' : undefined} onClick={() => setTab('campus')}>
          캠퍼스
        </button>
        <button type="button" className={tab === 'ml' ? 'is-active' : undefined} onClick={() => setTab('ml')}>
          ML AUC
        </button>
      </nav>
      {tab === 'campus' ? <CampusPocket /> : <OfflineMl />}
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
