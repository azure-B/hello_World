import { useMemo, useState } from 'react'
import { getDashboardNow } from '../../utils/todaySchedules'
import { parseDemoTimeParam } from '../../utils/demoParams'
import { resetEarlyEndForDemo } from '../../utils/classSession'
import { DEMO_GPS_PRESETS, setDemoGpsMode } from '../../utils/demoGps'
import './DemoControls.css'

function pad2(n) {
  return String(n).padStart(2, '0')
}

function formatTimeValue(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function formatDateValue(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function applyDemoParams({ accountIndex, dateYmd, timeHHmm, live = false }) {
  const url = new URL(window.location.href)
  if (accountIndex != null && accountIndex >= 0) {
    url.searchParams.set('account', String(accountIndex))
    url.searchParams.delete('demoUser')
  }
  if (dateYmd) {
    url.searchParams.set('date', dateYmd)
    url.searchParams.delete('demoDate')
  }
  if (live) {
    url.searchParams.set('time', 'live')
  } else if (timeHHmm) {
    const compact = timeHHmm.replace(':', '')
    url.searchParams.set('time', compact)
  }
  url.searchParams.delete('demoTime')
  // 시각·일자 바꿀 때만 조기종료 잔상 제거
  resetEarlyEndForDemo()
  window.location.assign(`${url.pathname}${url.search}${url.hash}`)
}

/**
 * 대시보드 헤더: 현재(데모) 일자·시각·GPS 위치 전환
 */
export default function DemoControls({ gpsMode }) {
  const now = getDashboardNow()
  const accountIndex = 0
  const parsed = useMemo(
    () => (typeof window !== 'undefined' ? parseDemoTimeParam(window.location.search) : null),
    [],
  )
  const [dateValue, setDateValue] = useState(() => formatDateValue(now))
  const [timeValue, setTimeValue] = useState(() => formatTimeValue(now))

  const dow = ['일', '월', '화', '수', '목', '금', '토'][now.getDay()] || ''
  const isLive = Boolean(parsed?.live)

  const setGps = (mode) => {
    setDemoGpsMode(mode, { reload: false })
  }

  return (
    <div className="demo-controls" role="group" aria-label="데모 시각·위치">
      <label className="demo-controls__field">
        <span className="demo-controls__label">시각</span>
        <span className="demo-controls__time-row">
          <input
            type="date"
            className="demo-controls__date-input"
            value={dateValue}
            aria-label={`일자 ${dateValue} (${dow})`}
            onChange={(e) => {
              const v = e.target.value
              setDateValue(v)
              if (v) {
                applyDemoParams({
                  accountIndex,
                  dateYmd: v,
                  timeHHmm: isLive ? null : timeValue,
                  live: isLive,
                })
              }
            }}
          />
          <input
            type="time"
            className="demo-controls__time"
            value={timeValue}
            step={60}
            onChange={(e) => {
              const v = e.target.value
              setTimeValue(v)
              if (v) applyDemoParams({ accountIndex, dateYmd: dateValue, timeHHmm: v })
            }}
          />
          <button
            type="button"
            className={`demo-controls__chip${isLive ? ' is-active' : ''}`}
            onClick={() => applyDemoParams({ accountIndex, dateYmd: dateValue, live: true })}
          >
            실시간
          </button>
        </span>
      </label>

      <div className="demo-controls__field demo-controls__field--gps" role="group" aria-label="테스트 GPS">
        <span className="demo-controls__label">위치</span>
        <button
          type="button"
          className={`demo-controls__chip${gpsMode === 'truth' ? ' is-active' : ''}`}
          onClick={() => setGps('truth')}
        >
          {DEMO_GPS_PRESETS.truth.label}
        </button>
        <button
          type="button"
          className={`demo-controls__chip${gpsMode === 'hq' ? ' is-active' : ''}`}
          onClick={() => setGps('hq')}
        >
          {DEMO_GPS_PRESETS.hq.label}
        </button>
        <button
          type="button"
          className={`demo-controls__chip${gpsMode === 'live' ? ' is-active' : ''}`}
          onClick={() => setGps('live')}
          title="브라우저 실제 GPS"
        >
          실제위치
        </button>
      </div>
    </div>
  )
}
