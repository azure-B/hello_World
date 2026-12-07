import { Router } from 'express';
import { register, login, getMe, getLocalDemoAccount, loginLocalDemoAccount } from '../controllers/auth.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();
router.post('/register', register as any);
router.post('/login', login as any);
router.get('/me', authenticate as any, getMe as any);
router.get('/local-demo-account', getLocalDemoAccount as any);
router.post('/local-demo-account', loginLocalDemoAccount as any);

export default router;
