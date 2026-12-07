// 같은 축척으로 캠퍼스 도로·건물·현재 위치를 그리는 국소 좌표계
function xy([lat, lng]) {
  return [(lng - 127.1805) * 89000, (36.8430 - lat) * 111200]
}

function polyline(points) {
  return points.map(p => xy(p).join(',')).join(' ')
}

export default function CampusWalkDiagram({ map, buildings, destination, position, route }) {
  const current = position && xy([position.lat, position.lng])
  return (
    <>
      <svg viewBox="0 0 846 723" role="img" aria-label="백석대 캠퍼스 보행로와 선택한 목적지">
        <g fill="none" stroke="#c8d3cb" strokeWidth="5" strokeLinejoin="round">
          {map.ways.map((way, i) => <polyline key={i} points={polyline(way.map(n => map.points[n]))} />)}
        </g>
        {route?.path && <g fill="none" stroke="#086c58" strokeWidth="6" strokeLinejoin="round">
          <polyline points={polyline(route.path.street)} />
          {route.path.connectors.map((line, i) => <polyline key={i} strokeDasharray="5 6" points={polyline(line)} />)}
        </g>}
        {buildings.filter(b => b.x != null && b.y != null).map(b => {
          const [x, y] = xy([b.x, b.y])
          return <g key={b.id} transform={`translate(${x} ${y})`}>
            <circle r={b.id === destination ? 10 : 5} fill={b.id === destination ? '#ad4026' : '#546660'} />
            <text x="9" y="-8">{b.name}</text>
          </g>
        })}
        {current && <circle cx={current[0]} cy={current[1]} r="7" fill="#1265cf" stroke="white" strokeWidth="2"><title>출발 위치</title></circle>}
      </svg>
      <small>지도 데이터 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · 점선은 도로까지의 추정 연결 구간</small>
    </>
  )
}
