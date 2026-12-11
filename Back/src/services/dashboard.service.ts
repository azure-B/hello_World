import supabase, { unwrap } from '../config/supabase';
import * as taskService from './task.service';

function parseTitle(title = '') {
  const room = title.match(/\(([^)]+)\)\s*$/)?.[1] || '';
  const name = title.replace(/\s*\([^)]*\)\s*$/, '').trim() || title;
  return { name, room };
}

/** DB naive KST / Z / +09 → 서울 벽시계 시·분·요일 */
function kstWall(raw: string) {
  const s = String(raw || '').trim();
  const hasTz = /Z$/i.test(s) || /[+-]\d{2}:\d{2}$/.test(s);
  if (hasTz) {
    const instant = new Date(s);
    if (Number.isNaN(instant.getTime())) return null;
    const kst = new Date(instant.getTime() + 9 * 60 * 60 * 1000);
    return { hours: kst.getUTCHours(), minutes: kst.getUTCMinutes(), dow: kst.getUTCDay() };
  }
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/);
  if (!m) return null;
  const local = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  return { hours: Number(m[4]), minutes: Number(m[5]), dow: local.getDay() };
}

/** CLASS는 요일·시각 템플릿으로 오늘에 투영. 그 외는 오늘 날짜만. */
function projectOntoToday(schedules: any[] = [], buildingMap: Record<string, string> = {}) {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const dow = day.getDay();
  const dayKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

  const projected: any[] = [];
  for (const item of schedules) {
    if (!item?.startAt || item.type === 'ONLINE_CLASS') continue;
    const startSrc = new Date(item.startAt);
    const endSrc = new Date(item.endAt || item.startAt);
    if (Number.isNaN(startSrc.getTime())) continue;

    if (item.type === 'CLASS' || item.type === 'WEEKLY' || !item.type) {
      const wall = kstWall(item.startAt);
      const wallEnd = kstWall(item.endAt || item.startAt);
      const srcDow = wall ? wall.dow : startSrc.getDay();
      if (srcDow !== dow) continue;
      const sh = wall ? wall.hours : startSrc.getHours();
      const sm = wall ? wall.minutes : startSrc.getMinutes();
      const eh = wallEnd ? wallEnd.hours : endSrc.getHours();
      const em = wallEnd ? wallEnd.minutes : endSrc.getMinutes();
      const startAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm, 0, 0);
      let endAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em, 0, 0);
      if (endAt <= startAt) endAt = new Date(endAt.getTime() + 60 * 60 * 1000);
      const { name, room } = parseTitle(item.title);
      projected.push({
        ...item,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        displayTitle: name,
        room,
        buildingName: buildingMap[item.buildingId] || null,
      });
      continue;
    }

    const srcKey = `${startSrc.getFullYear()}-${String(startSrc.getMonth() + 1).padStart(2, '0')}-${String(startSrc.getDate()).padStart(2, '0')}`;
    if (srcKey === dayKey) {
      const { name, room } = parseTitle(item.title);
      projected.push({
        ...item,
        displayTitle: name || item.title,
        room,
        buildingName: buildingMap[item.buildingId] || null,
      });
    }
  }

  return projected.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

export const getDashboardData = async (userId: string) => {
  const user = await unwrap(
    supabase.from('User').select('name, studentId, department, grade').eq('id', userId).maybeSingle()
  );

  // 홈 UI는 공지 미표시 — Notice 전체/목록을 대시보드에서 끌어오지 않음
  const [allSchedules, buildings, priorityTasks] = await Promise.all([
    unwrap(
      supabase
        .from('Schedule')
        .select('id, userId, type, title, startAt, endAt, buildingId')
        .eq('userId', userId)
        .order('startAt', { ascending: true }),
    ),
    unwrap(supabase.from('Building').select('id, name')),
    taskService.getPrioritizedTasks(userId),
  ]);

  const buildingMap = Object.fromEntries((buildings || []).map((b: { id: string; name: string }) => [b.id, b.name]));
  const todaySchedules = projectOntoToday(allSchedules || [], buildingMap);
  const now = new Date();
  const nextClass = todaySchedules.find((s) => new Date(s.endAt) > now) || todaySchedules[0] || null;

  return {
    greeting: {
      userName: user?.name || '이승빈',
      studentId: user?.studentId || null,
      department: user?.department || null,
      grade: user?.grade || null,
      date: new Date().toISOString().split('T')[0],
      classCount: todaySchedules.length,
    },
    todaySchedules,
    todayTasks: priorityTasks,
    nextClass,
    recommendedNotices: [],
    recentSummaries: [],
    freeTimeRecommendation: {},
  };
};
