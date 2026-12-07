# 대시보드 변경사항

2026-12-01 · 웹 대시보드 · [변경 전 기준 커밋 `cc57f5b`](https://github.com/alex990572-pixel/ml-team-project/commit/cc57f5b60656ee69164d406725598602a810be64)

대시보드를 열면 인사말과 시각·위치 설정 바로 아래에 **다음 강의실까지의 이동 안내**와 **캠퍼스 도보 지도**가 차례로 나온다. 지도는 다음 수업 건물을 기본 목적지로 잡는다. 식당을 고를 때는 추천과 지도에서 모두 교내 식당을 이용할 수 있다.

## 화면과 동작

| 항목 | 사용자가 보게 되는 동작 |
|---|---|
| 화면 배치 | 인사말 및 시각·위치 설정 → 강의실 이동 안내 → 도보 지도 → 나머지 기능 순으로 표시한다. 지도 제목과 아이콘, 버튼, 도보 경로 요약에는 다른 카드와 같은 디자인을 적용했다. |
| 자동 목적지 | 학생 시간표에서 아직 시작하지 않은 첫 수업의 건물을 선택한다. 개인 일정과 과제는 건너뛴다. 오늘 남은 수업이 없으면 주간 시간표에서 다음 7일 이내의 첫 수업을 찾고 목적지에 요일을 표시한다. 수업 건물이 미등록이면 사용자가 직접 목적지를 고를 수 있다. |
| 수동 목적지 | 지도에서 건물을 누르거나 목적지 목록에서 건물·교내 식당을 고르면 경로를 다시 계산한다. 현재 위치를 갱신해도 수동 선택은 유지된다. 목록에서 ‘다음 수업’으로 표시한 건물을 다시 고르면 자동 선택으로 돌아간다. |
| 지도 조작 | `+`로 확대한 뒤 마우스 드래그, 한 손가락 터치 드래그 또는 지도에 초점을 둔 상태에서 방향키로 이동한다. 건물을 짧게 누르면 선택되고, 끌면 화면만 이동한다. ‘전체 보기’로 원래 범위를 복원한다. |
| 식당 추천과 목적지 | 추천 후보에서 교외 식당 9곳을 제거했다. 이 중 지도에 등록돼 있던 8곳도 삭제했다. 지도에서 선택할 수 있는 식당은 **밀겨울 백석대점, 교수회관 식당, 기숙사식당, 안골**이다. 추천은 교내 건물에 등록된 식당 시설도 반영하며, 시간이 짧을 때는 교내 편의점도 제안한다. |

현재 수업을 듣는 중이라면 상단 카드가 안내하는 **진행 중 수업**과 지도의 **다음 수업**이 다를 수 있다. 출발지는 지도에서 별도로 고르지 않으면 현재 위치를 사용한다.

## 팀원이 확인하는 방법

웹 대시보드와 API를 실행한 뒤 대시보드 주소의 `/` 뒤에 아래 쿼리를 붙인다. 아래 예시는 이승빈 데모 시간표 기준이다.

1. `?time=0900&gps=truth`에서 다음 수업 목적지가 **본부동**이고 진리관 테스트 위치에서 출발하는 경로가 표시되는지 확인한다.
2. `?time=1230&gps=truth&gap=1`에서 **다음 수업 · 본부동 (수)**가 표시되는지 확인한다. 화요일 저녁의 ‘스터디’는 개인 일정이다. `gap=1`은 수업 중에도 추천 카드를 열어 확인하는 데 쓴다.
3. 지도에서 목양관을 눌러 경로를 바꾼다. 확대 후 건물 위를 끌어도 목적지는 목양관이어야 한다. 목적지 목록에서 다음 수업 건물을 다시 선택하면 본부동 경로로 돌아간다.
4. 목적지 목록의 ‘교내 식당’에서 안골을 선택해 경로를 확인한다. ‘다른 코스 추천’을 눌렀을 때에도 교외 식당이 나오지 않아야 한다.

검증 시 프런트엔드 빌드와 백엔드 TypeScript 검사를 통과했다. Chrome에서 마우스와 모바일 터치 에뮬레이션으로 지도 이동·선택을 확인했다. 세 가지 공강 길이와 네 가지 추천 유형에서 시드를 바꿔 생성한 1,200개 결과에 교외 식당이 없었으며, 지도에 남은 식당 4곳은 각각 도보 경로가 계산됐다.

## 관련 코드

| 확인할 내용 | 파일 |
|---|---|
| 카드 배치, 수업 선택과 지도로 전달하는 값 | [HomePage.jsx](Front/src/pages/HomePage.jsx), [DashboardSections.jsx](Front/src/components/dashboard/DashboardSections.jsx), [todaySchedules.js](Front/src/utils/todaySchedules.js) |
| 지도 목적지와 경로 요청, 지도 조작과 디자인 | [CampusWalkMap.jsx](Front/src/components/dashboard/CampusWalkMap.jsx), [CampusMapArtwork.jsx](Front/src/components/dashboard/CampusMapArtwork.jsx), [CampusWalkMap.css](Front/src/components/dashboard/CampusWalkMap.css), [SectionHeading.jsx](Front/src/components/dashboard/SectionHeading.jsx) |
| 추천 장소 목록과 공강·하루 마무리 추천 | [campusSpots.js](Front/src/data/campusSpots.js), [gapActivities.js](Front/src/utils/gapActivities.js) |
| 지도 시설 원본, 보행망 생성과 경로 API | [캠퍼스 지도 원본](Back/src/data/campus-map-layout.json), [생성 스크립트](Back/scripts/apply-campus-walk-draft.mjs), [생성된 보행망](Back/src/data/campus-walk-network.json), [campus.routes.ts](Back/src/routes/campus.routes.ts) |
