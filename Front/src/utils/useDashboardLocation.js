import { useEffect, useState } from 'react'
import { DEMO_GPS_EVENT, getDemoGpsMode, getDemoGpsOverride, setDemoGpsMode } from './demoGps'

const pending = { position: null, pending: true, error: '' }

export function useDashboardLocation() {
  const [location, setLocation] = useState(pending)
  const [mode, setMode] = useState(getDemoGpsMode)

  useEffect(() => {
    let generation = 0
    let watch
    let deadline
    const geo = navigator.geolocation
    function stop() {
      generation++
      clearTimeout(deadline)
      if (watch != null) geo.clearWatch(watch)
      watch = undefined
    }
    function refresh() {
      stop()
      const request = generation
      const mock = getDemoGpsOverride()
      setMode(getDemoGpsMode())
      if (mock) {
        setLocation({ position: { ...mock, simulated: true }, pending: false, error: '' })
        return
      }
      function failed(message) {
        if (request !== generation) return
        clearTimeout(deadline)
        setLocation({ position: null, pending: false, error: message })
      }
      if (!geo) return failed('브라우저에서 위치 확인을 사용할 수 없어요.')
      setLocation(pending)
      const retry = '현재 위치를 확인하지 못했어요. 지도에서 다시 확인해 주세요.'
      deadline = setTimeout(() => failed(retry), 13000)
      watch = geo.watchPosition(({ coords }) => {
        if (request !== generation) return
        clearTimeout(deadline)
        const position = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }
        setLocation({ position, pending: false, error: '' })
      }, err => failed(err.code === 1 ? '브라우저에서 위치 권한을 허용하고 다시 확인해 주세요.' : retry),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 })
    }
    refresh()
    window.addEventListener(DEMO_GPS_EVENT, refresh)
    return () => { stop(); window.removeEventListener(DEMO_GPS_EVENT, refresh) }
  }, [])

  return { ...location, mode, refresh: () => setDemoGpsMode('live') }
}
