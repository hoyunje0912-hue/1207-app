import type {
  dialect, lesson, practiceItem, scenario, vocab, vocabDialect,
} from '../db/schema.js'
import type { Account } from '../server/auth.js'
import type { SpeechResult } from '../server/speech.js'

export type { Account, SpeechResult }
export type DialectId = 'sixian' | 'hailu'
export type Dialect = typeof dialect.$inferSelect
export type Scenario = typeof scenario.$inferSelect
export type WordForm = typeof vocabDialect.$inferSelect
export type Word = typeof vocab.$inferSelect & { scenarioName: string; form: WordForm }
export type Lesson = Omit<typeof lesson.$inferSelect, 'media'> & { scenarioName: string }
export type LessonDetail = Lesson & Pick<typeof lesson.$inferSelect, 'media'> & { words: Word[]; items: PracticeItem[] }
export type PracticeItem = Omit<typeof practiceItem.$inferSelect, 'answer' | 'explanation'> & {
  audioUrl: string | null; form?: WordForm; term?: string; reviewStatus: string; sourceUrl: string; license: string;
}
export type QuizResult = { correct: boolean; answer: string; explanation: string; saved: boolean }
export type Progress = {
  completed: { lessonId: string; title: string; completedAt: string }[]
  favorites: { vocabId: string; dialectId: string; term: string }[]
  speech: { id: string; itemId: string; dialectId: string; durationMs: number; status: SpeechResult['status']; score: number | null; createdAt: string }[]
  quiz: { id: string; itemId: string; dialectId: string; correct: boolean; createdAt: string }[]
  days: string[]
  daily: { lessonCount: number; lessonIds: string[]; quizCount: number; speechCount: number }
  streak: number
}
