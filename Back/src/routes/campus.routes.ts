import { Router } from 'express';
import { z } from 'zod';
import { campusWalk, walkNetwork, type Point } from '../utils/campus-walk-network';
import * as campusService from '../services/campus.service';
import { validate } from '../middlewares/validate.middleware';
import { authenticatedUserId } from '../middlewares/auth.middleware';
import { campusPersonalization } from '../utils/campus-personalization';
import {
  routeLatenessSchema,
  cafeteriaQuerySchema,
  facilityQuerySchema,
  classroomQuerySchema,
} from '../validations/campus.validation';
import {
  getBuildings,
  getFacilities,
  getCafeteriaMenu,
  getClassrooms,
  getRouteAndLateness,
} from '../controllers/campus.controller';

const router = Router();

// 건물 목록 조회
router.get('/buildings', getBuildings as any);

router.get('/walk-map', (_req, res) => { res.json({ success: true, data: walkNetwork }); });
const walkQuery = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  destination: z.string().min(1),
  originId: z.string().min(1).optional(),
}).refine(({ lat, lng, originId }) => (lat != null && lng != null) ||
  (lat == null && lng == null && !!originId), { message: '출발 건물이나 위도·경도를 입력하세요.' });
router.post('/walk-map/route', validate({ body: walkQuery }), async (req, res) => {
  const { lat, lng, destination, originId } = req.body;
  const buildings = new Map<string, Parameters<typeof campusWalk>[0][number]>(walkNetwork.buildings.map(({ id, name, center: [x, y] }) =>
    [id, { id, name, x, y }] as const,
  ));
  const registered = await campusService.getBuildings().catch(() => null);
  for (const building of registered ?? []) {
    const mapped = buildings.get(building.id);
    buildings.set(building.id, {
      id: building.id,
      name: building.name,
      x: building.x ?? mapped?.x ?? null,
      y: building.y ?? mapped?.y ?? null,
    });
  }
  const dining = walkNetwork.mapLayout.facilities.find(({ id, kind }) => id === destination && kind === 'restaurant');
  const target = dining?.buildingId ?? destination;
  const gps: Point | undefined = lat != null && lng != null ? [lat, lng] : undefined;
  if (!buildings.has(target) || (!gps && !buildings.has(originId))) {
    res.status(404).json({ success: false, message: '출발지 또는 목적지를 찾을 수 없습니다.' });
    return;
  }
  const profile = campusPersonalization(authenticatedUserId(req));
  res.json({ success: true, data: campusWalk([...buildings.values()], target, gps, originId, profile) });
});

// 강의실 조회 (?buildingId=xxx)
router.get('/classrooms', validate({ query: classroomQuerySchema }), getClassrooms as any);

// 시설 조회 (?type=카페)
router.get('/facilities', validate({ query: facilityQuerySchema }), getFacilities as any);

// 학식 메뉴 조회 (?date=2026-10-04)
router.get('/cafeteria', validate({ query: cafeteriaQuerySchema }), getCafeteriaMenu as any);

// 동선 계산 및 지각 위험도 → 조장님 모듈 연동
// POST body: { currentBuildingId, nextClassBuildingId, nextClassStartAt }
router.post('/route/lateness', validate({ body: routeLatenessSchema }), getRouteAndLateness as any);

export default router;
