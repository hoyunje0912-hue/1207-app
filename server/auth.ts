import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { and, eq, gt, lt } from 'drizzle-orm'
import type { Request, Response } from 'express'
import { session, users } from '../db/schema.js'
import type { Database } from './database.js'

const derive = promisify(scrypt)
const ttl = 30 * 24 * 60 * 60 * 1000

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const hash = await derive(password, salt, 64) as Buffer
  return `scrypt:${salt}:${hash.toString('hex')}`
}

export async function verifyPassword(password: string, encoded?: string) {
  const [, salt, expected] = (encoded || '').split(':')
  const candidate = await derive(password, salt || 'invalid-account-no-salt', 64) as Buffer
  const digest = expected ? Buffer.from(expected, 'hex') : Buffer.alloc(64)
  return timingSafeEqual(candidate, digest) && Boolean(expected)
}

function cookieName(secure: boolean) {
  return secure ? '__Host-hakkago' : 'hakkago'
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function readToken(req: Request, secure: boolean) {
  const prefix = `${cookieName(secure)}=`
  const token = req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length)
  return token && /^[a-f0-9]{64}$/.test(token) ? tokenHash(token) : undefined
}

const options = (secure: boolean) => ({ httpOnly: true, secure, sameSite: 'lax' as const, path: '/' })
const publicColumns = { id: users.id, name: users.name, role: users.role, dialectId: users.dialectId, email: users.email }

export async function getSession(db: Database, req: Request, secure: boolean) {
  const hash = readToken(req, secure)
  if (!hash) return null
  const [user] = await db.select(publicColumns).from(session).innerJoin(users, eq(users.id, session.userId))
    .where(and(eq(session.tokenHash, hash), gt(session.expiresAt, new Date())))
  return user ?? null
}
export type Account = NonNullable<Awaited<ReturnType<typeof getSession>>>

export async function openSession(db: Database, req: Request, res: Response, userId: string, secure: boolean) {
  const token = randomBytes(32).toString('hex')
  const old = readToken(req, secure)
  await db.transaction(async (tx) => {
    if (old) await tx.delete(session).where(eq(session.tokenHash, old))
    await tx.delete(session).where(lt(session.expiresAt, new Date()))
    await tx.insert(session).values({ tokenHash: tokenHash(token), userId, expiresAt: new Date(Date.now() + ttl) })
  })
  res.cookie(cookieName(secure), token, { ...options(secure), maxAge: ttl })
}

export async function closeSession(db: Database, req: Request, res: Response, secure: boolean) {
  const hash = readToken(req, secure)
  if (hash) await db.delete(session).where(eq(session.tokenHash, hash))
  res.clearCookie(cookieName(secure), options(secure))
}
