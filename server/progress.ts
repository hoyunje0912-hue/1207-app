import { sql } from 'drizzle-orm'
import type { Database } from './database.js'

export async function activityDays(db: Database, userId: string) {
  const result = await db.execute<{ day: string }>(sql`
    select day::text from lesson_activity where user_id = ${userId}
    union
    select (created_at at time zone 'Asia/Taipei')::date::text as day from quiz_attempt where user_id = ${userId}
    union
    select (created_at at time zone 'Asia/Taipei')::date::text as day from speech_attempt where user_id = ${userId}
  `)
  return result.rows.map((row) => row.day)
}

export async function dailyActivity(db: Database, userId: string, today: string) {
  const result = await db.execute<{ lesson_ids: string[]; quiz_count: number; speech_count: number }>(sql`
    select
      (select array(select lesson_id from lesson_activity where user_id = ${userId} and day = ${today}::date)) as lesson_ids,
      (select count(distinct practice_item_id)::int from quiz_attempt where user_id = ${userId}
       and created_at >= (${today}::date::timestamp at time zone 'Asia/Taipei')) as quiz_count,
      (select count(*)::int from speech_attempt where user_id = ${userId}
       and created_at >= (${today}::date::timestamp at time zone 'Asia/Taipei')) as speech_count
  `)
  const row = result.rows[0]
  return { lessonCount: row.lesson_ids.length, lessonIds: row.lesson_ids, quizCount: row.quiz_count, speechCount: row.speech_count }
}
