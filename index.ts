import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
let pool: Pool | undefined;
export function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL)
      throw new Error('DATABASE_URL is not configured. Link PostgreSQL and run npm run db:seed.');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
    });
  }
  return pool;
}
export function db() {
  return drizzle(getPool(), { schema, casing: 'snake_case' });
}
