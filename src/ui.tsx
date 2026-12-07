import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, BriefcaseBusiness, Check, ChevronDown, CircleAlert, Coffee, Heart, House, ShoppingBag, TrainFront, Volume2, VolumeX } from 'lucide-react'
import { message, useApi } from './api.js'
import { useSession } from './state.js'
import type { Dialect, DialectId, Word } from './types.js'

export const themes = {
  life: { icon: Coffee, color: 'peach', summary: '把客語帶進日常' },
  commute: { icon: TrainFront, color: 'green', summary: '通勤時聽一段' },
  work: { icon: BriefcaseBusiness, color: 'gold', summary: '讓客語走進職場' },
  family: { icon: House, color: 'rose', summary: '和家人多聊一句' },
  shopping: { icon: ShoppingBag, color: 'lavender', summary: '逛市場也能練習' },
}
export function theme(id: string) { return themes[id as keyof typeof themes] ?? themes.life }

export function Loading() {
  return <div className="state loading" role="status"><span className="spinner" aria-hidden="true" />載入中…</div>
}

export function Problem({ error, retry }: { error: string; retry?: () => void }) {
  return <div className="state problem" role="alert"><CircleAlert size={19} /><span>{error}</span>
    {retry && <button className="link" onClick={retry}>重試</button>}</div>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="state empty"><BookOpen size={20} />{children}</div>
}

export function DataState({ query, children }: {
  query: { loading: boolean; error?: string; reload: () => void }; children: ReactNode;
}) {
  if (query.loading) return <Loading />
  if (query.error) return <Problem error={query.error} retry={query.reload} />
  return children
}

export function AccentSelect() {
  const { dialect, setDialect, userLoading } = useSession()
  const accents = useApi<Dialect[]>('/dialects')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = accents.data ?? [{ id: 'sixian', name: '四縣腔' }, { id: 'hailu', name: '海陸腔' }]
  return <div className="accent-area">
    <label className="accent-control">
      <span className="accent-mark"><span /><span /><span /></span>
      <select value={dialect} disabled={busy || userLoading} aria-label="偏好客語腔調" onChange={async (event) => {
        setError('')
        setBusy(true)
        try { await setDialect(event.target.value as DialectId) } catch (err) { setError(message(err)) }
        finally { setBusy(false) }
      }}>
        {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <ChevronDown size={13} aria-hidden="true" />
    </label>
    {error && <span className="accent-error" role="alert">{error}</span>}
  </div>
}

let activeAudio: HTMLAudioElement | undefined
export function AudioButton({ url, label = '播放示範發音', compact = false, onPlayed }: {
  url?: string | null; label?: string; compact?: boolean; onPlayed?: () => void;
}) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => {
    audio.current?.pause()
    audio.current = null
  }, [url])
  if (!url) return compact ? null : <p className="muted small">此腔調暫無示範音檔。</p>
  async function toggle() {
    if (!url) return
    setError('')
    if (audio.current && !audio.current.paused) { audio.current.pause(); return }
    const player = new Audio(url)
    audio.current = player
    player.onpause = () => setPlaying(false)
    player.onended = () => { setPlaying(false); onPlayed?.() }
    activeAudio?.pause()
    activeAudio = player
    try { await player.play(); setPlaying(true) }
    catch { setError('音檔暫時無法播放。請重試。') }
  }
  return <div className="audio-button">
    <button className={compact ? 'icon-btn audio-icon' : 'button soft'} type="button"
      aria-label={playing ? '暫停播放' : label} title={playing ? '暫停播放' : label} onClick={() => void toggle()}>
      {playing ? <VolumeX size={18} /> : <Volume2 size={18} />}
      {!compact && (playing ? '暫停播放' : label)}
    </button>
    {error && <span className="error-text small" role="alert">{error}</span>}
  </div>
}

export function FavoriteButton({ word }: { word: Word }) {
  const { progress, favorite, userLoading, progressLoading } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = progress.favorites.some((entry) => entry.vocabId === word.id && entry.dialectId === word.form.dialectId)
  return <div className="audio-button">
    <button className={`icon-btn favorite ${active ? 'is-favorite' : ''}`} type="button"
      aria-label={active ? '取消收藏' : '收藏詞彙'} title={active ? '取消收藏' : '收藏詞彙'}
      aria-pressed={active} disabled={busy || userLoading || progressLoading} onClick={async () => {
        setBusy(true)
        setError('')
        try { await favorite(word) } catch (err) { setError(message(err)) } finally { setBusy(false) }
      }}><Heart size={19} fill={active ? 'currentColor' : 'none'} /></button>
    {error && <span className="error-text small" role="alert">{error}</span>}
  </div>
}

export function Source({ url, status, license }: { url: string; status: string; license?: string }) {
  return <div className="source">
    <span className={`tag ${status === 'verified' ? 'green' : 'gold'}`}>{status === 'verified' && <Check size={13} />}
      {status === 'verified' ? '已核對來源' : '開發示範・待審核'}
    </span>
    <a href={url} target="_blank" rel="noopener noreferrer">內容來源 ↗</a>
    {license && <span>{license}</span>}
  </div>
}

export function Heading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

export function Section({ title, link, label, children }: { title: string; link?: string; label?: string; children: ReactNode }) {
  return <section className="section"><div className="section-heading"><h2>{title}</h2>
    {link && <Link className="subtle-link" to={link}>{label ?? '查看全部'}<ArrowRight size={15} /></Link>}</div>{children}</section>
}
