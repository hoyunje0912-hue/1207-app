import { asc, eq, inArray } from 'drizzle-orm'
import express from 'express'
import { z } from 'zod'
import { lesson, lessonVocab, vocab, vocabDialect } from '../db/schema.js'
import { getSession } from './auth.js'
import type { Database } from './database.js'
import { HttpError, id } from './http.js'

const source = z.url().refine((value) => new URL(value).protocol === 'https:', '來源必須使用 HTTPS')
const mediaUrl = z.union([source, z.string().regex(/^\/media\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/)])
const reviewStatus = z.enum(['demo', 'verified'])
const dialectId = z.enum(['sixian', 'hailu'])
const short = z.string().trim().min(1).max(120)
const long = z.string().trim().min(1).max(2000)
const position = z.number().int().min(0).max(10_000)
const caption = z.object({
  start: z.number().min(0), end: z.number().positive(), hakka: long, mandarin: long,
}).refine((value) => value.end > value.start, '字幕結束時間須晚於開始時間')
const video = z.object({
  dialectId, kind: z.enum(['audio', 'video']), url: mediaUrl,
  sourceUrl: source, license: short, captions: z.array(caption).min(1).max(50),
}).refine((media) => media.captions.every((cue, i) => i === 0 || media.captions[i - 1].end <= cue.start),
  '字幕請按時間排序，區間不可重疊')
const lessonInput = z.object({
  scenarioId: z.enum(['life', 'commute', 'work', 'family', 'shopping']), title: short,
  description: long, minutes: z.number().int().min(1).max(60), position,
  sourceUrl: source, reviewStatus, published: z.boolean(), media: z.array(video).max(12),
  wordIds: z.array(id).max(30).refine((entries) => new Set(entries).size === entries.length, '詞彙代碼不可重複'),
})
const wordInput = z.object({
  scenarioId: lessonInput.shape.scenarioId, meaning: short, sourceUrl: source, reviewStatus, position,
})
const formInput = z.object({
  term: short, pinyin: short, exampleHakka: long.nullable(), exampleMandarin: long.nullable(),
  exampleAudioUrl: mediaUrl.nullable(), audioUrl: mediaUrl.nullable(),
  sourceUrl: source, license: short, reviewStatus,
}).refine((value) => !value.exampleAudioUrl || Boolean(value.exampleHakka && value.exampleMandarin),
  '例句音檔需要客語與華語字幕')

export function adminRoutes(db: Database, secure: boolean) {
  const api = express.Router()
  api.use(async (req, _res, next) => {
    const user = await getSession(db, req, secure)
    if (!user) throw new HttpError(401, '請先登入')
    if (user.role !== 'admin') throw new HttpError(403, '需要教材管理權限')
    next()
  })

  api.get('/content', async (_req, res) => {
    const [lessons, words, forms, links] = await Promise.all([
      db.select().from(lesson).orderBy(asc(lesson.position)),
      db.select().from(vocab).orderBy(asc(vocab.position)),
      db.select().from(vocabDialect),
      db.select().from(lessonVocab).orderBy(asc(lessonVocab.position)),
    ])
    res.json({
      lessons: lessons.map((entry) => ({ ...entry, wordIds: links.filter((link) => link.lessonId === entry.id).map((link) => link.vocabId) })),
      words: words.map((word) => ({ ...word, forms: forms.filter((form) => form.vocabId === word.id) })),
    })
  })
  api.put('/lessons/:id', async (req, res) => {
    const lessonId = id.parse(req.params.id)
    const { wordIds, ...input } = lessonInput.parse(req.body)
    await db.transaction(async (tx) => {
      if (wordIds.length) {
        const words = await tx.select({ id: vocab.id }).from(vocab).where(inArray(vocab.id, wordIds))
        if (words.length !== wordIds.length) throw new HttpError(400, '部分詞彙代碼不存在')
      }
      await tx.insert(lesson).values({ id: lessonId, ...input }).onConflictDoUpdate({ target: lesson.id, set: input })
      await tx.delete(lessonVocab).where(eq(lessonVocab.lessonId, lessonId))
      if (wordIds.length) await tx.insert(lessonVocab)
        .values(wordIds.map((vocabId, position) => ({ lessonId, vocabId, position })))
    })
    res.json({ id: lessonId })
  })
  api.put('/vocabulary/:id', async (req, res) => {
    const wordId = id.parse(req.params.id)
    const input = wordInput.parse(req.body)
    await db.insert(vocab).values({ id: wordId, ...input }).onConflictDoUpdate({ target: vocab.id, set: input })
    res.json({ id: wordId })
  })
  api.put('/vocabulary/:id/dialects/:dialect', async (req, res) => {
    const vocabId = id.parse(req.params.id)
    const dialect = dialectId.parse(req.params.dialect)
    const input = formInput.parse(req.body)
    if (!await db.query.vocab.findFirst({ where: eq(vocab.id, vocabId) })) throw new HttpError(404, '請先建立詞彙')
    await db.insert(vocabDialect).values({ vocabId, dialectId: dialect, ...input }).onConflictDoUpdate({
      target: [vocabDialect.vocabId, vocabDialect.dialectId], set: input,
    })
    res.json({ id: vocabId, dialectId: dialect })
  })
  return api
}
