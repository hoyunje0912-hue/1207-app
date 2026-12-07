import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from '../server/auth.js'
import { createSpeechAdapter } from '../server/speech.js'
import { dayKey, getStreak } from '../src/time.js'

const audio = { audioBase64: 'AA==', mimeType: 'audio/webm', reference: '食飯', dialectId: 'sixian', durationMs: 850 }
const settings = {
  SPEECH_ENABLED: 'true', SPEECH_PROVIDER_URL: 'https://example.com/asr',
  SPEECH_PROVIDER_TOKEN: 'test-only', SPEECH_PROVIDER_MODEL: 'test-adapter',
}

test('密碼用獨立隨機 salt 雜湊，錯誤密碼無法登入', async () => {
  const encoded = await hashPassword('good-password')
  assert.match(encoded, /^scrypt:[\da-f]{32}:[\da-f]{128}$/)
  assert.notEqual(encoded, await hashPassword('good-password'))
  assert.equal(await verifyPassword('good-password', encoded), true)
  assert.equal(await verifyPassword('wrong-password', encoded), false)
  assert.equal(await verifyPassword('good-password'), false)
})

test('學習日期跨過台北午夜，連續天數允許今天尚未學習', () => {
  assert.equal(dayKey(new Date('2026-12-07T16:00:00Z')), '2026-12-08')
  assert.equal(getStreak(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-08'), 3)
  assert.equal(getStreak(['2026-12-05', '2026-12-06'], '2026-12-08'), 0)
})

test('停用語音服務時不連線，回傳空分數', async () => {
  const adapter = createSpeechAdapter({}, async () => { throw new Error('不應呼叫遠端服務') })
  assert.equal(adapter.enabled, false)
  const result = await adapter.evaluate(audio)
  assert.equal(result.status, 'recorded')
  assert.equal(result.score, null)
  assert.equal(result.confidence, null)
})

test('語音轉接器只接受符合模型設定、格式及信心門檻的評估', async () => {
  const response = { transcript: '食飯', confidence: 0.96, score: 87, model: 'test-adapter', feedback: '測試回傳' }
  const valid = createSpeechAdapter(settings, async (_, request) => {
    assert.match(String(request?.body), /sixian/)
    return Response.json(response)
  })
  assert.equal((await valid.evaluate(audio)).score, 87)
  const low = createSpeechAdapter(settings, async () => Response.json({ ...response, confidence: 0.42 }))
  const failed = createSpeechAdapter(settings, async () => Response.json({ ...response, score: 900 }))
  const wrong = createSpeechAdapter(settings, async () => Response.json({ ...response, model: 'wrong-model' }))
  assert.equal((await low.evaluate(audio)).status, 'low_confidence')
  assert.equal((await low.evaluate(audio)).score, null)
  assert.equal((await failed.evaluate(audio)).status, 'unavailable')
  assert.equal((await wrong.evaluate(audio)).score, null)
})
