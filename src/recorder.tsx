import { useEffect, useRef, useState } from 'react'
import { AudioLines, Check, Mic, Square, Trash2 } from 'lucide-react'
import { api, message, useApi } from './api.js'
import { useSession } from './state.js'
import type { PracticeItem, SpeechResult } from './types.js'
import { AudioButton, Problem, Source } from './ui.js'

type Capture = {
  recorder: MediaRecorder; stream: MediaStream; audio?: AudioContext; timer?: number;
  startedAt: number; peak: number;
}
type Recording = { blob: Blob; url: string; durationMs: number; warning?: string }
const recordLimit = 30_000

function release(capture: Capture) {
  window.clearInterval(capture.timer)
  capture.stream.getTracks().forEach((track) => track.stop())
  void capture.audio?.close().catch(() => undefined)
}

function encode(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(new Error('無法讀取錄音檔案'))
    reader.readAsDataURL(blob)
  })
}

export function Recorder({ item }: { item: PracticeItem }) {
  const settings = useApi<{ speechEnabled: boolean }>('/settings')
  const { dialect, addSpeech, userLoading } = useSession()
  const current = useRef<Capture | null>(null)
  const objectUrl = useRef<string | null>(null)
  const mounted = useRef(true)
  const [stage, setStage] = useState<'ready' | 'permission' | 'recording'>('ready')
  const [elapsed, setElapsed] = useState(0)
  const [recording, setRecording] = useState<Recording>()
  const [result, setResult] = useState<SpeechResult>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canEvaluate = settings.data?.speechEnabled === true && item.reviewStatus === 'verified'

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      const capture = current.current
      if (capture) {
        capture.recorder.onstop = null
        if (capture.recorder.state !== 'inactive') capture.recorder.stop()
        release(capture)
      }
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    }
  }, [])

  function clearRecording() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = null
    setRecording(undefined)
    setResult(undefined)
    setError('')
  }

  function stop() {
    const capture = current.current
    if (capture?.recorder.state === 'recording') {
      window.clearInterval(capture.timer)
      capture.recorder.stop()
    }
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('錄音需要支援 MediaRecorder 的瀏覽器，並使用 HTTPS 或 localhost。')
      return
    }
    setStage('permission')
    setError('')
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      if (!mounted.current) { stream.getTracks().forEach((track) => track.stop()); return }
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((value) => MediaRecorder.isTypeSupported(value))
      const recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 64_000 } : undefined)
      const capture: Capture = { recorder, stream, startedAt: performance.now(), peak: 0 }
      current.current = capture
      const chunks: Blob[] = []
      let analyser: AnalyserNode | undefined
      const samples = new Float32Array(2048)
      if (window.AudioContext) {
        try {
          capture.audio = new AudioContext()
          analyser = capture.audio.createAnalyser()
          capture.audio.createMediaStreamSource(stream).connect(analyser)
          void capture.audio.resume().catch(() => undefined)
        } catch { analyser = undefined }
      }
      let failed = false
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onerror = () => {
        failed = true
        release(capture)
        current.current = null
        setStage('ready')
        setError('錄音中斷，請檢查麥克風後再試一次。')
      }
      recorder.onstop = () => {
        const durationMs = Math.min(35_000, Math.round(performance.now() - capture.startedAt))
        release(capture)
        current.current = null
        setStage('ready')
        if (failed) return
        const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || 'audio/webm' })
        if (durationMs < 350 || blob.size < 150) {
          setError('錄音太短或沒有收到音訊，請再多說一句。')
          return
        }
        const url = URL.createObjectURL(blob)
        objectUrl.current = url
        setRecording({ blob, url, durationMs,
          warning: analyser && capture.peak < 0.015 ? '收音偏小，建議靠近麥克風或換個安靜位置再錄一次。' : undefined,
        })
      }
      recorder.start(200)
      clearRecording()
      setElapsed(0)
      setStage('recording')
      capture.timer = window.setInterval(() => {
        if (analyser) {
          analyser.getFloatTimeDomainData(samples)
          for (const value of samples) capture.peak = Math.max(capture.peak, Math.abs(value))
        }
        const now = performance.now() - capture.startedAt
        setElapsed(now)
        if (now >= recordLimit) stop()
      }, 100)
    } catch (cause) {
      if (current.current) { release(current.current); current.current = null }
      else stream?.getTracks().forEach((track) => track.stop())
      if (!mounted.current) return
      setStage('ready')
      const name = cause instanceof DOMException ? cause.name : ''
      setError(name === 'NotAllowedError' ? '麥克風權限尚未開啟。請從瀏覽器的網站設定允許麥克風。'
        : name === 'NotFoundError' ? '找不到麥克風，請確認裝置已連接。' : '無法啟動錄音，請確認麥克風可用後重試。')
    }
  }

  async function submit(evaluate: boolean) {
    if (!recording) return
    setBusy(true)
    setError('')
    try {
      const audio = evaluate ? { audioBase64: await encode(recording.blob), mimeType: recording.blob.type } : {}
      const response = await api<SpeechResult>('/practice/speech-evaluate', {
        method: 'POST', body: { itemId: item.id, dialectId: dialect, durationMs: recording.durationMs, ...audio },
      })
      if (mounted.current) setResult(response)
      addSpeech({ itemId: item.id, dialectId: dialect, durationMs: recording.durationMs, score: response.score, status: response.status })
    } catch (cause) { if (mounted.current) setError(message(cause)) }
    finally { if (mounted.current) setBusy(false) }
  }

  return <section className="panel record-card">
    <span className="tile-icon peach"><Mic size={23} /></span>
    <h2>聽完，換你說</h2>
    <p className="practice-term">{item.form?.term}</p>
    <p className="phonetic">{item.form?.pinyin}</p>
    <AudioButton url={item.audioUrl} />
    <div className="record-area">
      {stage === 'recording' ? <>
        <p className="recording-label" role="status"><span /> 正在錄音</p>
        <p className="timer">0:{String(Math.min(30, Math.floor(elapsed / 1000))).padStart(2, '0')}</p>
        <button className="button primary" onClick={stop}><Square size={16} fill="currentColor" />停止錄音</button>
      </> : <>
        {recording && <><p className="muted">重聽這次錄音</p>
          <audio key={recording.url} controls src={recording.url} aria-label="重聽錄音" />
          {recording.warning && <p className="warning small" role="status">{recording.warning}</p>}</>}
        <div className="button-row center">
          <button className="button primary" onClick={() => void start()} disabled={stage === 'permission' || busy}>
            <Mic size={17} />{stage === 'permission' ? '等待麥克風授權…' : recording ? '重新錄音' : '開始錄音'}</button>
          {recording && <button className="button outline" onClick={clearRecording} disabled={busy}><Trash2 size={17} />刪除錄音</button>}
        </div>
      </>}
      {error && <Problem error={error} />}
      {recording && !result && <div className="button-row center">
        <button className="button soft" disabled={busy || userLoading} onClick={() => void submit(false)}><Check size={17} />儲存練習</button>
        {canEvaluate && <button className="button outline" disabled={busy || !!recording.warning || userLoading}
          onClick={() => void submit(true)}><AudioLines size={17} />上傳錄音並評估</button>}
      </div>}
      {busy && <p role="status" className="small muted">處理練習紀錄中…</p>}
      {result && <div className="feedback" role="status">
        {result.score !== null && <strong>發音評估 {result.score} 分</strong>}
        {result.transcript && <p>辨識文字 {result.transcript}</p>}
        {result.confidence !== null && <p>辨識信心度 {(result.confidence * 100).toFixed(0)}%</p>}
        <p>{result.feedback}</p>
      </div>}
      <p className="small muted">{canEvaluate
        ? '選擇評估時才會傳送音訊給語音服務。練習紀錄只儲存結果與錄音長度。'
        : '目前提供錄音與重聽。音訊留在此頁，練習紀錄只儲存錄音長度與狀態。'}</p>
    </div>
    <Source url={item.sourceUrl} status={item.reviewStatus} license={item.license} />
  </section>
}
