import supabase, { unwrap } from '../config/supabase';
import { ELEVATOR_WAIT_SLOTS } from '../data/elevatorWaitSlots';
import { estimateTransitMinutes } from './kakao-transit';
import { estimateWalkingMinutes, type WalkingEstimate } from './kakao-walking';
import { campusWalk, type Point } from './campus-walk-network';
import { classroomTrip } from './classroom-floor';
import { adjustCampusEdgeMinutes, getCampusWalkWeather } from './walk-speed';
import type { CampusPersonalization } from './campus-personalization';

/** 도보 이 이상이면 대중교통 안내로 전환 */
const WALK_TO_TRANSIT_MIN = 30;

export type RouteLatenessInput = {
  currentBuildingId?: string;
  currentFloor?: number;
  nextClassFloor?: number | null;
  lat?: number;
  lng?: number;
  nextClassBuildingId: string;
  nextClassStartAt: string;
  /** 대시보드 데모 시각 등 — 없으면 서버 now */
  nowAt?: string;
};

type Situation =
  | 'LATE'
  | 'CRITICAL'
  | 'URGENT'
  | 'HURRY'
  | 'STEADY'
  | 'RELAXED';

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/** Render(UTC)에서도 한국 벽시계 HH:mm — getHours()면 15시 수업이 05:55 권장으로 깨짐 */
function formatHm(date: Date) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  return `${pad2(kst.getUTCHours())}:${pad2(kst.getUTCMinutes())}`
}

function weekdayMon1FromKst(date: Date) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const d = kst.getUTCDay();
  return d === 0 ? 7 : d;
}

function kstHour(date: Date) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.getUTCHours();
}

function lookupElevator(buildingId: string, classStart: Date) {
  // nextClassStartAt 이 UTC Z 로 오면 getHours()는 서버 TZ(Render=UTC)에서 깨짐 → KST 벽시계 사용
  const day = weekdayMon1FromKst(classStart);
  const hour = kstHour(classStart);
  const slot = ELEVATOR_WAIT_SLOTS.find(
    (s) => s.buildingId === buildingId && s.day === day && s.hour === hour,
  );
  if (slot) {
    return {
      elevatorMinutes: slot.elevatorMinutes,
      isPeak: slot.isPeak,
      estimatedTraffic: slot.estimatedTraffic,
      buildingName: slot.buildingName,
    };
  }
  return {
    elevatorMinutes: 3,
    isPeak: false,
    estimatedTraffic: 0,
    buildingName: '',
  };
}

async function getCampusEdgeMinutes(fromId: string, toId: string) {
  if (!fromId || !toId || fromId === toId) return fromId === toId ? 0 : null;
  const edge = await unwrap(
    supabase
      .from('CampusEdge')
      .select('*')
      .or(
        `and(fromBuildingId.eq.${fromId},toBuildingId.eq.${toId}),and(fromBuildingId.eq.${toId},toBuildingId.eq.${fromId})`,
      )
      .limit(1)
      .maybeSingle(),
  );
  return typeof edge?.walkingMinutes === 'number' ? edge.walkingMinutes : null;
}

function pickSituation(minutesLeft: number, totalNeeded: number): Situation {
  const slack = minutesLeft - totalNeeded;
  if (minutesLeft <= 0) return 'LATE';
  if (slack < 0) return 'CRITICAL';
  if (slack < 3) return 'URGENT';
  if (slack < 8) return 'HURRY';
  if (slack < 20) return 'STEADY';
  return 'RELAXED';
}

function weatherHint(rainBand: string) {
  if (rainBand === 'heavy') return '폭우라 걸음이 더 느려져요. '
  if (rainBand === 'rain') return '비로 이동이 조금 더뎌요. '
  if (rainBand === 'drizzle') return '이슬비라 미끄러울 수 있어요. '
  return ''
}

