# 추출본 API 요약

## 캠퍼스 이동

### POST /api/v1/campus/route/lateness
- Body: `currentBuildingId` 또는 `lat`+`lng`, `nextClassBuildingId`, `nextClassStartAt`, `nowAt`(선택)
- 캠퍼스 내부면 CampusEdge, 아니면 카카오 도보. 도보 ≥30분이면 대중교통 시도
- 응답: `walkingMinutes`, `elevatorMinutes`, `totalMinutes`, `situation`, `tipHighlight` 등

### GET /api/v1/campus/buildings
### GET /api/v1/campus/facilities

## 일정·과제 추천

### GET /api/v1/dashboard/today
### GET /api/v1/tasks/today/recommendations
### GET /api/v1/schedules
### GET /api/v1/tasks

## AI 비서

### POST /api/v1/chat  (별칭 `/api/chat`)
- Body: `{ "question": "...", "department": "...", "forceLlm": false }`
- route: `faq` | `campus` | `shuttle` | `gap` | `schedule` | `notice` | `rag_llm` | …
- 처리: 캠퍼스 → 셔틀 → 공강(gap) → FAQ → 공지/일정 → GPT
