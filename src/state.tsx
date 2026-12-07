import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, stored, store, useApi } from './api.js'
import { dayKey, getStreak } from './time.js'
import type { Account, DialectId, Lesson, Progress, Word } from './types.js'

const empty: Progress = {
  completed: [], favorites: [], speech: [], quiz: [], days: [], streak: 0,
  daily: { lessonCount: 0, lessonIds: [], quizCount: 0, speechCount: 0 },
}

type GuestProgress = Progress & { lessonActivity?: { lessonId: string; day: string }[] }
function guestLessons(value: GuestProgress) {
  return value.lessonActivity ?? value.completed.map((entry) => ({
    lessonId: entry.lessonId, day: dayKey(new Date(entry.completedAt)),
  }))
}

function guestStats(value: GuestProgress): Progress {
  const today = dayKey()
  const activity = guestLessons(value)
  const lessonIds = activity.filter((entry) => entry.day === today).map((entry) => entry.lessonId)
  const days = [...new Set([
    ...activity.map((entry) => entry.day),
    ...[...value.speech, ...value.quiz].map((entry) => dayKey(new Date(entry.createdAt))),
  ])]
  return { ...value, days, streak: getStreak(days, today), daily: {
    lessonCount: lessonIds.length, lessonIds,
    quizCount: new Set(value.quiz.filter((item) => dayKey(new Date(item.createdAt)) === today).map((entry) => entry.itemId)).size,
    speechCount: value.speech.filter((item) => dayKey(new Date(item.createdAt)) === today).length,
  } }
}

type Session = {
  user: Account | null; userLoading: boolean; userError?: string; retryUser: () => void;
  dialect: DialectId; setDialect: (id: DialectId) => Promise<void>;
  progress: Progress; progressLoading: boolean; progressError?: string; reload: () => void;
  setAccount: (user: Account | null) => void;
  favorite: (word: Word) => Promise<void>; complete: (lesson: Lesson) => Promise<void>;
  addQuiz: (entry: Omit<Progress['quiz'][number], 'id' | 'createdAt'>) => void;
  addSpeech: (entry: Omit<Progress['speech'][number], 'id' | 'createdAt'>) => void;
}
const Context = createContext<Session | null>(null)
const guestKey = 'hakkago.guest.v1'
const accentKey = 'hakkago.dialect'

export function SessionProvider({ children }: { children: ReactNode }) {
  const me = useApi<{ user: Account | null }>('/me')
  const [override, setAccount] = useState<Account | null>()
  const user = override === undefined ? me.data?.user ?? null : override
  const [guest, setGuest] = useState(() => stored<GuestProgress>(guestKey, empty))
  const [guestDialect, setGuestDialect] = useState<DialectId>(() => stored(accentKey, 'sixian'))
  const remote = useApi<Progress>(user ? `/progress?viewer=${user.id}` : null)
  const dialect = user?.dialectId === 'hailu' || (!user && guestDialect === 'hailu') ? 'hailu' : 'sixian'
  const progress = user ? remote.data ?? empty : guestStats(guest)

  useEffect(() => store(guestKey, guest), [guest])
  useEffect(() => store(accentKey, guestDialect), [guestDialect])

  async function setDialect(id: DialectId) {
    if (!user) { setGuestDialect(id); return }
    const data = await api<{ user: Account }>('/me', { method: 'PATCH', body: { dialectId: id } })
    setAccount(data.user)
  }
  async function favorite(word: Word) {
    const item = { vocabId: word.id, dialectId: word.form.dialectId, term: word.form.term }
    const matches = (entry: typeof item) => entry.vocabId === item.vocabId && entry.dialectId === item.dialectId
    if (user) {
      if (remote.loading || remote.error) throw new Error(remote.error ?? '收藏載入中，請稍候。')
      await api(`/vocabulary/${word.id}/favorite`, {
        method: 'POST', body: { dialectId: item.dialectId, favorite: !progress.favorites.some(matches) },
      })
      remote.reload()
      return
    }
    setGuest((previous) => ({
      ...previous, favorites: previous.favorites.some(matches)
        ? previous.favorites.filter((entry) => !matches(entry)) : [item, ...previous.favorites],
    }))
  }
  async function complete(lesson: Lesson) {
    if (user) {
      await api(`/progress/lessons/${lesson.id}`, { method: 'PUT', body: { completed: true } })
      remote.reload()
      return
    }
    setGuest((previous) => {
      const day = dayKey()
      const activity = guestLessons(previous)
      if (activity.some((entry) => entry.lessonId === lesson.id && entry.day === day)) return previous
      return {
        ...previous,
        lessonActivity: [{ lessonId: lesson.id, day }, ...activity],
        completed: previous.completed.some((entry) => entry.lessonId === lesson.id) ? previous.completed
          : [{ lessonId: lesson.id, title: lesson.title, completedAt: new Date().toISOString() }, ...previous.completed],
      }
    })
  }
  function addQuiz(entry: Omit<Progress['quiz'][number], 'id' | 'createdAt'>) {
    if (user) { remote.reload(); return }
    setGuest((previous) => ({
      ...previous, quiz: [{ ...entry, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...previous.quiz],
    }))
  }
  function addSpeech(entry: Omit<Progress['speech'][number], 'id' | 'createdAt'>) {
    if (user) { remote.reload(); return }
    setGuest((previous) => ({
      ...previous, speech: [{ ...entry, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...previous.speech],
    }))
  }
  return <Context.Provider value={{
    user, userLoading: override === undefined && me.loading, userError: override === undefined ? me.error : undefined,
    retryUser: me.reload, setAccount, dialect, setDialect, progress, progressLoading: remote.loading,
    progressError: remote.error, reload: remote.reload, favorite, complete, addQuiz, addSpeech,
  }}>{children}</Context.Provider>
}

export function useSession() {
  const context = useContext(Context)
  if (!context) throw new Error('缺少學習工作階段')
  return context
}
