import { sql } from 'drizzle-orm'
import {
  boolean, check, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, real, text,
  timestamp, unique, uuid,
} from 'drizzle-orm/pg-core'

const createdAt = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
const url = () => text('source_url').notNull()
const review = () => text('review_status', { enum: ['demo', 'verified'] }).notNull().default('demo')
export type Caption = { start: number; end: number; hakka: string; mandarin: string }
export type LessonMedia = {
  dialectId: string; kind: 'audio' | 'video'; url: string; captions: Caption[];
  sourceUrl: string; license: string;
}

export const dialect = pgTable('dialect', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
})

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['learner', 'admin'] }).notNull().default('learner'),
  dialectId: text('dialect_id').notNull().default('sixian').references(() => dialect.id),
  createdAt: createdAt(),
}, (t) => [index('users_dialect_idx').on(t.dialectId)])

export const session = pgTable('session', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [index('session_user_idx').on(t.userId), index('session_expiry_idx').on(t.expiresAt)])

export const scenario = pgTable('scenario', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  position: integer('position').notNull(),
})

export const lesson = pgTable('lesson', {
  id: text('id').primaryKey(),
  scenarioId: text('scenario_id').notNull().references(() => scenario.id),
  title: text('title').notNull(),
  description: text('description').notNull(),
  minutes: integer('minutes').notNull().default(5),
  position: integer('position').notNull(),
  media: jsonb('media').$type<LessonMedia[]>().notNull().default([]),
  sourceUrl: url(),
  reviewStatus: review(),
  published: boolean('published').notNull().default(true),
}, (t) => [index('lesson_scenario_idx').on(t.scenarioId),
  check('lesson_positive_minutes', sql`${t.minutes} between 1 and 60`)])

export const vocab = pgTable('vocab', {
  id: text('id').primaryKey(),
  scenarioId: text('scenario_id').notNull().references(() => scenario.id),
  meaning: text('meaning').notNull(),
  sourceUrl: url(),
  reviewStatus: review(),
  position: integer('position').notNull(),
}, (t) => [index('vocab_scenario_idx').on(t.scenarioId)])

export const vocabDialect = pgTable('vocab_dialect', {
  id: uuid('id').primaryKey().defaultRandom(),
  vocabId: text('vocab_id').notNull().references(() => vocab.id, { onDelete: 'cascade' }),
  dialectId: text('dialect_id').notNull().references(() => dialect.id),
  term: text('term').notNull(),
  pinyin: text('pinyin').notNull(),
  exampleHakka: text('example_hakka'),
  exampleMandarin: text('example_mandarin'),
  exampleAudioUrl: text('example_audio_url'),
  audioUrl: text('audio_url'),
  sourceUrl: url(),
  license: text('license').notNull(),
  reviewStatus: review(),
}, (t) => [unique('vocab_dialect_pair').on(t.vocabId, t.dialectId),
  index('vocab_dialect_accent_idx').on(t.dialectId)])

export const lessonVocab = pgTable('lesson_vocab', {
  lessonId: text('lesson_id').notNull().references(() => lesson.id, { onDelete: 'cascade' }),
  vocabId: text('vocab_id').notNull().references(() => vocab.id),
  position: integer('position').notNull(),
}, (t) => [primaryKey({ columns: [t.lessonId, t.vocabId] }),
  index('lesson_vocab_word_idx').on(t.vocabId)])

export const practiceItem = pgTable('practice_item', {
  id: text('id').primaryKey(),
  lessonId: text('lesson_id').notNull().references(() => lesson.id, { onDelete: 'cascade' }),
  vocabId: text('vocab_id').notNull().references(() => vocab.id),
  kind: text('kind', { enum: ['vocabulary', 'listening', 'speech'] }).notNull(),
  prompt: text('prompt').notNull(),
  options: jsonb('options').$type<string[]>().notNull().default([]),
  answer: text('answer'),
  explanation: text('explanation').notNull(),
  position: integer('position').notNull(),
}, (t) => [index('practice_item_lesson_idx').on(t.lessonId), index('practice_item_vocab_idx').on(t.vocabId)])

export const practiceReference = pgTable('practice_reference', {
  practiceItemId: text('practice_item_id').notNull().references(() => practiceItem.id, { onDelete: 'cascade' }),
  vocabDialectId: uuid('vocab_dialect_id').notNull().references(() => vocabDialect.id),
}, (t) => [primaryKey({ columns: [t.practiceItemId, t.vocabDialectId] }),
  index('practice_reference_word_idx').on(t.vocabDialectId)])

export const speechAttempt = pgTable('speech_attempt', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  practiceItemId: text('practice_item_id').notNull().references(() => practiceItem.id),
  dialectId: text('dialect_id').notNull().references(() => dialect.id),
  durationMs: integer('duration_ms').notNull(),
  status: text('status', { enum: ['recorded', 'unavailable', 'low_confidence', 'evaluated'] }).notNull(),
  transcript: text('transcript'),
  model: text('model'),
  confidence: real('confidence'),
  score: real('score'),
  feedback: text('feedback'),
  createdAt: createdAt(),
}, (t) => [
  index('speech_user_date_idx').on(t.userId, t.createdAt),
  index('speech_item_idx').on(t.practiceItemId), index('speech_dialect_idx').on(t.dialectId),
  check('speech_score_range', sql`${t.score} between 0 and 100`),
  check('speech_confidence_range', sql`${t.confidence} between 0 and 1`),
  check('speech_score_evaluated', sql`(${t.status} = 'evaluated') = (${t.score} is not null)`),
])

export const quizAttempt = pgTable('quiz_attempt', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  practiceItemId: text('practice_item_id').notNull().references(() => practiceItem.id),
  dialectId: text('dialect_id').notNull().references(() => dialect.id),
  answer: text('answer').notNull(),
  correct: boolean('correct').notNull(),
  createdAt: createdAt(),
}, (t) => [index('quiz_user_date_idx').on(t.userId, t.createdAt),
  index('quiz_item_idx').on(t.practiceItemId), index('quiz_dialect_idx').on(t.dialectId)])

export const lessonProgress = pgTable('lesson_progress', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  lessonId: text('lesson_id').notNull().references(() => lesson.id),
  completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] }), index('lesson_progress_lesson_idx').on(t.lessonId)])

export const lessonActivity = pgTable('lesson_activity', {
  userId: uuid('user_id').notNull(),
  lessonId: text('lesson_id').notNull(),
  day: date('day').notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.lessonId, t.day] }),
  foreignKey({ columns: [t.userId, t.lessonId], foreignColumns: [lessonProgress.userId, lessonProgress.lessonId] })
    .onDelete('cascade'),
  index('lesson_activity_user_day_idx').on(t.userId, t.day),
])

export const vocabProgress = pgTable('vocab_progress', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  vocabId: text('vocab_id').notNull(),
  dialectId: text('dialect_id').notNull(),
  favorite: boolean('favorite').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.vocabId, t.dialectId] }),
  index('vocab_progress_word_idx').on(t.vocabId, t.dialectId),
  foreignKey({ columns: [t.vocabId, t.dialectId], foreignColumns: [vocabDialect.vocabId, vocabDialect.dialectId] }),
])

export const practiceKinds = ['vocabulary', 'listening', 'speech'] as const
