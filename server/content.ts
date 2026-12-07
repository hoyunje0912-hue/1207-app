import { and, asc, eq, getTableColumns, inArray, or, sql } from 'drizzle-orm'
import { lesson, lessonVocab, practiceItem, practiceReference, scenario, vocab, vocabDialect } from '../db/schema.js'
import type { Database } from './database.js'

export async function vocabulary(db: Database, dialectId: string, filters: { q?: string; scenario?: string; id?: string; lessonId?: string }) {
  const { q, scenario: scenarioId, id, lessonId } = filters
  const match = (column: typeof vocab.meaning | typeof vocabDialect.term | typeof vocabDialect.pinyin) =>
    sql`strpos(lower(${column}), lower(${q})) > 0`
  return db.select({
    ...getTableColumns(vocab), scenarioName: scenario.name, form: getTableColumns(vocabDialect),
  }).from(vocab)
    .innerJoin(scenario, eq(scenario.id, vocab.scenarioId))
    .innerJoin(vocabDialect, and(eq(vocabDialect.vocabId, vocab.id), eq(vocabDialect.dialectId, dialectId)))
    .leftJoin(lessonVocab, and(eq(lessonVocab.vocabId, vocab.id), eq(lessonVocab.lessonId, lessonId ?? '')))
    .where(and(
      q ? or(match(vocab.meaning), match(vocabDialect.term), match(vocabDialect.pinyin)) : undefined,
      scenarioId ? eq(vocab.scenarioId, scenarioId) : undefined,
      id ? eq(vocab.id, id) : undefined,
      lessonId ? eq(lessonVocab.lessonId, lessonId) : undefined,
    )).orderBy(asc(lessonVocab.position), asc(vocab.position), asc(vocab.id))
}

export async function lessons(db: Database, filters: { scenarioId?: string; id?: string } = {}) {
  return db.select({ ...getTableColumns(lesson), scenarioName: scenario.name }).from(lesson)
    .innerJoin(scenario, eq(scenario.id, lesson.scenarioId))
    .where(and(
      eq(lesson.published, true),
      filters.scenarioId ? eq(lesson.scenarioId, filters.scenarioId) : undefined,
      filters.id ? eq(lesson.id, filters.id) : undefined,
    )).orderBy(asc(lesson.position), asc(lesson.id))
}

export async function practice(db: Database, dialectId: string, filters: { lessonId?: string; id?: string; quiz?: boolean } = {}) {
  return db.select({ item: getTableColumns(practiceItem), form: getTableColumns(vocabDialect) }).from(practiceItem)
    .innerJoin(lesson, and(eq(lesson.id, practiceItem.lessonId), eq(lesson.published, true)))
    .innerJoin(practiceReference, eq(practiceReference.practiceItemId, practiceItem.id))
    .innerJoin(vocabDialect, and(eq(vocabDialect.id, practiceReference.vocabDialectId),
      eq(vocabDialect.vocabId, practiceItem.vocabId), eq(vocabDialect.dialectId, dialectId)))
    .where(and(
      filters.lessonId ? eq(practiceItem.lessonId, filters.lessonId) : undefined,
      filters.id ? eq(practiceItem.id, filters.id) : undefined,
      filters.quiz ? inArray(practiceItem.kind, ['listening', 'vocabulary']) : undefined,
      or(
        eq(practiceItem.kind, 'vocabulary'),
        eq(practiceItem.kind, 'speech'),
        and(eq(vocabDialect.reviewStatus, 'verified'), sql`${vocabDialect.audioUrl} is not null`),
      ),
    )).orderBy(asc(practiceItem.position), asc(practiceItem.id))
}

export function publicForm<T extends { audioUrl: string | null; exampleAudioUrl: string | null; reviewStatus: string }>(form: T) {
  return form.reviewStatus === 'verified' ? form : { ...form, audioUrl: null, exampleAudioUrl: null }
}

export function publicItem({ item, form }: Awaited<ReturnType<typeof practice>>[number]) {
  const { answer, explanation, ...fields } = item
  return {
    ...fields,
    audioUrl: publicForm(form).audioUrl,
    form: item.kind === 'speech' ? publicForm(form) : undefined,
    term: item.kind === 'vocabulary' ? form.term : undefined,
    reviewStatus: form.reviewStatus,
    sourceUrl: form.sourceUrl,
    license: form.license,
  }
}
