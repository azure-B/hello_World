import { randomBytes } from 'node:crypto';

// Local runs without a configured key keep tokens valid for this server process.
export const JWT_SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex');
