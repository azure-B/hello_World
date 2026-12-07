import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import authRoutes from './routes/auth.routes';
import scheduleRoutes from './routes/schedules.routes';
import taskRoutes from './routes/tasks.routes';
import dashboardRoutes from './routes/dashboard.routes';
import campusRoutes from './routes/campus.routes';
import chatRoutes from './routes/chat.routes';
import courseRoutes from './routes/courses.routes';
import mlObsRoutes from './routes/mlObs.routes';
import { errorHandler } from './middlewares/error.middleware';

/**
 * 추출 범위:
 * - 캠퍼스 이동 시간 (campus/route/lateness)
 * - 일정·과제 추천 / 공강 추천 (schedules, tasks, dashboard, chat gap)
 * - 백석AI 비서 (chat)
 * - 이동/식사 실측 로그 (ml)
 */
const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', env: process.env.NODE_ENV || 'development' });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/v1/schedules', scheduleRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/v1/tasks', taskRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/v1/campus', campusRoutes);
app.use('/api/campus', campusRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/v1/ml', mlObsRoutes);
app.use('/api/ml', mlObsRoutes);
app.use('/api/v1/chat', chatRoutes);
app.use('/api/chat', chatRoutes);

app.use(errorHandler as any);

export default app;
