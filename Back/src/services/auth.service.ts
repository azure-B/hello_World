import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import supabase, { unwrap } from '../config/supabase';
import { AppError } from '../utils/app-error';

import { JWT_SECRET } from '../config/jwt';

function withoutPassword<T extends { passwordHash?: string }>(user: T) {
  const { passwordHash, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

function createSessionToken(id: string) {
  return jwt.sign({ id }, JWT_SECRET, { expiresIn: '1d' });
}

export const register = async (data: any) => {
  const { studentId, password, name, department, grade } = data;

  const existing = await unwrap(
    supabase.from('User').select('id').eq('studentId', studentId).maybeSingle()
  );
  if (existing) {
    throw new AppError('이미 가입된 학번입니다.', 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await unwrap(
    supabase
      .from('User')
      .insert({
        id: randomUUID(),
        studentId,
        passwordHash,
        name: name || studentId,
        department: department || '미설정',
        grade: Number(grade) || 1,
      })
      .select()
      .single()
  );

  return withoutPassword(user);
};

export const login = async (data: any) => {
  const { studentId, password } = data;

  const user = await unwrap(
    supabase.from('User').select('*').eq('studentId', studentId).maybeSingle()
  );
  if (!user) {
    throw new AppError('학번 또는 비밀번호가 올바르지 않습니다.', 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('학번 또는 비밀번호가 올바르지 않습니다.', 401);
  }

  return { user: withoutPassword(user), token: createSessionToken(user.id) };
};

export const getLocalDemoUser = async () => {
  const studentId = process.env.LOCAL_DEMO_STUDENT_ID?.trim();
  if (!studentId) return null;
  return await unwrap(
    supabase.from('User').select('id, studentId, name, department, grade')
      .eq('studentId', studentId).maybeSingle()
  );
};

export const loginLocalDemoUser = async () => {
  const user = await getLocalDemoUser();
  if (!user) throw new AppError('추가 데모 계정이 설정되어 있지 않습니다.', 404);
  return { user, token: createSessionToken(user.id) };
};

export const getMe = async (userId: string) => {
  const user = await unwrap(
    supabase.from('User').select('*').eq('id', userId).maybeSingle()
  );
  if (!user) throw new AppError('User not found', 404);
  return withoutPassword(user);
};
