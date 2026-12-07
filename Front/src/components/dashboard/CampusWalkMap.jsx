import { useEffect, useState } from 'react'
import { MapTrifold } from '@phosphor-icons/react'
import SectionCard from '../common/SectionCard'
import SectionHeading from './SectionHeading'
import api from '../../api'
import { getBuildings } from '../../api/dashboardApi'
import { getDashboardNow, getDemoDowLabel } from '../../utils/todaySchedules'
import CampusMapArtwork from './CampusMapArtwork'
import './CampusWalkMap.css'

export default function CampusWalkMap({ location, nextClass }) {
  const { position } = location
  const [map, setMap] = useState(null)
  const [registeredBuildings, setRegisteredBuildings] = useState([])
  const [origin, setOrigin] = useState('')
  const [manualDestination, setManualDestination] = useState('')
  const nextBuildingId = nextClass?.buildingId
  const destination = manualDestination || nextBuildingId
  const [route, setRoute] = useState(null)
  const [mapError, setMapError] = useState('')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    api.get('/campus/walk-map').then((res) => {
      if (active) { setMap(res.data); setMapError('') }
    }).catch(() => { if (active) setMapError('캠퍼스 지도 데이터를 불러오지 못했어요.') })
    getBuildings().then((list) => { if (active) setRegisteredBuildings(list) }).catch(() => {})
    return () => { active = false }
  }, [reload])

  useEffect(() => {
    if ((!origin && !position) || !map || !destination) { setRoute(null); setError(''); return }
    let active = true
    setRoute(null); setError('')
    const start = origin ? { originId: origin } : { lat: position.lat, lng: position.lng, originId: position.buildingId }
    api.post('/campus/walk-map/route', { ...start, destination })
      .then((res) => { if (active) setRoute(res.data) })
      .catch(() => { if (active) setError('경로를 계산하지 못했어요. 다시 확인해 주세요.') })
    return () => { active = false }
  }, [position, origin, destination, map])

  const buildings = [...(map?.buildings ?? [])]
  const mappedIds = new Set(buildings.map(({ id }) => id))
  for (const { id, name, x, y } of registeredBuildings) {
    if (mappedIds.has(id)) continue
    const latLng = [Number(x), Number(y)]
    const center = x != null && y != null && latLng.every(Number.isFinite) ? latLng : null
    buildings.push({ id, name, center })
  }
  const campusRestaurants = (map?.mapLayout?.facilities ?? []).filter(({ kind, buildingId }) => kind === 'restaurant' && buildingId)
  const nextStart = nextClass && new Date(nextClass.startAt)
  const nextDay = nextStart && nextStart.toDateString() !== getDashboardNow().toDateString()
    ? ` (${getDemoDowLabel(nextStart)})` : ''
  function selectDestination(id) {
    setManualDestination(id === nextBuildingId ? '' : id)
  }
  const restaurant = campusRestaurants.find(({ id }) => id === destination)
  const destinationBuilding = buildings.find(({ id }) => id === (restaurant?.buildingId ?? destination))
  const dest = restaurant ?? destinationBuilding
  const from = buildings.find((b) => b.id === origin)

  return (
    <SectionCard className="campus-walk dashboard-section">
      <SectionHeading
        icon={MapTrifold}
        title="캠퍼스 도보 지도"
        action={!origin && (location.pending ? '위치 다시 확인' : '현재 위치 확인')}
        onAction={location.refresh}
      />
      <div className="campus-walk__controls">
        <label>출발
          <select value={origin} onChange={(e) => setOrigin(e.target.value)}>
            <option value="">현재 위치</option>
            {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="campus-walk__destination">목적지
          <select value={destination || ''} onChange={(e) => selectDestination(e.target.value)}>
            {!nextBuildingId && <option value="" disabled>{nextClass ? '다음 수업 건물 미등록' : '목적지 선택'}</option>}
            <optgroup label="건물">
              {buildings.map(({ id, name }) => (
                <option key={id} value={id}>{id === nextBuildingId ? `다음 수업 · ${name}${nextDay}` : name}</option>
              ))}
            </optgroup>
            {!!campusRestaurants.length && (
              <optgroup label="교내 식당">
                {campusRestaurants.map(({ id, name, buildingId }) => (
                  <option key={id} value={id}>
                    {name} · {buildings.find((building) => building.id === buildingId)?.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
      </div>
      {mapError && <p role="alert">{mapError} <button type="button" onClick={() => setReload((n) => n + 1)}>다시 불러오기</button></p>}
      {map && (
        <CampusMapArtwork
          map={map}
          buildings={buildings}
          destination={destinationBuilding?.id}
          restaurant={restaurant}
          onDestination={selectDestination}
          position={origin ? null : position}
          path={route?.path}
        />
      )}
      <div className="campus-walk__status" aria-live="polite">
        {restaurant?.buildingId && destinationBuilding && (
          <p className="campus-walk__via">
            {restaurant.name} · {destinationBuilding.name}{restaurant.floor && ` ${restaurant.floor}`}
          </p>
        )}
        {!origin && location.pending && <p>현재 위치 확인 중…</p>}
        {(error || (!origin && location.error)) && <p>{error || location.error}</p>}
        {!origin && position && <p>{position.simulated ? '테스트 위치' : `기기 위치 · 정확도 약 ±${Math.round(position.accuracy)}m`}</p>}
        {destination && (origin || position) && !route && !error && <p>경로 계산 중…</p>}
        {route && (route.minutes != null ? (
          <>
            {route.nearest && (
              <p>현재 위치의 보행로를 연결할 수 없어 직선 {route.nearest.meters}m 떨어진 {route.nearest.name}에서 출발하는 것으로 추정해요.</p>
            )}
            <p className="campus-walk__trip">
              <strong>
                {route.nearest?.name ?? from?.name ?? '현재 위치'} → {dest?.name}
              </strong>
              <span>{route.path && `약 ${route.path.meters}m · `}도보 약 {Number(route.minutes.toFixed(1))}분{route.personalized && ' · 개인화 시간'}</span>
            </p>
            {!!route.path?.viaBuildings?.length && (
              <p className="campus-walk__via">
                {route.path.viaBuildings.map(({ name }) => name).join(' · ')} 경유 · 건물 안의 이동은 입구 사이 추정 거리
              </p>
            )}
          </>
        ) : (
          <p>현재 위치에서 목적지까지의 캠퍼스 도보 경로를 확인할 수 없어요.</p>
        ))}
      </div>
    </SectionCard>
  )
}
