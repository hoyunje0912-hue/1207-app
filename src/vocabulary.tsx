import { useDeferredValue, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Search } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useApi } from './api.js'
import { Categories } from './lessons.js'
import { useSession } from './state.js'
import type { Word } from './types.js'
import { AudioButton, DataState, Empty, FavoriteButton, Heading, Source, theme } from './ui.js'

function WordCard({ word, detail = false }: { word: Word; detail?: boolean }) {
  const { form } = word
  return <article className="panel vocabulary-card">
    <div className="word-card-top">
      <div className="button-row">
        <span className={`tag ${theme(word.scenarioId).color}`}>{word.scenarioName}</span>
        {detail && <span className="tag green">{form.dialectId === 'hailu' ? '海陸腔' : '四縣腔'}</span>}
      </div>
      <div className="button-row"><AudioButton url={form.audioUrl} compact label={`播放${form.term}`} />
        <FavoriteButton word={word} /></div>
    </div>
    <h2 lang="hak-TW">{form.term}</h2>
    <p className="phonetic">{form.pinyin}</p>
    <p className="meaning">{word.meaning}</p>
    {form.exampleHakka && <div className="captions">
      <div><strong lang="hak-TW">{form.exampleHakka}</strong><span>{form.exampleMandarin}</span></div>
      {detail && form.exampleAudioUrl && <AudioButton url={form.exampleAudioUrl} label="播放例句" />}
    </div>}
    <div className="word-card-bottom">
      <Source url={form.sourceUrl} status={form.reviewStatus} license={detail ? form.license : undefined} />
      {!detail && <Link className="subtle-link" to={`/vocabulary/${word.id}`} aria-label={`查看${form.term}的詞彙詳情`}>詳情<ArrowUpRight size={15} /></Link>}
    </div>
  </article>
}

export function VocabularyPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const query = useDeferredValue(search.trim())
  const { dialect, progress } = useSession()
  const category = params.get('scenario') || ''
  const favoritesOnly = params.get('view') === 'favorites'
  const words = useApi<Word[]>(`/vocabulary?${new URLSearchParams({
    dialect, q: query, ...(category ? { scenario: category } : {}),
  })}`)
  const filtered = (words.data ?? []).filter((word) => !favoritesOnly || progress.favorites.some(
    (entry) => word.id === entry.vocabId && dialect === entry.dialectId,
  ))
  return <>
    <Heading title="客語詞庫" subtitle="查一個詞、聽一次發音，把想說的話存起來。" />
    <div className="vocab-toolbar">
      <label className="search-field"><Search size={20} /><input type="search" value={search} maxLength={100}
        onChange={(event) => setSearch(event.target.value)} placeholder="搜尋華語、客語或拼音" aria-label="搜尋客語詞庫" /></label>
      <button className={`chip ${favoritesOnly ? 'selected' : ''}`} aria-pressed={favoritesOnly}
        onClick={() => setParams({ ...(category ? { scenario: category } : {}), ...(!favoritesOnly ? { view: 'favorites' } : {}) })}>
        只看收藏
      </button>
    </div>
    <Categories selected={category} onSelect={(id) => setParams({
      ...(id ? { scenario: id } : {}), ...(favoritesOnly ? { view: 'favorites' } : {}),
    })} />
    <DataState query={words}>
      <p className="result-count" role="status">共 {filtered.length} 筆詞彙</p>
      {filtered.length ? <div className="word-grid">{filtered.map((word) => <WordCard key={word.form.id} word={word} />)}</div>
        : <Empty>{favoritesOnly ? '這個腔調與分類目前沒有符合的收藏。' : '找不到符合的詞彙，試試其他關鍵字。'}</Empty>}
    </DataState>
  </>
}

export function WordPage() {
  const { id = '' } = useParams()
  const { dialect: preferred } = useSession()
  const [params] = useSearchParams()
  const selected = params.get('dialect')
  const dialect = selected === 'sixian' || selected === 'hailu' ? selected : preferred
  const word = useApi<Word>(`/vocabulary/${encodeURIComponent(id)}?dialect=${dialect}`)
  return <>
    <Link className="back-link" to="/vocabulary"><ArrowLeft size={17} />返回詞庫</Link>
    <Heading title="詞彙詳情" />
    <DataState query={word}>{word.data && <div className="narrow"><WordCard key={word.data.form.id} word={word.data} detail /></div>}</DataState>
  </>
}
