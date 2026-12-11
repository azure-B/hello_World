import { z } from 'zod';

/** UTC Z · +09:00 · KST naive 벽시계 모두 허용 (구 Render zod datetime(Z만) 대비) */
const scheduleDateTime = z
  .string()
  .refine(
    (value) => {
      const s = String(value || '').trim()
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(s)) return true
      return !Number.isNaN(new Date(s).getTime())
    },
    { message: '올바른 ISO 날짜 형식이어야 합니다.' },
  );

export const createScheduleSchema = z.object({
  title: z.string().min(1, '일정 제목은 1자 이상이어야 합니다.').max(100, '일정 제목은 100자 이하이어야 합니다.'),
  type: z.string().default('CLASS'),
  startAt: scheduleDateTime,
  endAt: scheduleDateTime,
  buildingId: z.string().optional().nullable(),
}).refine((data) => {
  const start = new Date(data.startAt.includes('T') && !/[zZ]|[+-]\d{2}/.test(data.startAt)
    ? `${data.startAt}+09:00` : data.startAt)
  const end = new Date(data.endAt.includes('T') && !/[zZ]|[+-]\d{2}/.test(data.endAt)
    ? `${data.endAt}+09:00` : data.endAt)
  return start.getTime() <= end.getTime()
}, {
  message: '종료 일시는 시작 일시 이후여야 합니다.',
  path: ['endAt'],
});

export const updateScheduleSchema = z.object({
  title: z.string().min(1, '일정 제목은 1자 이상이어야 합니다.').max(100, '일정 제목은 100자 이하이어야 합니다.').optional(),
  type: z.string().optional(),
  startAt: scheduleDateTime.optional(),
  endAt: scheduleDateTime.optional(),
  buildingId: z.string().optional().nullable(),
}).refine((data) => {
  if (data.startAt && data.endAt) {
    return new Date(data.startAt) <= new Date(data.endAt);
  }
  return true;
}, {
  message: '종료 일시는 시작 일시 이후여야 합니다.',
  path: ['endAt'],
});

export const getSchedulesQuerySchema = z.object({
  from: scheduleDateTime.optional(),
  to: scheduleDateTime.optional(),
});
