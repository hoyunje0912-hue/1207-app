import { useState } from 'react'
import { ArrowRight, Check, CircleAlert, Headphones, Lightbulb, RotateCcw, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, message, useApi } from './api.js'
import { dailyCount } from './dashboard.js'
import { useSession } from './state.js'
import type { PracticeItem, QuizResult } from './types.js'
import { AudioButton, DataState, Empty, Heading, Problem, Source } from './ui.js'

export function Question({ item, onAnswer }: { item: PracticeItem; onAnswer: (result: QuizResult) => void }) {
  const { dialect, addQuiz, userLoading } = useSession()
  const [choice, setChoice] = useState('')
  const [result, setResult] = useState<QuizResult>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listening = item.kind === 'listening'

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const reply = await api<QuizResult>('/practice/quiz-attempts', {
        method: 'POST', body: { itemId: item.id, dialectId: dialect, answer: choice },
      })
      addQuiz({ itemId: item.id, dialectId: dialect, correct: reply.correct })
      setResult(reply)
      onAnswer(reply)
    } catch (cause) { setError(message(cause)) }
    finally { setBusy(false) }
  }

  return <div className="panel quiz-card">
    <div className="card-title"><span className={`tile-icon ${listening ? 'green' : 'gold'}`}>
      {listening ? <Headphones size={22} /> : <Lightbulb size={22} />}</span><h2>{listening ? '聽力測驗' : '詞彙選擇'}</h2></div>
    <fieldset disabled={busy || !!result || userLoading}>
      <legend>{item.prompt}</legend>
      {!listening && <p className="practice-term">{item.term}</p>}
      {listening && <AudioButton url={item.audioUrl} label="播放聽力題目" />}
      <div className="quiz-options">{item.options.map((option, index) => {
        const correct = result?.answer === option
        return <label className={`quiz-option ${choice === option ? 'chosen' : ''} ${correct ? 'correct' : ''}`} key={option}>
          <input type="radio" name={item.id} checked={choice === option} onChange={() => setChoice(option)} value={option} />
          <span className="option-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span>
          {correct && <Check size={18} />}
        </label>
      })}</div>
    </fieldset>
    {error && <Problem error={error} />}
    {result ? <div className={`feedback ${result.correct ? '' : 'try-again'}`} role="status">
      <strong>{result.correct ? <Check size={18} /> : <CircleAlert size={18} />}{result.correct ? '答對了！' : `正確答案是「${result.answer}」`}</strong>
      <p>{result.explanation}</p>
    </div> : <button className="button primary" disabled={!choice || busy || userLoading} onClick={() => void submit()}>
      {busy ? '送出中…' : '確認答案'}<ArrowRight size={17} />
    </button>}
    <Source url={item.sourceUrl} status={item.reviewStatus} license={item.license} />
  </div>
}

export function QuizSequence({ items, label }: { items: PracticeItem[]; label: string }) {
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<QuizResult[]>([])
  if (!items.length) return <Empty>此腔調暫無可用的題目。</Empty>
  if (index === items.length) return <section className="panel quiz-done">
    <span className="tile-icon gold"><Trophy size={25} /></span><h2>{label}完成！</h2>
    <p>答對 {results.filter((entry) => entry.correct).length}／{items.length} 題。</p>
    <button className="button soft" onClick={() => { setIndex(0); setResults([]) }}><RotateCcw size={16} />再玩一次</button>
  </section>
  const item = items[index]
  return <div className="quiz-sequence">
    <div className="quiz-progress">
      <span>第 {index + 1}／{items.length} 題</span>
      <progress className="progress-bar" max={items.length} value={results.length} aria-label="答題進度" />
    </div>
    <Question key={item.id} item={item} onAnswer={(result) => setResults((previous) => [...previous, result])} />
    {results.length > index && <button className="button soft next-question" onClick={() => setIndex(index + 1)}>
      {index + 1 === items.length ? '查看結果' : '下一題'}<ArrowRight size={17} /></button>}
  </div>
}

export function ChallengePage() {
  const { dialect, progress } = useSession()
  const quiz = useApi<{ day: string; items: PracticeItem[] }>(`/practice/daily?dialect=${dialect}`)
  const total = dailyCount(progress.daily)
  return <>
    <Heading title="每日闖關" subtitle="用三道短題練習客語，聽一聽，也想一想。" />
    <div className="detail-grid">
      <DataState query={quiz}>
        {quiz.data && <QuizSequence key={`${dialect}-${quiz.data.day}`} label="今日闖關" items={quiz.data.items} />}
      </DataState>
      <aside className="panel achievement">
        <div className="card-title"><span className="tile-icon peach"><Trophy size={22} /></span><h2>今日任務</h2></div>
        <p>已完成 {total}／3 項任務</p>
        <progress className="progress-bar" max={3} value={total} aria-label="今日任務進度" />
        <ul className="achievement-list">
          <li>{progress.daily.lessonCount > 0 ? '✓' : '○'} 完成一堂課</li>
          <li>{progress.daily.quizCount >= 3 ? '✓' : '○'} 回答三道題</li>
          <li>{progress.daily.speechCount > 0 ? '✓' : '○'} 練習一次口說</li>
        </ul>
        {total === 3 && <p className="feedback">獲得今日成就「客語行動派」！</p>}
        <Link className="subtle-link" to="/lessons">前往情境課程<ArrowRight size={16} /></Link>
      </aside>
    </div>
  </>
}
