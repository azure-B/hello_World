import { Request, Response, NextFunction } from 'express'
import * as mlObs from '../services/mlObs.service'
import { compareMovementAuc } from '../utils/ml-auc-compare'

export const getStatus = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await mlObs.getStoreStatus()
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
}

export const postMovement = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user?.id
    const body = { ...req.body }
    if (body.user_id == null && userId) body.user_id = userId
    const data = await mlObs.createMovement(body)
    res.status(201).json({ success: true, data })
  } catch (error) {
    next(error)
  }
}

export const getMovements = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Number(req.query.limit) || 20
    const data = await mlObs.listMovements(limit)
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
}

export const postMeal = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user?.id
    const body = { ...req.body }
    if (body.user_id == null && userId) body.user_id = userId
    const data = await mlObs.createMeal(body)
    res.status(201).json({ success: true, data })
  } catch (error) {
    next(error)
  }
}

export const getMeals = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Number(req.query.limit) || 20
    const data = await mlObs.listMeals(limit)
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
}

export const getAucCompare = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000)
    const slowMin = Number(req.query.slowMin) || 5
    let rows: Awaited<ReturnType<typeof mlObs.listMovements>>['rows'] = []
    let store: string | null = null
    try {
      const listed = await mlObs.listMovements(limit)
      rows = listed.rows || []
      store = listed.store
    } catch {
      rows = []
    }
    const comparison = compareMovementAuc(rows, slowMin)
    res.set('Cache-Control', 'private, no-store')
    res.json({
      success: true,
      data: {
        store,
        logCount: rows.length,
        ...comparison,
      },
    })
  } catch (error) {
    next(error)
  }
}
