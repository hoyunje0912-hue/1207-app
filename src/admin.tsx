import { useState, type FormEvent } from 'react'
import { ArrowLeft, Save } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, message, useApi } from './api.js'
import { useSession } from './state.js'
import { DataState, Heading, Loading, Problem } from './ui.js'

type ResourceType = 'lessons' | 'vocabulary' | 'forms'
type Entry = { id: string; title?: string; meaning?: string; forms?: Entry[]; dialectId?: string }
type Payload = { lessons: Entry[]; words: Entry[] }
const sourceUrl = 'https://hakkadict.moe.edu.tw/'
const defaults = {
  lessons: { scenarioId: 'life', title: '', description: '', minutes: 5, position: 0,
    sourceUrl, reviewStatus: 'demo', published: false, media: [], wordIds: [] },
  vocabulary: { scenarioId: 'life', meaning: '', sourceUrl, reviewStatus: 'demo', position: 0 },
  forms: { term: '', pinyin: '', exampleHakka: null, exampleMandarin: null,
    exampleAudioUrl: null, audioUrl: null, sourceUrl, license: '', reviewStatus: 'demo' },
}

export function AdminPage() {
  const { user, userLoading } = useSession()
  const content = useApi<Payload>(user?.role === 'admin' ? '/admin/content' : null)
  const [type, setType] = useState<ResourceType>('lessons')
  const [selected, setSelected] = useState('')
  const [entryId, setEntryId] = useState('')
  const [dialect, setDialect] = useState('sixian')
  const [value, setValue] = useState(JSON.stringify(defaults.lessons, null, 2))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  if (userLoading) return <Loading />
  if (user?.role !== 'admin') return <Problem error="這個頁面需要教材管理權限。" />
  const choices = (type === 'lessons' ? content.data?.lessons : content.data?.words) ?? []

  function populate() {
    const entry = choices.find((item) => item.id === selected)
    const data = type === 'forms' ? entry?.forms?.find((item) => item.dialectId === dialect) : entry
    const fields = Object.keys(defaults[type])
    const object = data ? Object.fromEntries(Object.entries(data).filter(([key]) => fields.includes(key))) : defaults[type]
    setEntryId(entry?.id ?? '')
    setValue(JSON.stringify(object, null, 2))
    setNotice(entry && !data ? '此腔調尚無資料，已載入新增範本。' : '')
    setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(''); setNotice('')
    let body: unknown
    try { body = JSON.parse(value) } catch { setError('請檢查 JSON 的格式。'); return }
    setBusy(true)
    try {
      const id = encodeURIComponent(entryId)
      await api(type === 'forms' ? `/admin/vocabulary/${id}/dialects/${dialect}` : `/admin/${type}/${id}`,
        { method: 'PUT', body })
      setNotice('教材已儲存。')
      content.reload()
    } catch (cause) { setError(message(cause)) }
    finally { setBusy(false) }
  }

  return <>
    <Link className="back-link" to="/profile"><ArrowLeft size={17} />返回我的學習</Link>
    <Heading title="教材管理" subtitle="新增或修改課程、詞彙與發音。發布前請核對內容、腔調與授權。" />
    <section className="panel admin-panel">
      <div className="form-row">
        <label>內容類型<select value={type} onChange={(event) => {
          const next = event.target.value as ResourceType
          setType(next); setSelected(''); setEntryId(''); setValue(JSON.stringify(defaults[next], null, 2)); setError(''); setNotice('')
        }}>
          <option value="lessons">課程</option><option value="vocabulary">詞彙</option><option value="forms">腔調與發音</option>
        </select></label>
        {type === 'forms' && <label>腔調<select value={dialect} onChange={(event) => {
          setDialect(event.target.value); setEntryId(''); setValue(JSON.stringify(defaults.forms, null, 2)); setError(''); setNotice('')
        }}>
          <option value="sixian">四縣腔</option><option value="hailu">海陸腔</option>
        </select></label>}
        <DataState query={content}>
          <label>現有內容<select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="">新增內容</option>
            {choices.map((item) => <option key={item.id} value={item.id}>{item.title ?? item.meaning} ({item.id})</option>)}
          </select></label>
          <button className="button outline" type="button" onClick={populate}>載入內容</button>
        </DataState>
      </div>
      <form className="form" onSubmit={(event) => void save(event)}>
        <label>識別代碼<input value={entryId} required pattern="[a-z0-9][a-z0-9\-]{0,79}" onChange={(event) => setEntryId(event.target.value)} /></label>
        <label>教材 JSON<textarea rows={15} value={value} onChange={(event) => setValue(event.target.value)} spellCheck={false} required /></label>
        <p className="small muted">reviewStatus 使用 demo 或 verified。發音媒體可輸入 HTTPS URL，課程下架請將 published 設為 false。</p>
        {error && <Problem error={error} />}
        {notice && <p className="success" role="status">{notice}</p>}
        <button className="button primary" disabled={busy}><Save size={17} />{busy ? '儲存中…' : '儲存教材'}</button>
      </form>
    </section>
  </>
}
