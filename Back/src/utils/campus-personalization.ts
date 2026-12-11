import profile from '../data/campus-personalization.json'

export type MovementLeg = {
  fromBuilding: string
  fromFloor: number | null
  toBuilding: string
  toFloor: number | null
  /** 전체 중앙값(표시·폴백). 예측에는 byLevel 우선 */
  minutes: number
  samples: number
  /**
   * 혼잡 0·1·2별 개인 중앙값(분).
   * 수요일 혼잡 때 103분이어도 금요일 한산 예측에 끌어쓰지 않는다.
   */
  byLevel?: [number | null, number | null, number | null]
  samplesByLevel?: [number, number, number]
}

export type CampusPersonalization = Omit<typeof profile, 'movement'> & {
  movement: MovementLeg[]
}

export function campusPersonalization(userId?: string | null): CampusPersonalization | null {
  return userId === profile.userId ? (profile as CampusPersonalization) : null
}

function matchLeg(
  model: CampusPersonalization | null,
  fromBuilding: string,
  toBuilding: string,
  fromFloor: number | null = null,
  toFloor: number | null = null,
) {
  return model?.movement.find(
    (leg) =>
      leg.fromBuilding === fromBuilding
      && leg.toBuilding === toBuilding
      && leg.fromFloor === fromFloor
      && leg.toFloor === toFloor,
  )
}

/** 건물 간 도보 등 — 층·혼잡 없는 구간용 단일 중앙값 */
export function personalizedMovement(
  model: CampusPersonalization | null,
  fromBuilding: string,
  toBuilding: string,
  fromFloor: number | null = null,
  toFloor: number | null = null,
) {
  return matchLeg(model, fromBuilding, toBuilding, fromFloor, toFloor)?.minutes
}

/**
 * 층 이동 개인화: 같은 혼잡 단계 실측만 사용.
 * level 실측이 없으면 null (호출측이 단계 기본값 사용).
 */
export function personalizedFloorMinutes(
  model: CampusPersonalization | null,
  fromBuilding: string,
  toBuilding: string,
  fromFloor: number | null,
  toFloor: number | null,
  crowdLevel: 0 | 1 | 2,
) {
  const leg = matchLeg(model, fromBuilding, toBuilding, fromFloor, toFloor)
  if (!leg) return null
  const by = leg.byLevel
  if (by && by[crowdLevel] != null && Number.isFinite(by[crowdLevel])) {
    return by[crowdLevel] as number
  }
  // byLevel 없는 레거시 프로필: 단일 minutes는 «보통(1)» 기준으로만 쓰고 한산/혼잡엔 안 씀
  if (crowdLevel === 1 && Number.isFinite(leg.minutes)) return leg.minutes
  return null
}
