import { useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, Clock3, Headphones, Mic } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { message, useApi } from './api.js'
import type { LessonMedia } from '../db/schema.js'
import { dayKey } from './time.js'
import { useSession } from './state.js'
import type { Lesson, LessonDetail, Scenario, Word } from './types.js'
import { AudioButton, DataState, Empty, FavoriteButton, Heading, Problem, Source, theme } from './ui.js'
import { Recorder } from './recorder.js'
import { QuizSequence } from './quiz.js'

export function Categories({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const scenarios = useApi<Scenario[]>('/scenarios')
  return <DataState query={scenarios}><div className="chip-row" aria-label="主題分類">
    {[{ id: '', name: '全部' }, ...(scenarios.data ?? [])].map((entry) =>
      <button className={`chip ${entry.id === selected ? 'selected' : ''}`} aria-pressed={entry.id === selected}
        key={entry.id} onClick={() => onSelect(entry.id)}>{entry.name}</button>)}
  </div></DataState>
}

export function LessonsPage() {
  const [params, setParams] = useSearchParams()
  const scenario = params.get('scenario') ?? ''
  const entries = useApi<Lesson[]>(scenario ? `/lessons?scenario=${encodeURIComponent(scenario)}` : '/lessons')
  const { progress } = useSession()
  return <>
    <Heading title="情境課程" subtitle="通勤、午休或下班路上，挑一個情境開口練習。" />
    <Categories selected={scenario} onSelect={(id) => setParams(id ? { scenario: id } : {})} />
    <DataState query={entries}>
      {entries.data?.length ? <div className="lesson-grid">{entries.data.map((entry) => {
        const { icon: Icon, color } = theme(entry.scenarioId)
        const completed = progress.completed.some((item) => item.lessonId === entry.id)
        return <Link className="panel lesson-card" key={entry.id} to={`/lessons/${entry.id}`}>
          <div className={`lesson-cover ${color}`}><Icon size={45} strokeWidth={1.3} /><span className="tag">{entry.scenarioName}</span></div>
          <div className="lesson-info"><h2>{entry.title}</h2><p>{entry.description}</p>
            <div className="lesson-meta"><span><Clock3 size={16} />{entry.minutes} 分鐘</span>
              {completed ? <span className="success"><Check size={16} /> 已完成</span>
                : entry.reviewStatus === 'demo' ? <span className="tag gold">開發示範</span> : <ArrowRight size={17} />}</div>
          </div>
        </Link>
      })}</div> : <Empty>此主題目前沒有課程。</Empty>}
    </DataState>
  </>
}

function MediaPlayer({ media }: { media: LessonMedia }) {
  const [time, setTime] = useState(0)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const active = media.captions.findIndex((cue) => time >= cue.start && time < cue.end)
  const props = {
    controls: true, src: media.url, preload: 'metadata', 'aria-label': '播放情境教材',
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => setTime(event.currentTarget.currentTime),
    onError: () => setError(true),
  } as const
  return <div className="media-block">
    {media.kind === 'video' ? <video key={version} {...props} playsInline /> : <audio key={version} {...props} />}
    {error && <Problem error="教材目前無法播放。" retry={() => { setError(false); setTime(0); setVersion(version + 1) }} />}
    <div className="captions" aria-label="客語及華語雙字幕">{media.captions.map((cue, index) =>
      <div className={index === active ? 'active-caption' : ''} key={cue.start}>
        <strong lang="hak-TW">{cue.hakka}</strong><span>{cue.mandarin}</span>
      </div>)}</div>
    <Source url={media.sourceUrl} status="verified" license={media.license} />
  </div>
}

function WordSubtitles({ word }: { word: Word }) {
  return <article className="example">
    <div className="example-heading"><div><Link to={`/vocabulary/${word.id}`}><strong>{word.form.term}</strong></Link>
      <span className="phonetic">{word.form.pinyin}</span><span className="muted">{word.meaning}</span></div>
      <div className="button-row"><AudioButton url={word.form.audioUrl} compact label={`播放${word.form.term}`} /><FavoriteButton word={word} /></div>
    </div>
    {word.form.exampleHakka && word.form.exampleMandarin && <>
      {word.form.exampleAudioUrl && <AudioButton url={word.form.exampleAudioUrl} label="播放例句" />}
      <div className="captions">
        <div><strong lang="hak-TW">{word.form.exampleHakka}</strong><span>{word.form.exampleMandarin}</span></div>
      </div>
    </>}
    <Source url={word.form.sourceUrl} status={word.form.reviewStatus} license={word.form.license} />
  </article>
}

const tabs = [
  { id: 'content', name: '情境教材', icon: BookOpen },
  { id: 'listening', name: '聽力練習', icon: Headphones },
  { id: 'speech', name: '口說練習', icon: Mic },
]
export function LessonPage() {
  const { id = '' } = useParams()
  const [query, setQuery] = useSearchParams()
  const tab = query.get('tab') ?? 'content'
  const { dialect, complete, progress, userLoading, progressLoading } = useSession()
  const request = useApi<LessonDetail>(`/lessons/${encodeURIComponent(id)}?dialect=${dialect}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [marked, mark] = useState<string>()
  const [speechId, setSpeechId] = useState('')
  const entry = request.data
  const completed = progress.completed.some((item) => item.lessonId === id)
  const activityKey = `${id}-${dayKey()}`
  const doneToday = marked === activityKey || progress.daily.lessonIds.includes(id)
  const speech = entry?.items.filter((item) => item.kind === 'speech') ?? []
  const practice = speech.find((item) => item.id === speechId) ?? speech[0]
  return <>
    <Link className="back-link" to="/lessons"><ArrowLeft size={17} />返回情境課程</Link>
    <DataState query={request}>{entry && <>
      <Heading title={entry.title} subtitle={entry.description} action={<span className="tag peach"><Clock3 size={15} />{entry.minutes} 分鐘</span>} />
      <div className="detail-grid">
        <div>
          <div className="chip-row lesson-tabs" aria-label="課程單元">{tabs.map(({ id, name, icon: Icon }) =>
            <button key={id} className={`chip ${tab === id ? 'selected' : ''}`} aria-pressed={tab === id}
              onClick={() => setQuery(id === 'content' ? {} : { tab: id })}><Icon size={17} />{name}</button>)}</div>
          {tab === 'speech' ? (practice ? <>
            {speech.length > 1 && <label className="practice-pick">練習詞彙
              <select value={practice.id} onChange={(event) => setSpeechId(event.target.value)}>
                {speech.map((item) => <option key={item.id} value={item.id}>{item.form?.term}</option>)}
              </select>
            </label>}
            <Recorder key={`${dialect}-${practice.id}`} item={practice} />
          </> : <Empty>此腔調尚未提供口說練習。</Empty>)
          : tab === 'listening' ? <QuizSequence key={`${id}-${dialect}`} label="聽力練習"
            items={entry.items.filter((item) => item.kind === 'listening')} />
          : <section className="panel lesson-content">
            <h2>聽示範，看雙字幕</h2>
            {entry.media.map((media) => <MediaPlayer key={`${dialect}-${media.url}`} media={media} />)}
            {entry.words.length ? entry.words.map((word) => <WordSubtitles key={word.form.id} word={word} />)
              : !entry.media.length && <Empty>此腔調暫無教材。</Empty>}
          </section>}
        </div>
        <aside className="panel completion">
          <div className="card-title"><span className={`tile-icon ${theme(entry.scenarioId).color}`}><BookOpen size={22} /></span><h2>課程進度</h2></div>
          <p className="muted">完成聆聽或口說練習後，記下這一堂課。</p>
          <button className={`button ${doneToday ? 'soft' : 'primary'}`} disabled={doneToday || busy || userLoading || progressLoading}
            onClick={async () => {
              setBusy(true); setError('')
              try { await complete(entry); mark(activityKey) } catch (cause) { setError(message(cause)) } finally { setBusy(false) }
            }}><Check size={18} />{doneToday ? '課程已完成' : busy ? '儲存中…' : completed ? '記錄本日複習' : '標記課程完成'}</button>
          {error && <Problem error={error} />}
          <Source url={entry.sourceUrl} status={entry.reviewStatus} />
        </aside>
      </div>
    </>}</DataState>
  </>
}
