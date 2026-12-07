import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '../db/schema.js'

export function connectDatabase(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5_000 })
  pool.on('error', (error) => console.error('PostgreSQL 閒置連線錯誤', error.message))
  return { pool, db: drizzle(pool, { schema }) }
}

export type Database = ReturnType<typeof connectDatabase>['db']
