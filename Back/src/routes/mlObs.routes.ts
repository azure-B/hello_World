import { Router } from 'express'
import { validate } from '../middlewares/validate.middleware'
import { optionalAuthenticate } from '../middlewares/optional-auth.middleware'
import { authenticatedUserId } from '../middlewares/auth.middleware'
import { campusPersonalization } from '../utils/campus-personalization'
import {
  createMealSchema,
  createMovementSchema,
  listQuerySchema,
} from '../validations/mlObs.validation'
import {
  getAucCompare,
  getMeals,
  getMovements,
  getStatus,
  postMeal,
  postMovement,
} from '../controllers/mlObs.controller'

const router = Router()

router.get('/personalization', (req, res) => {
  const profile = campusPersonalization(authenticatedUserId(req))
  res.set('Cache-Control', 'private, no-store')
  res.json({ success: true, data: profile ? { mealMinutes: profile.mealMinutes } : null })
})

router.get('/auc-compare', getAucCompare as any)

if (process.env.NODE_ENV !== 'production' && process.env.ML_OBS_STORE === 'local') {
  router.get('/status', getStatus as any)

  router.post(
    '/movements',
    optionalAuthenticate as any,
    validate({ body: createMovementSchema }),
    postMovement as any,
  )
  router.get(
    '/movements',
    validate({ query: listQuerySchema }),
    getMovements as any,
  )

  router.post(
    '/meals',
    optionalAuthenticate as any,
    validate({ body: createMealSchema }),
    postMeal as any,
  )
  router.get(
    '/meals',
    validate({ query: listQuerySchema }),
    getMeals as any,
  )
}

export default router
