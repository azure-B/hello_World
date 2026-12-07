import { z } from 'zod'

const floorNumber = z.number().int().min(-99).max(99).refine((n) => n !== 0).nullable().optional()

export const createMovementSchema = z
  .object({
    user_id: z.string().min(1).nullable().optional(),
    origin_building_id: z.string().min(1).nullable().optional(),
    dest_building_id: z.string().min(1),
    origin_floor: floorNumber,
    dest_floor: floorNumber,
    started_at: z.string().datetime(),
    arrived_at: z.string().datetime(),
    duration_min: z.number().min(0).max(24 * 60).optional(),
    weekday: z.number().int().min(0).max(6).optional(),
    slot_hour: z.number().int().min(0).max(23).optional(),
    weather: z.string().max(40).nullable().optional(),
    source: z.enum(['gps', 'manual', 'demo']).optional(),
  })
  .superRefine((body, ctx) => {
    if (new Date(body.arrived_at).getTime() < new Date(body.started_at).getTime()) {
      ctx.addIssue({
        code: 'custom',
        message: 'arrived_at은 started_at 이후여야 합니다.',
        path: ['arrived_at'],
      })
    }
  })

export const createMealSchema = z.object({
  user_id: z.string().min(1).nullable().optional(),
  place_id: z.string().min(1),
  waited_min: z.number().min(0).max(180).nullable().optional(),
  ate_min: z.number().min(0).max(180).nullable().optional(),
  total_min: z.number().min(0).max(360).nullable().optional(),
  arrived_at_hour: z.number().int().min(0).max(23).nullable().optional(),
  weekday: z.number().int().min(0).max(6).nullable().optional(),
  gap_min: z.number().min(0).max(24 * 60).nullable().optional(),
})

export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
})