function buildTips(opts: {
  situation: Situation;
  buildingName: string;
  arriveLabel: string;
  isPeak: boolean;
  totalMinutes: number;
  travelMode: 'walk' | 'transit';
  slack: number;
  rainBand: string;
  targetLabel: string;
}) {
  const {
    situation,
    buildingName,
    arriveLabel,
    isPeak,
    totalMinutes,
    travelMode,
    slack,
    rainBand,
  } = opts;
  const place = buildingName || '강의실';
  const wx = weatherHint(rainBand);
  const movePhrase =
    travelMode === 'transit'
      ? `대중교통 포함 ${opts.targetLabel}까지 약 ${totalMinutes}분 걸려요`
      : `${opts.targetLabel}까지 약 ${totalMinutes}분 걸려요`;
  const peakHint = isPeak
    ? `${wx}${place} 붐빔이 예상돼요. 적어도 ${arriveLabel}까지는 도착하세요.`
    : `${wx}${movePhrase}. ${arriveLabel}까지 도착을 권장해요.`;

  const pool: Record<Situation, { highlight: string; sub: string }> = {
    LATE: {
      highlight: '수업이 이미 시작했어요',
      sub: `${wx}지금이라도 ${place}로 이동하세요. ${movePhrase}.`,
    },
    CRITICAL: {
      highlight: '지금 출발해도 빠듯해요',
      sub: isPeak
        ? `${wx}${place} 혼잡 피크예요. ${arriveLabel} 도착이 이상적이지만 서둘러 이동하세요.`
        : `${wx}남은 여유가 없어요. ${arriveLabel} 전 도착을 목표로 바로 이동하세요.`,
    },
    URGENT: {
      highlight: '지금 바로 출발하세요',
      sub: peakHint,
    },
    HURRY: {
      highlight: '조금 서두르는 게 좋아요',
      sub: peakHint,
    },
    STEADY: {
      highlight:
        isPeak
          ? `${place} 붐빔 대비가 필요해요`
          : travelMode === 'transit'
            ? '대중교통으로 여유 있게 이동해요'
            : '여유 있게 걸어가도 돼요',
      sub: isPeak
        ? `${wx}적어도 ${arriveLabel}까지는 도착하세요. ${movePhrase}.`
        : `${wx}${movePhrase}. ${arriveLabel} 전 도착이면 충분해요.`,
    },
    RELAXED: {
      highlight:
        travelMode === 'transit' ? '대중교통으로 천천히 가도 충분해요' : '천천히 걸어도 충분해요',
      sub: isPeak
        ? `${wx}${place}은 붐빌 수 있어요. ${arriveLabel}쯤 맞춰 가면 여유로워요. (여유 ${Math.max(0, Math.round(slack))}분)`
        : `${wx}${movePhrase}. ${arriveLabel} 전만 도착하면 괜찮아요.`,
    },
  };

  return pool[situation];
}

