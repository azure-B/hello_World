import { Request, Response, NextFunction } from 'express';
import * as authService from '../services/auth.service';
import { AppError } from '../utils/app-error';

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const loopbackAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function allowsLocalDemo(req: Request) {
  if (
    process.env.NODE_ENV === 'production' ||
    !req.socket.remoteAddress || !loopbackAddresses.has(req.socket.remoteAddress) ||
    !loopbackHosts.has(req.hostname)
  ) return false;

  const origin = req.get('Origin');
  if (!origin) return true;
  try {
    return loopbackHosts.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

export const getLocalDemoAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = allowsLocalDemo(req) ? await authService.getLocalDemoUser() : null;
    res.json({ success: true, data: user && { studentId: user.studentId, name: user.name } });
  } catch (error) { next(error); }
};

export const loginLocalDemoAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!allowsLocalDemo(req)) throw new AppError('추가 데모 계정을 사용할 수 없습니다.', 404);
    const data = await authService.loginLocalDemoUser();
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await authService.register(req.body);
    res.status(201).json({ success: true, data: user });
  } catch (error) { next(error); }
};

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await authService.login(req.body);
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

export const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.id;
    const user = await authService.getMe(userId);
    res.json({ success: true, data: user });
  } catch (error) { next(error); }
};
