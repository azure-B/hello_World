import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/app-error';

import { JWT_SECRET } from '../config/jwt';

function bearerToken(req: Request) {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.split(' ')[1] : undefined;
}

export function authenticatedUserId(req: Request) {
  const token = bearerToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return typeof payload === 'object' && typeof payload.id === 'string' ? payload.id : null;
  } catch {
    return null;
  }
}

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const token = bearerToken(req);
  if (!token) {
    return next(new AppError('No token provided', 401));
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    (req as any).user = decoded;
    next();
  } catch (error) {
    next(new AppError('Invalid or expired token', 401));
  }
};