export const calculateRouteAndLateness = async (input: RouteLatenessInput, profile: CampusPersonalization | null = null) => {
  const {
    currentBuildingId,
    lat,
    lng,
    nextClassBuildingId,
    nextClassStartAt,
    nowAt,
  } = input;

  const buildings = await unwrap(supabase.from('Building').select('*'));
  const dest = (buildings || []).find((b: any) => b.id === nextClassBuildingId);
  const destLat = Number(dest?.x);
  const destLng = Number(dest?.y);
  const buildingName = dest?.name || '';

  const hasGps = Number.isFinite(lat) && Number.isFinite(lng);
  const gps: Point | undefined = hasGps ? [lat!, lng!] : undefined;
  const campus = campusWalk(buildings || [], nextClassBuildingId, gps, currentBuildingId, profile);
  const nearestDistanceM = campus.nearest?.meters ?? null;
  const fromBuildingId = campus.originId ?? (!gps ? currentBuildingId : undefined);

  const weather = await getCampusWalkWeather();

  let walkingMinutes = 10;
  let walkingMeters: number | null = null;
  let walkingSource: 'campus-network' | 'kakao' | 'campus-edge' | 'haversine' | 'default' = 'default';
  let campusEdgeMinutes: number | null = null;
  let campusEdgeRaw: number | null = null;
  let walkingApiStatus: WalkingEstimate['kakaoStatus'] | null = null;

  if (fromBuildingId) {
    campusEdgeRaw = campus.reference?.minutes ?? (campus.path ? null : await getCampusEdgeMinutes(fromBuildingId, nextClassBuildingId));
    if (typeof campusEdgeRaw === 'number') {
      campusEdgeMinutes = adjustCampusEdgeMinutes(campusEdgeRaw, weather);
    }
  }

  if (campus.minutes != null && campus.path) {
    walkingMeters = campus.path.meters;
    walkingMinutes = adjustCampusEdgeMinutes(campus.minutes, weather);
    if (walkingMeters > 0 && walkingMinutes === 0) {
      walkingMinutes = Math.max(0.01, Math.round(campus.minutes / weather.speedFactor * 100) / 100);
    }
    walkingSource = 'campus-network';
  } else if (typeof campusEdgeMinutes === 'number') {
    walkingMinutes = campusEdgeMinutes;
    walkingSource = 'campus-edge';
  } else if (hasGps && Number.isFinite(destLat) && Number.isFinite(destLng)) {
    const walk = await estimateWalkingMinutes(
      lat as number,
      lng as number,
      destLat,
      destLng,
      weather,
    );
    walkingMinutes = walk.walkingMinutes;
    walkingMeters = walk.walkingMeters;
    walkingSource = walk.source;
    walkingApiStatus = walk.kakaoStatus;

  }

  let travelMode: 'walk' | 'transit' = 'walk';
  let travelMinutes = walkingMinutes;
  let transitMinutes: number | null = null;
  let transitSource: 'kakao' | 'estimate' | null = null;

  if (
    walkingMinutes >= WALK_TO_TRANSIT_MIN &&
    hasGps &&
    Number.isFinite(destLat) &&
    Number.isFinite(destLng)
  ) {
    const transit = await estimateTransitMinutes(
      lat as number,
      lng as number,
      destLat,
      destLng,
      walkingMinutes,
      walkingMeters,
    );
    travelMode = 'transit';
    transitMinutes = transit.transitMinutes;
    transitSource = transit.source;
    travelMinutes = transit.transitMinutes;
  }

  const classStart = new Date(nextClassStartAt);
  const now = nowAt ? new Date(nowAt) : new Date();
  const minutesLeft = Number.isNaN(classStart.getTime())
    ? 0
    : (classStart.getTime() - now.getTime()) / (1000 * 60);

  const elev = lookupElevator(nextClassBuildingId, classStart);
  // 이미 목적 건물 안이면 도보 0 (GPS 노이즈로 7분+층8분=15분 나오는 것 방지)
  const sameBuilding = Boolean(
    (fromBuildingId && fromBuildingId === nextClassBuildingId)
    || (currentBuildingId && currentBuildingId === nextClassBuildingId),
  );
  if (sameBuilding) {
    travelMinutes = 0;
    walkingMinutes = 0;
    walkingMeters = 0;
    walkingSource = 'campus-edge';
  }
  const confirmedOrigin = campus.mode === 'direct' && currentBuildingId === fromBuildingId ? fromBuildingId : undefined;
  // 층 혼잡은 «지금»이 아니라 건물 도착·수업 시각 기준으로 (한산 금15에 월요 혼잡 안 섞임)
  const floorAt = Number.isNaN(classStart.getTime()) ? now : classStart;
  const floorTrip = classroomTrip(
    nextClassBuildingId,
    input.nextClassFloor,
    confirmedOrigin ?? (sameBuilding ? nextClassBuildingId : undefined),
    confirmedOrigin || sameBuilding ? input.currentFloor : undefined,
    floorAt,
    travelMinutes,
    profile,
  );
  const elevatorMinutes = floorTrip ? floorTrip.arrival?.minutes ?? 0 : elev.elevatorMinutes;
  const totalMinutes = Math.round((travelMinutes + (floorTrip?.departure?.minutes ?? 0) + elevatorMinutes) * 100) / 100;
  const targetLabel = floorTrip ? (floorTrip.floor == null ? '수업 건물' : '강의실 층') : '강의실';
  const isPeak = !floorTrip && elev.isPeak;

  const recommendArriveAt = Number.isNaN(classStart.getTime())
    ? null
    : new Date(classStart.getTime() - elevatorMinutes * 60 * 1000);
  const arriveLabel = recommendArriveAt ? formatHm(recommendArriveAt) : '--:--';

  const situation = pickSituation(minutesLeft, totalMinutes);
  const slack = minutesLeft - totalMinutes;
  const tip = buildTips({
    situation,
    buildingName: elev.buildingName || buildingName,
    arriveLabel,
    isPeak,
    targetLabel,
    totalMinutes,
    travelMode,
    slack,
    rainBand: weather.rainBand,
  });

  let latenessRisk = 10;
  if (situation === 'LATE' || situation === 'CRITICAL') latenessRisk = 100;
  else if (situation === 'URGENT') latenessRisk = 90;
  else if (situation === 'HURRY') latenessRisk = 50;
  else if (situation === 'STEADY') latenessRisk = 25;
  else latenessRisk = 10;

  const latenessLevel =
    latenessRisk >= 90 ? 'DANGER' : latenessRisk >= 50 ? 'WARNING' : 'SAFE';

  const facilityBuildingId = fromBuildingId || nextClassBuildingId;
  const facilities = await unwrap(
    supabase.from('Facility').select('*').eq('buildingId', facilityBuildingId).limit(3),
  );

  const buildingFallback = campus.nearest && (walkingSource === 'campus-network' || walkingSource === 'campus-edge');
  const fromPhrase = buildingFallback ? `${campus.nearest.name} 기준으로` : hasGps ? '현재 위치에서' : '근처에서';
  const travelLabel =
    travelMode === 'transit'
      ? `${fromPhrase} 대중교통 포함 ${targetLabel}까지 약 ${totalMinutes}분`
      : `${fromPhrase} ${targetLabel}까지 약 ${totalMinutes}분`;

  return {
    walkingMinutes,
    walkingMeters,
    walkingSource,
    walkingPersonalized: campus.personalized,
    buildingFallback: buildingFallback ? campus.nearest : null,
    walkingApiStatus,
    travelMode,
    travelMinutes,
    transitMinutes,
    transitSource,
    campusEdgeMinutes,
    campusEdgeRawMinutes: campusEdgeRaw,
    walkSpeedMPerMin: weather.speedMPerMin,
    walkSpeedFactor: weather.speedFactor,
    weather: {
      rainBand: weather.rainBand,
      precipitationMmH: weather.precipitationMmH,
      weatherCode: weather.weatherCode,
      source: weather.source,
    },
    elevatorMinutes,
    floorTrip,
    estimatedArrivalAt: new Date(now.getTime() + totalMinutes * 60000).toISOString(),
    elevatorPeak: isPeak,
    estimatedTraffic: elev.estimatedTraffic,
    totalMinutes,
    minutesLeft: Math.round(minutesLeft),
    slackMinutes: Math.round(slack),
    recommendArriveAt: recommendArriveAt?.toISOString() ?? null,
    recommendArriveLabel: arriveLabel,
    situation,
    tipHighlight: tip.highlight,
    tipSub: tip.sub,
    walkLabel: travelLabel,
    travelLabel,
    latenessRisk,
    latenessLevel,
    recommendedFacilities: facilities || [],
    message: tip.sub,
    fromBuildingId: fromBuildingId || null,
    nearestDistanceM,
    destinationBuildingName: buildingName,
  };
};
