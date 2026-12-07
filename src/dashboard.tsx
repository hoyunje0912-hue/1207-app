import { ArrowRight, BookOpen, ChevronRight, Clock3, Flame, Headphones, Mic, Play, Sparkles, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApi } from './api.js'
import { useSession } from './state.js'
import { dayKey, shiftDay } from './time.js'
import type { Lesson, Progress, Scenario, Word } from './types.js'
import { AudioButton, DataState, Empty, FavoriteButton, Problem, Section, theme } from './ui.js'

export function dailyCount(daily: Progress['daily']) {
  return Number(daily.lessonCount > 0) + Number(daily.quizCount >= 3) + Number(daily.speechCount > 0)
}

export function Dashboard() {
  const { dialect, user, progress, progressError, reload } = useSession()
  const lessons = useApi<Lesson[]>('/lessons')
  const scenarios = useApi<Scenario[]>('/scenarios')
  const words = useApi<Word[]>(`/vocabulary?dialect=${dialect}`)
  const suggested = lessons.data?.find((entry) => !progress.completed.some((item) => item.lessonId === entry.id))
    ?? lessons.data?.find((entry) => !progress.daily.lessonIds.includes(entry.id)) ?? lessons.data?.[0]
  const day = dayKey()
  const daily = dailyCount(progress.daily)
  const week = Array.from({ length: 7 }, (_, index) => shiftDay(day, index - 6))
  const date = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'long',
  }).format(new Date())
  const wordItems = words.data ?? []
  const offset = wordItems.length ? Math.floor(Date.parse(day) / 86_400_000) % wordItems.length : 0
  const featured = [...wordItems.slice(offset), ...wordItems.slice(0, offset)].slice(0, 3)
  return <>
    <div className="greeting">
      <p className="today"><span />{date}</p>
      <h1>{user ? `${user.name}，恁早！` : '恁早，來講客啦！'}</h1>
      <p>每天 5 分鐘，讓客語從聽得懂變成說得出口。</p>
    </div>
    <div className="dashboard-grid">
      <div className="dashboard-main">
        <section className="hero">
          <img className="hero-art" src="/mascot.webp" alt="" fetchPriority="high" />
          <div className="hero-content">
            <span className="hero-time"><Clock3 size={15} /> 今日 5 分鐘</span>
            <h2>一日一句，<br />客語講出聲。</h2>
            <p>{suggested ? `推薦課程 · ${suggested.title}` : '從一堂生活短課開始。'}</p>
            <Link className="button primary hero-button" to={suggested ? `/lessons/${suggested.id}` : '/lessons'}>
              <Play size={17} fill="currentColor" />立即開始學習
            </Link>
          </div>
        </section>
        <Section title="探索情境課程" link="/lessons">
          <DataState query={scenarios}>
            <div className="scenario-row">{(scenarios.data ?? []).map((entry) => {
              const { icon: Icon, color } = theme(entry.id)
              return <Link className="scenario-tile" to={`/lessons?scenario=${entry.id}`} key={entry.id}>
                <span className={`tile-icon ${color}`}><Icon size={23} strokeWidth={1.8} /></span><span>{entry.name}</span>
              </Link>
            })}</div>
          </DataState>
        </Section>
        <Section title="今日推薦詞彙" link="/vocabulary" label="前往詞庫">
          <DataState query={words}>
            {featured.length ? <div className="panel word-list">{featured.map((word) => <div className="word-row" key={word.id}>
              <AudioButton key={word.form.id} url={word.form.audioUrl} compact label={`播放${word.form.term}`} />
              <Link className="word-row-main" to={`/vocabulary/${word.id}`}>
                <strong>{word.form.term}</strong><span>{word.form.pinyin}</span>
              </Link>
              <span className="word-meaning">{word.meaning}</span><FavoriteButton word={word} />
            </div>)}</div> : <Empty>目前沒有推薦詞彙。</Empty>}
          </DataState>
        </Section>
      </div>
      <aside className="dashboard-side" aria-label="學習統計">
        <section className="panel streak-panel">
          <div className="card-title"><span className="tile-icon peach"><Flame size={22} /></span><h2>連續學習</h2></div>
          <div className="streak-number">{progress.streak}<span>天</span></div>
          <p>{progress.streak ? '每天開口一點，讓客語成為習慣。' : '完成一項練習，開啟你的學習紀錄。'}</p>
          <div className="week" aria-label="最近七天的學習紀錄">{week.map((value) => {
            const trained = progress.days.includes(value)
            const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
            return <div key={value} className={value === day ? 'current-day' : ''}
              aria-label={`${value} ${trained ? '已學習' : '尚未學習'}`}>
              <span>{weekday}</span><span className={`day-dot ${trained ? 'filled' : ''}`}>{trained ? '✓' : '·'}</span>
            </div>
          })}</div>
        </section>
        <section className="panel daily-panel">
          <div className="card-title"><span className="tile-icon green"><Trophy size={21} /></span><h2>今日任務</h2><span className="daily-count">{daily}/3</span></div>
          <progress className="progress-bar" max={3} value={daily} aria-label="今日任務進度" />
          <ul className="tasks">
            <li><Link to={suggested ? `/lessons/${suggested.id}` : '/lessons'}><BookOpen size={17} />完成一堂課 <b>{progress.daily.lessonCount > 0 ? '✓' : <ChevronRight size={16} />}</b></Link></li>
            <li><Link to="/challenge"><Headphones size={17} />回答三道題 <b>{progress.daily.quizCount >= 3 ? '✓' : <ChevronRight size={16} />}</b></Link></li>
            <li><Link to={suggested ? `/lessons/${suggested.id}?tab=speech` : '/lessons'}><Mic size={17} />練習一次口說 <b>{progress.daily.speechCount > 0 ? '✓' : <ChevronRight size={16} />}</b></Link></li>
          </ul>
        </section>
        <section className="panel learning-panel">
          <div className="card-title"><span className="tile-icon gold"><Sparkles size={21} /></span><h2>學習進度</h2></div>
          <p>已完成 <strong>{progress.completed.length}</strong> 堂課</p>
          <progress className="progress-bar orange" max={Math.max(1, lessons.data?.length ?? 0, progress.completed.length)} value={progress.completed.length} aria-label="課程完成進度" />
          <Link className="subtle-link" to="/profile">查看我的學習 <ArrowRight size={15} /></Link>
        </section>
        {progressError && <Problem error={progressError} retry={reload} />}
      </aside>
    </div>
  </>
}
