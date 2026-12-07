import 'dotenv/config'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import { connectDatabase } from '../server/database.js'

if (!process.env.DATABASE_URL) throw new Error('請設定 DATABASE_URL')
const { pool } = connectDatabase(process.env.DATABASE_URL)
try {
  const client = await pool.connect()
  try {
    // 在同一條連線鎖住 Migration，避免兩次部署同時建立同一張表。
    await client.query('select pg_advisory_lock(64108201)')
    try {
      await migrate(drizzle(client), { migrationsFolder: './drizzle' })
    } finally {
      await client.query('select pg_advisory_unlock(64108201)')
    }
  } finally {
    client.release()
  }
  console.log('Migration 完成')
} finally {
  await pool.end()
}
