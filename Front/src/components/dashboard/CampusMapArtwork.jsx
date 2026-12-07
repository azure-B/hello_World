import { useEffect, useRef, useState } from 'react'

function xy([lat, lng]) {
  return [(lng - 127.1805) * 89000, (36.8430 - lat) * 111200]
}

function trace(points) {
  return points.map((point) => xy(point).map((n) => n.toFixed(2)).join(',')).join(' ')
}

function mapView(bounds, center, zoom) {
  const [left, top] = bounds ? xy(bounds[0]) : [0, 0]
  const [right, bottom] = bounds ? xy(bounds[1]) : [846, 723]
  const width = (right - left) / zoom
  const height = (bottom - top) / zoom
  const [x, y] = center ?? [(left + right) / 2, (top + bottom) / 2]
  return [
    Math.max(left, Math.min(right - width, x - width / 2)),
    Math.max(top, Math.min(bottom - height, y - height / 2)),
    width,
    height,
  ]
}

const labels = {
  '백석학술정보관': ['백석학술', '정보관'],
  '글로벌외식산업관': ['글로벌외식', '산업관'],
}

export default function CampusMapArtwork({ map, buildings, destination, restaurant, onDestination, position, path }) {
  const [zoom, setZoom] = useState(1)
  const [panCenter, setPanCenter] = useState(null)
  const gesture = useRef(null)
  const suppressClick = useRef(false)
  const selected = buildings.find(({ id }) => id === destination)
  const current = position ? xy([position.lat, position.lng]) : null
  const diningPin = restaurant?.center ? xy(restaurant.center) : null
  const layout = map.mapLayout
  const targetId = restaurant?.id ?? destination
  const focus = restaurant?.center ?? selected?.center
  const view = mapView(layout?.bounds, panCenter ?? (focus && xy(focus)), zoom)
  const [left, top, width, height] = view
  const centerX = left + width / 2
  const centerY = top + height / 2
  useEffect(() => {
    setPanCenter(null)
    gesture.current = null
  }, [targetId])

  function changeZoom(level) {
    if (level === 1) setPanCenter(null)
    else if (panCenter) setPanCenter([centerX, centerY])
    setZoom(level)
  }

  function startPan(event) {
    if (!event.isPrimary || event.button !== 0) return
    suppressClick.current = false
    if (zoom === 1) return
    const scale = event.currentTarget.getScreenCTM()?.a
    if (!scale) return
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, centerX, centerY, scale }
    // Keep a tap targeted at its original building, even while capturing a drag.
    event.target.setPointerCapture(event.pointerId)
  }

  function movePan(event) {
    const start = gesture.current
    if (start?.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!suppressClick.current && Math.hypot(dx, dy) < 5) return
    suppressClick.current = true
    setPanCenter([start.centerX - dx / start.scale, start.centerY - dy / start.scale])
  }

  function endPan(event) {
    if (gesture.current?.id === event.pointerId) gesture.current = null
  }

  function panWithKeyboard(event) {
    if (zoom === 1) return
    const offsets = { ArrowLeft: [-width / 5, 0], ArrowRight: [width / 5, 0], ArrowUp: [0, -height / 5], ArrowDown: [0, height / 5] }
    const offset = offsets[event.key]
    if (!offset) return
    event.preventDefault()
    setPanCenter([centerX + offset[0], centerY + offset[1]])
  }
  const routeLine = path && trace([
    ...(path.connectors?.[0]?.slice(0, 1) ?? []),
    ...path.street,
    ...(path.connectors?.[1]?.slice(-1) ?? []),
  ])

  return (
    <figure className="campus-atlas">
      <div className="campus-atlas__stage">
        <svg
          viewBox={view.join(' ')}
          role="group"
          aria-label={zoom > 1 ? '백석대학교 캠퍼스 지도, 드래그 또는 방향키로 이동' : '백석대학교 캠퍼스 지도'}
          className={zoom > 1 ? 'is-zoomed' : undefined}
          tabIndex={zoom > 1 ? 0 : undefined}
          onPointerDown={startPan}
          onPointerMove={movePan}
          onPointerUp={endPan}
          onPointerCancel={endPan}
          onLostPointerCapture={endPan}
          onKeyDown={panWithKeyboard}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail > 0) event.stopPropagation()
          }}
        >
          <g aria-hidden="true">
            {layout?.areas.map(({ kind, outline }, i) => (
              <polygon key={i} className={`campus-atlas__land campus-atlas__land--${kind}`} points={trace(outline)} />
            ))}
            {layout?.waterways.map((waterway, i) => (
              <polyline key={i} className="campus-atlas__water" points={trace(waterway)} />
            ))}
          </g>
          <g className="campus-atlas__way" aria-hidden="true">
            {map.ways.map((way, index) => <polyline key={index} points={trace(way.map((point) => map.points[point]))} />)}
          </g>
          {buildings.filter(({ center }) => center).map(({ id, name, kind, center, labelAt, outline }) => {
            const active = id === destination
            const [x, y] = xy(labelAt ?? center)
            const lines = labels[name] ?? [name]
            return (
              <g
                key={id}
                className={`campus-atlas__building campus-atlas__building--${kind ?? 'support'}${active ? ' is-destination' : ''}`}
                role="button"
                tabIndex={0}
                aria-label={name}
                aria-pressed={active}
                onClick={() => onDestination(id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  onDestination(id)
                }}
              >
                {outline ? <polygon points={trace(outline)} /> : <circle className="campus-atlas__place" cx={x} cy={y} r="4" />}
                <text x={x} y={y + (outline ? 0 : -9)}>
                  {lines.map((label, i) => <tspan key={label} x={x} dy={i ? '1em' : `${(1 - lines.length) / 2}em`}>{label}</tspan>)}
                </text>
              </g>
            )
          })}
          {layout?.areas.filter(({ name, center, id }) => name && center && !buildings.some((building) => building.id === id))
            .map(({ name, center }) => {
              const [x, y] = xy(center)
              return <text key={name} x={x} y={y} className="campus-atlas__area-label">{name}</text>
            })}
          {routeLine && (
            <g className="campus-atlas__route" aria-hidden="true">
              <polyline className="campus-atlas__route-halo" points={routeLine} />
              <polyline className="campus-atlas__route-street" points={routeLine} />
            </g>
          )}
          {map.entrances?.filter(({ buildingId }) => buildingId === destination).map(({ pointIndex, lat, lng }) => {
            const [x, y] = xy([lat, lng])
            return <circle key={pointIndex} className="campus-atlas__door" cx={x} cy={y} r="2.8"><title>건물 입구</title></circle>
          })}
          {diningPin && (
            <circle className="campus-atlas__dining" cx={diningPin[0]} cy={diningPin[1]} r="6" role="img" aria-label={restaurant.name}>
              <title>{restaurant.name}</title>
            </circle>
          )}
          {current && (
            <circle className="campus-atlas__position" cx={current[0]} cy={current[1]} r="6"><title>현재 위치</title></circle>
          )}
        </svg>
        <div className="campus-atlas__north" aria-label="북쪽"><span />N</div>
        <div className="campus-atlas__zoom" role="group" aria-label="지도 확대 및 축소">
          <button type="button" aria-label="지도 축소" onClick={() => changeZoom(Math.max(1, zoom / 1.5))} disabled={zoom <= 1}>−</button>
          <button type="button" aria-label="지도 확대" onClick={() => changeZoom(Math.min(3.375, zoom * 1.5))} disabled={zoom >= 3.375}>+</button>
          <button type="button" onClick={() => changeZoom(1)} disabled={zoom <= 1}>전체 보기</button>
        </div>
      </div>
      <figcaption className="campus-atlas__legend">
        <span><i className={`campus-atlas__key${path ? ' campus-atlas__key--route' : ''}`} />{path ? '보행 경로' : '보행로'}</span>
        <span><i className="campus-atlas__key campus-atlas__key--door" />입구</span>
        {zoom > 1 && <span>드래그로 이동</span>}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </figcaption>
    </figure>
  )
}
