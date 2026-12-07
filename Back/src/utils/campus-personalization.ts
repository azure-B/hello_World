import profile from '../data/campus-personalization.json'

export type CampusPersonalization = typeof profile

export function campusPersonalization(userId?: string | null): CampusPersonalization | null {
  return userId === profile.userId ? profile : null
}

export function personalizedMovement(
  model: CampusPersonalization | null,
  fromBuilding: string,
  toBuilding: string,
  fromFloor: number | null = null,
  toFloor: number | null = null,
) {
  return model?.movement.find((leg) =>
    leg.fromBuilding === fromBuilding && leg.toBuilding === toBuilding &&
    leg.fromFloor === fromFloor && leg.toFloor === toFloor,
  )?.minutes
}
