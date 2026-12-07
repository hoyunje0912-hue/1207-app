import { and, asc, desc, eq, sql } from 'drizzle-orm'
import express, { type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import {
  dialect, lesson, lessonActivity, lessonProgress, quizAttempt, scenario, speechAttempt, users, vocabDialect, vocabProgress,
} from '../db/schema.js'
import { activityDays, dailyActivity } from './progress.js'
import { dayKey, getStreak } from '../src/time.js'
import { closeSession, getSession, hashPassword, openSession, verifyPassword, type Account } from './auth.js'
import type { Database } from './database.js'
import { lessons, practice, publicForm, publicItem, vocabulary } from './content.js'
import { withoutScore, type SpeechAdapter } from './speech.js'
import { adminRoutes } from './admin.js'

import { HttpError, id } from './http.js'

const accent = z.enum(['sixian', 'hailu'])
const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
const term = z.string().trim().min(1).max(40)
const login = z.object({ email, password: z.string().min(1).max(128) })
const register = login.extend({ password: z.string().min(10).max(128), name: term, dialectId: accent.default('sixian') })
const filters = z.object({ q: z.string().trim().max(100).optional(), scenario: id.optional(), dialect: accent.default('sixian') })

const quizBody = z.object({ itemId: id, dialectId: accent, answer: z.string().min(1).max(120) })
export const speechBody = z.object({
  itemId: id, dialectId: accent, durationMs: z.number().int().min(350).max(35_000),
  audioBase64: z.string().max(5_600_000).regex(/^[A-Za-z0-9+/]+={0,2}$/).refine((s) => s.length % 4 === 0).optional(),
  mimeType: z.string().regex(/^(audio\/(webm|ogg|mp4|aac|wav|mpeg|x-m4a))(;\s*codecs=[a-zA-Z0-9., "-]+)?$/).optional(),
}).refine((input) => Boolean(input.audioBase64) === Boolean(input.mimeType), '音訊和格式必須一併提供')

export async function requireAccount(db: Database, req: Request, secure: boolean): Promise<Account> {
  const user = await getSession(db, req, secure)
  if (!user) throw new HttpError(401, '請先登入')
  return user
}

export function apiRouter(db: Database, adapter: SpeechAdapter, secure: boolean, origin?: string) {
  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    const from = req.get('origin')
    if (req.get('sec-fetch-site') === 'cross-site' || (from && (
      origin ? from !== origin : URL.canParse(from) === false || new URL(from).host !== req.get('host')
    ))) return next(new HttpError(403, '請從本網站操作'))
    if (!req.is('application/json')) return next(new HttpError(415, '請使用 JSON 格式'))
    next()
  })
  const json = express.json({ limit: '64kb' })
  const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 35, standardHeaders: 'draft-8',
    legacyHeaders: false, message: { error: '操作過於頻繁，請稍後再試' } })
  const speechLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: 'draft-8',
    legacyHeaders: false, message: { error: '錄音練習過於頻繁，請稍後再試' } })

  api.get('/health', async (_req, res) => {
    try {
      await db.execute(sql`select 1 from dialect limit 1`)
      res.json({ status: 'ok' })
    } catch {
      res.status(503).json({ status: 'unavailable' })
    }
  })
  api.get('/settings', (_req, res) => res.json({ speechEnabled: adapter.enabled }))
  api.get('/dialects', async (_req, res) => res.json(await db.select().from(dialect).orderBy(desc(dialect.id))))
  api.get('/scenarios', async (_req, res) => res.json(await db.select().from(scenario).orderBy(asc(scenario.position))))
  api.get('/lessons', async (req, res) => {
    const query = filters.parse(req.query)
    const data = await lessons(db, { scenarioId: query.scenario })
    res.json(data.map(({ media: _media, ...entry }) => entry))
  })
  api.get('/lessons/:id', async (req, res) => {
    const lessonId = id.parse(req.params.id)
    const { dialect: dialectId } = filters.parse(req.query)
    const [entry] = await lessons(db, { id: lessonId })
    if (!entry) throw new HttpError(404, '找不到這堂課')
    const [words, items] = await Promise.all([vocabulary(db, dialectId, { lessonId }), practice(db, dialectId, { lessonId })])
    res.json({
      ...entry, media: entry.reviewStatus === 'verified' ? entry.media.filter((media) => media.dialectId === dialectId) : [],
      words: words.map((word) => ({ ...word, form: publicForm(word.form) })),
      items: items.map(publicItem),
    })
  })
  api.get('/vocabulary', async (req, res) => {
    const { dialect: dialectId, ...query } = filters.parse(req.query)
    res.json((await vocabulary(db, dialectId, query)).map((word) => ({ ...word, form: publicForm(word.form) })))
  })
  api.get('/vocabulary/:id', async (req, res) => {
    const wordId = id.parse(req.params.id)
    const { dialect: dialectId } = filters.parse(req.query)
    const [word] = await vocabulary(db, dialectId, { id: wordId })
    if (!word) throw new HttpError(404, '這個詞彙暫無此腔調的資料')
    res.json({ ...word, form: publicForm(word.form) })
  })
  api.get('/me', async (req, res) => res.json({ user: await getSession(db, req, secure) }))
  api.patch('/me', json, async (req, res) => {
    const user = await requireAccount(db, req, secure)
    const input = z.object({ name: term.optional(), dialectId: accent.optional() })
      .refine((value) => Boolean(value.name || value.dialectId)).parse(req.body)
    await db.update(users).set(input).where(eq(users.id, user.id))
    res.json({ user: { ...user, ...input } })
  })
  api.post('/auth/register', loginLimit, json, async (req, res) => {
    const { password, ...input } = register.parse(req.body)
    const [entry] = await db.insert(users).values({ ...input, passwordHash: await hashPassword(password) })
      .onConflictDoNothing({ target: users.email }).returning({
        id: users.id, email: users.email, role: users.role, name: users.name, dialectId: users.dialectId,
      })
    if (!entry) throw new HttpError(409, '這個電子郵件已註冊')
    await openSession(db, req, res, entry.id, secure)
    res.status(201).json({ user: entry })
  })
  api.post('/auth/login', loginLimit, json, async (req, res) => {
    const input = login.parse(req.body)
    const [entry] = await db.select().from(users).where(eq(users.email, input.email))
    if (!await verifyPassword(input.password, entry?.passwordHash)) throw new HttpError(401, '電子郵件或密碼錯誤')
    const { passwordHash: _passwordHash, createdAt: _createdAt, ...user } = entry
    await openSession(db, req, res, user.id, secure)
    res.json({ user })
  })
  api.post('/auth/logout', json, async (req, res) => {
    await closeSession(db, req, res, secure)
    res.json({ ok: true })
  })

  api.get('/practice/daily', async (req, res) => {
    const { dialect: dialectId } = filters.parse(req.query)
    const day = dayKey()
    const index = Math.floor(Date.parse(day) / 86_400_000)
    const all = await practice(db, dialectId, { quiz: true })
    const vocabQuestions = all.filter(({ item }) => item.kind === 'vocabulary')
    const listeningQuestions = all.filter(({ item }) => item.kind === 'listening')
    const rotate = <T,>(items: T[], count: number) => Array.from({ length: Math.min(count, items.length) },
      (_, i) => items[(index + i) % items.length])
    res.json({ day, items: [...rotate(vocabQuestions, 2), ...rotate(listeningQuestions, 1)].map(publicItem) })
  })
  api.post('/practice/quiz-attempts', json, async (req, res) => {
    const input = quizBody.parse(req.body)
    const [entry] = await practice(db, input.dialectId, { id: input.itemId, quiz: true })
    if (!entry) throw new HttpError(404, '找不到這道題目')
    if (!entry.item.options.includes(input.answer)) throw new HttpError(400, '請選擇有效的選項')
    const correct = entry.item.answer === input.answer
    const user = await getSession(db, req, secure)
    if (user) await db.insert(quizAttempt).values({
      userId: user.id, practiceItemId: input.itemId, dialectId: input.dialectId, answer: input.answer, correct,
    })
    res.json({ correct, answer: entry.item.answer, explanation: entry.item.explanation, saved: !!user })
  })
  api.post('/practice/speech-evaluate', speechLimit, express.json({ limit: '6mb' }), async (req, res) => {
    const input = speechBody.parse(req.body)
    const [entry] = await practice(db, input.dialectId, { id: input.itemId })
    if (!entry || entry.item.kind !== 'speech') throw new HttpError(404, '找不到這項口說練習')
    const user = await getSession(db, req, secure)
    const result = adapter.enabled && input.audioBase64 && input.mimeType && entry.form.reviewStatus === 'verified'
      ? await adapter.evaluate({ ...input, audioBase64: input.audioBase64, mimeType: input.mimeType, reference: entry.form.term })
      : withoutScore('recorded', '已完成錄音。你可以重聽並對照示範發音。')
    if (user) await db.insert(speechAttempt).values({
      ...result, userId: user.id, practiceItemId: input.itemId, dialectId: input.dialectId, durationMs: input.durationMs,
    })
    res.json({ ...result, saved: !!user })
  })

  api.get('/progress', async (req, res) => {
    const user = await requireAccount(db, req, secure)
    const today = dayKey()
    const [completed, favorites, speech, quiz, days, daily] = await Promise.all([
      db.select({ lessonId: lesson.id, title: lesson.title, completedAt: lessonProgress.completedAt })
        .from(lessonProgress).innerJoin(lesson, eq(lesson.id, lessonProgress.lessonId))
        .where(eq(lessonProgress.userId, user.id)).orderBy(desc(lessonProgress.completedAt)),
      db.select({ vocabId: vocabProgress.vocabId, dialectId: vocabProgress.dialectId, term: vocabDialect.term })
        .from(vocabProgress).innerJoin(vocabDialect, and(eq(vocabDialect.vocabId, vocabProgress.vocabId),
          eq(vocabDialect.dialectId, vocabProgress.dialectId)))
        .where(and(eq(vocabProgress.userId, user.id), eq(vocabProgress.favorite, true))).orderBy(desc(vocabProgress.updatedAt)),
      db.select({ id: speechAttempt.id, itemId: speechAttempt.practiceItemId, dialectId: speechAttempt.dialectId,
        durationMs: speechAttempt.durationMs, status: speechAttempt.status, score: speechAttempt.score, createdAt: speechAttempt.createdAt })
        .from(speechAttempt).where(eq(speechAttempt.userId, user.id)).orderBy(desc(speechAttempt.createdAt)).limit(50),
      db.select({ id: quizAttempt.id, itemId: quizAttempt.practiceItemId, dialectId: quizAttempt.dialectId,
        correct: quizAttempt.correct, createdAt: quizAttempt.createdAt })
        .from(quizAttempt).where(eq(quizAttempt.userId, user.id)).orderBy(desc(quizAttempt.createdAt)).limit(50),
      activityDays(db, user.id), dailyActivity(db, user.id, today),
    ])
    res.json({ completed, favorites, speech, quiz, days, daily, streak: getStreak(days, today) })
  })
  api.put('/progress/lessons/:id', json, async (req, res) => {
    const user = await requireAccount(db, req, secure)
    const lessonId = id.parse(req.params.id)
    z.object({ completed: z.literal(true) }).parse(req.body)
    const [entry] = await lessons(db, { id: lessonId })
    if (!entry) throw new HttpError(404, '找不到這堂課')
    await db.transaction(async (tx) => {
      const record = { userId: user.id, lessonId }
      await tx.insert(lessonProgress).values(record).onConflictDoNothing()
      await tx.insert(lessonActivity).values({ ...record, day: dayKey() }).onConflictDoNothing()
    })
    res.json({ ok: true })
  })
  api.post('/vocabulary/:id/favorite', json, async (req, res) => {
    const user = await requireAccount(db, req, secure)
    const vocabId = id.parse(req.params.id)
    const input = z.object({ dialectId: accent, favorite: z.boolean() }).parse(req.body)
    const [entry] = await vocabulary(db, input.dialectId, { id: vocabId })
    if (!entry) throw new HttpError(404, '找不到這個腔調的詞彙')
    await db.insert(vocabProgress).values({ userId: user.id, vocabId, ...input }).onConflictDoUpdate({
      target: [vocabProgress.userId, vocabProgress.vocabId, vocabProgress.dialectId],
      set: { favorite: input.favorite, updatedAt: new Date() },
    })
    res.json({ favorite: input.favorite })
  })
  api.use('/admin', json, adminRoutes(db, secure))
  api.use((_req: Request, res: Response) => res.status(404).json({ error: '找不到這個 API' }))
  return api
}
