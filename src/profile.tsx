import { useState, type FormEvent } from 'react'
import { BookOpen, Flame, Heart, LogIn, LogOut, Mic, Settings2, Trophy, UserRound } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, message } from './api.js'
import { useSession } from './state.js'
import type { Account } from './types.js'
import { AccentSelect, Empty, Heading, Loading, Problem, Section } from './ui.js'

export function AuthPage() {
  const [params, setParams] = useSearchParams()
  const register = params.get('mode') === 'register'
  const { user, setAccount, dialect, userLoading } = useSession()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  if (userLoading) return <Loading />
  if (user) return <Navigate to="/profile" replace />
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true); setError('')
    try {
      const data = await api<{ user: Account }>(`/auth/${register ? 'register' : 'login'}`, {
        method: 'POST', body: { ...fields, dialectId: dialect },
      })
      setAccount(data.user)
      navigate('/profile', { replace: true })
    } catch (cause) { setError(message(cause)) }
    finally { setBusy(false) }
  }
  return <section className="panel auth-panel">
    <span className="tile-icon peach"><UserRound size={24} /></span>
    <Heading title={register ? '建立學習帳號' : '登入講客啦'} subtitle="跨裝置保存課程進度、收藏與練習紀錄。" />
    <form className="form" onSubmit={(event) => void submit(event)} key={String(register)}>
      {register && <label>暱稱<input name="name" required maxLength={40} autoComplete="nickname" /></label>}
      <label>電子郵件<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
      <label>密碼<input name="password" type="password" required minLength={register ? 10 : undefined}
        maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} />
        {register && <span className="muted small">至少 10 個字元</span>}</label>
      {error && <Problem error={error} />}
      <button className="button primary" disabled={busy}><LogIn size={17} />{busy ? '處理中…' : register ? '註冊' : '登入'}</button>
    </form>
    <div className="auth-links">
      <button className="link" onClick={() => { setError(''); setParams(register ? {} : { mode: 'register' }) }}>
        {register ? '已有帳號？登入' : '還沒有帳號？註冊'}
      </button>
      <Link to="/" className="link">以訪客繼續</Link>
    </div>
  </section>
}

const formatDate = (date: string) => new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(date))

export function ProfilePage() {
  const { user, setAccount, userLoading, userError, retryUser, progress, progressError, progressLoading, reload } = useSession()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('lessons')
  async function changeName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    try {
      setBusy(true); setError(''); setNotice('')
      setAccount((await api<{ user: Account }>('/me', { method: 'PATCH', body: { name } })).user)
      setNotice('暱稱已更新。')
    } catch (cause) { setError(message(cause)) }
    finally { setBusy(false) }
  }
  async function logout() {
    try {
      setBusy(true); setError(''); setNotice('')
      await api('/auth/logout', { method: 'POST', body: {} })
      setAccount(null)
    } catch (cause) { setError(message(cause)) }
    finally { setBusy(false) }
  }
  if (userLoading) return <Loading />
  if (userError) return <Problem error={userError} retry={retryUser} />
  return <>
    <Heading title="我的學習" subtitle="查看你練習過的句子和每一次開口的紀錄。" />
    <section className="panel account-panel">
      <div className="account-top">
        <span className="tile-icon peach"><UserRound size={25} /></span>
        <div><h2>{user?.name ?? '訪客學習者'}</h2><p className="muted">{user?.email ?? '訪客進度保存在這台裝置。'}</p></div>
        <div className="button-row">{user ? <>
          {user.role === 'admin' && <Link className="button soft" to="/admin"><Settings2 size={17} />教材管理</Link>}
          <button className="button outline" onClick={() => void logout()} disabled={busy}><LogOut size={17} />登出</button>
        </> : <Link className="button primary" to="/auth"><LogIn size={17} />登入／註冊</Link>}</div>
      </div>
      <div className="account-settings"><div><span className="field-label">偏好腔調</span><AccentSelect /></div>
        {user && <form className="profile-name" onSubmit={(event) => void changeName(event)} key={user.id}>
          <label>暱稱<input name="name" defaultValue={user.name} required maxLength={40} /></label>
          <button className="button outline" disabled={busy}>儲存</button>
        </form>}
      </div>
      {error && <Problem error={error} />}
      {notice && <p className="success" role="status">{notice}</p>}
    </section>
    {progressLoading ? <Loading /> : progressError ? <Problem error={progressError} retry={reload} /> : <>
      <div className="stat-row">
        {[
          { icon: Flame, color: 'peach', value: progress.streak, label: '連續學習天數' },
          { icon: BookOpen, color: 'green', value: progress.completed.length, label: '已完成課程' },
          { icon: Heart, color: 'rose', value: progress.favorites.length, label: '收藏詞彙' },
        ].map(({ icon: Icon, color, value, label }) => <div className="panel stat-card" key={label}>
          <span className={`tile-icon ${color}`}><Icon size={21} /></span><strong>{value}</strong><span>{label}</span>
        </div>)}
      </div>
      <Section title="學習紀錄">
        <div className="chip-row">
          {[['lessons', '已完成課程'], ['favorites', '收藏詞彙'], ['history', '練習歷史']].map(([key, label]) =>
            <button className={`chip ${tab === key ? 'selected' : ''}`} aria-pressed={tab === key} key={key} onClick={() => setTab(key)}>{label}</button>)}
        </div>
        {tab === 'lessons' && (progress.completed.length ? <ul className="panel history-list">
          {progress.completed.map((entry) => <li key={entry.lessonId}><BookOpen size={19} />
            <Link to={`/lessons/${entry.lessonId}`}>{entry.title}</Link><time>{formatDate(entry.completedAt)}</time></li>)}
        </ul> : <Empty>完成的課程會出現在這裡。</Empty>)}
        {tab === 'favorites' && (progress.favorites.length ? <ul className="panel history-list">
          {progress.favorites.map((entry) => <li key={`${entry.vocabId}-${entry.dialectId}`}><Heart size={19} />
            <Link to={`/vocabulary/${entry.vocabId}?dialect=${entry.dialectId}`}>{entry.term}</Link>
            <span className="muted">{entry.dialectId === 'sixian' ? '四縣腔' : '海陸腔'}</span></li>)}
        </ul> : <Empty>收藏的詞彙會出現在這裡。</Empty>)}
        {tab === 'history' && (progress.speech.length || progress.quiz.length ? <ul className="panel history-list">
          {[
            ...progress.speech.map((entry) => ({ id: entry.id, date: entry.createdAt, icon: Mic, label: `口說練習 · ${Math.round(entry.durationMs / 100) / 10} 秒`, value: entry.score === null ? '已記錄' : `${entry.score} 分` })),
            ...progress.quiz.map((entry) => ({ id: entry.id, date: entry.createdAt, icon: Trophy, label: '測驗答題', value: entry.correct ? '正確' : '待複習' })),
          ].sort((a, b) => b.date.localeCompare(a.date)).map(({ id, date, icon: Icon, label, value }) =>
            <li key={id}><Icon size={19} /><span>{label} · {value}</span><time>{formatDate(date)}</time></li>)}
        </ul> : <Empty>完成測驗或口說練習後，就能查看紀錄。</Empty>)}
      </Section>
    </>}
  </>
}
