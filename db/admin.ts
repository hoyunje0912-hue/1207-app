import 'dotenv/config'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { users } from './schema.js'
import { connectDatabase } from '../server/database.js'

if (!process.env.DATABASE_URL) throw new Error('請設定 DATABASE_URL')
const email = z.email().parse(process.argv[2]?.trim().toLowerCase())
const { pool, db } = connectDatabase(process.env.DATABASE_URL)
try {
  const [user] = await db.update(users).set({ role: 'admin' }).where(eq(users.email, email)).returning({ email: users.email })
  if (!user) throw new Error('請先註冊此帳號')
  console.log(`已授予 ${user.email} 教材管理權限`)
} finally {
  await pool.end()
}
