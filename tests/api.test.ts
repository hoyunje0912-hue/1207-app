import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import net from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from 'node:test'
import { eq, inArray } from 'drizzle-orm'
import { lesson, lessonActivity, lessonProgress, users } from '../db/schema.js'
import { connectDatabase } from '../server/database.js'
import { dayKey, shiftDay } from '../src/time.js'
import type { Account, LessonDetail, PracticeItem, Progress, Word } from '../src/types.js'

type CookieUser = { user: Account }
const database = process.env.TEST_DATABASE_URL
test('PostgreSQL API：教材、帳號、角色、闖關、收藏、錄音及進度', {
  skip: !database ? '設定 TEST_DATABASE_URL 啟用 PostgreSQL 整合測試' : false,
}, async (t) => {
  const listener = net.createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const address = listener.address()
  assert.ok(address && typeof address !== 'string')
  const port = address.port
  listener.close()
  await once(listener, 'close')
  const app = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, DATABASE_URL: database, PORT: String(port), SPEECH_ENABLED: 'false', NODE_ENV: 'production', APP_ORIGIN: undefined, TRUST_PROXY: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(async () => {
    if (app.exitCode !== null) return
    app.kill('SIGTERM')
    await once(app, 'exit')
  })
  let logs = ''
  app.stderr.on('data', (part) => { logs += String(part) })
  const base = `http://127.0.0.1:${port}`
  async function call<T>(path: string, method = 'GET', body?: unknown, cookie?: string, origin?: string) {
    const response = await fetch(base + '/api' + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(origin ? { Origin: origin } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() as T, cookie: response.headers.get('set-cookie') ?? '' }
  }
  let healthy = false
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await call('/health')).status === 200) { healthy = true; break }
    } catch { /* wait for listen */ }
    if (app.exitCode !== null) break
    await wait(100)
  }
  assert.ok(healthy, logs)
  assert.equal((await call('/health')).status, 200)
  assert.equal((await call('/missing')).status, 404)
  assert.equal((await call('/progress')).status, 401)
  assert.equal((await call('/admin/content')).status, 401)

  const [word] = (await call<Word[]>('/vocabulary?q=吃飯&dialect=sixian')).body
  const [otherForm] = (await call<Word[]>('/vocabulary?q=食飯&dialect=hailu')).body
  assert.equal(word.id, 'eat')
  assert.equal(otherForm.id, word.id)
  assert.notEqual(otherForm.form.pinyin, word.form.pinyin)
  assert.equal((await fetch(base + word.form.audioUrl)).headers.get('content-type'), 'audio/mpeg')

  const testUsers = ['a', 'b'].map((prefix) => `${prefix}-${randomUUID()}@example.com`)
  const { pool, db } = connectDatabase(database!)
  const adminLessonId = `test-${randomUUID()}`
  t.after(async () => {
    try {
      await db.delete(lesson).where(eq(lesson.id, adminLessonId))
      await db.delete(users).where(inArray(users.email, testUsers))
    } finally { await pool.end() }
  })
  const createUser = (email: string) => call<CookieUser>('/auth/register', 'POST', {
    email, name: '學習者', password: 'test-only-strong-password', role: 'admin',
  })
  const account = await createUser(testUsers[0])
  assert.equal(account.status, 201)
  assert.equal(account.body.user.role, 'learner')
  assert.match(account.cookie, /^__Host-hakkago=.*;.*HttpOnly; Secure; SameSite=Lax/i)
  const cookie = account.cookie.split(';')[0]
  const otherAccount = await createUser(testUsers[1])
  const otherCookie = otherAccount.cookie.split(';')[0]
  assert.equal((await call('/admin/content', 'GET', undefined, cookie)).status, 403)
  await db.update(users).set({ role: 'admin' }).where(eq(users.id, otherAccount.body.user.id))
  assert.equal((await call('/admin/content', 'GET', undefined, otherCookie)).status, 200)
  assert.equal((await call(`/admin/lessons/${adminLessonId}`, 'PUT', {
    scenarioId: 'life', title: '測試課程', description: '測試管理員權限', minutes: 5, position: 1,
    media: [], sourceUrl: 'https://example.com/source', reviewStatus: 'demo', published: false, wordIds: ['eat'],
  }, otherCookie)).status, 200)
  assert.equal((await call(`/lessons/${adminLessonId}`)).status, 404)
  assert.equal((await call('/me', 'PATCH', { dialectId: 'hailu' }, cookie, 'https://elsewhere.test')).status, 403)
  assert.equal((await call<CookieUser>('/me', 'PATCH', { dialectId: 'hailu' }, cookie)).body.user.dialectId, 'hailu')
  assert.equal((await createUser(testUsers[0])).status, 409)

  const lessonDetail = (await call<LessonDetail>('/lessons/lunch-break?dialect=hailu')).body
  assert.equal(lessonDetail.media[0].captions[0].mandarin.length > 0, true)
  assert.ok(lessonDetail.items.some((item) => item.kind === 'listening' && item.audioUrl))
  const daily = (await call<{ items: PracticeItem[] }>('/practice/daily?dialect=hailu')).body
  assert.equal(daily.items.length, 3)
  assert.ok(daily.items.some((item) => item.kind === 'listening'))
  for (const item of daily.items) {
    assert.equal(Object.hasOwn(item, 'answer'), false)
    const quiz = await call('/practice/quiz-attempts', 'POST',
      { itemId: item.id, dialectId: 'hailu', answer: item.options[0] }, cookie)
    assert.equal(quiz.status, 200)
  }

  const speech = lessonDetail.items.find((item) => item.kind === 'speech')
  assert.ok(speech)
  const spoken = await call<{ status: string; score: number | null }>('/practice/speech-evaluate', 'POST',
    { itemId: speech.id, dialectId: 'hailu', durationMs: 800 }, cookie)
  assert.equal(spoken.body.score, null)
  assert.equal(spoken.body.status, 'recorded')
  assert.equal((await call('/progress/lessons/lunch-break', 'PUT', { completed: true }, cookie)).status, 200)
  assert.equal((await call('/progress/lessons/lunch-break', 'PUT', { completed: true }, cookie)).status, 200)
  assert.equal((await call('/vocabulary/eat/favorite', 'POST', { dialectId: 'hailu', favorite: true }, cookie)).status, 200)
  await call('/auth/logout', 'POST', {}, cookie)
  assert.equal((await call('/progress', 'GET', undefined, cookie)).status, 401)
  const signedIn = await call('/auth/login', 'POST', { email: testUsers[0], password: 'test-only-strong-password' })
  assert.equal(signedIn.status, 200)
  const progress = (await call<Progress>('/progress', 'GET', undefined, signedIn.cookie.split(';')[0])).body
  assert.equal(progress.completed.length, 1)
  assert.equal(progress.favorites.length, 1)
  assert.equal(progress.speech[0].score, null)
  assert.equal(progress.daily.quizCount, 3)
  assert.equal(progress.daily.lessonCount, 1)
  const priorDay = shiftDay(dayKey(), -1)
  const review = { userId: account.body.user.id, lessonId: 'lunch-break' }
  await db.insert(lessonActivity).values({ ...review, day: priorDay })
  const historical = await db.select().from(lessonActivity).where(eq(lessonActivity.userId, review.userId))
  assert.equal(historical.length, 2)
  assert.equal((await db.select().from(lessonProgress).where(eq(lessonProgress.userId, review.userId))).length, 1)
  const other = (await call<Progress>('/progress', 'GET', undefined, otherCookie)).body
  assert.equal(other.completed.length, 0)
  assert.equal(other.favorites.length, 0)
  assert.equal(other.speech.length, 0)
})
