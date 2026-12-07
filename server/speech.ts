import { z } from 'zod'

export type SpeechInput = {
  dialectId: string; reference: string; audioBase64: string; mimeType: string; durationMs: number;
}
export type SpeechResult = {
  status: 'recorded' | 'unavailable' | 'low_confidence' | 'evaluated'
  score: number | null
  confidence: number | null
  transcript: string | null
  model: string | null
  feedback: string
}
export interface SpeechAdapter {
  enabled: boolean
  evaluate(input: SpeechInput): Promise<SpeechResult>
}

export function withoutScore(status: 'recorded' | 'unavailable' | 'low_confidence', feedback: string): SpeechResult {
  return { status, score: null, confidence: null, model: null, transcript: null, feedback }
}

const providerResponse = z.object({
  transcript: z.string().trim().min(1).max(1000),
  confidence: z.number().min(0).max(1),
  score: z.number().min(0).max(100),
  feedback: z.string().trim().min(1).max(2000),
  model: z.string().min(1).max(120),
})

export function createSpeechAdapter(env = process.env, request: typeof fetch = fetch): SpeechAdapter {
  if (env.SPEECH_ENABLED !== 'true') return {
    enabled: false,
    async evaluate() { return withoutScore('recorded', '語音評估目前未啟用。你可以重聽錄音，對照示範練習。') },
  }

  const provider = z.object({
    url: z.url().refine((value) => new URL(value).protocol === 'https:'),
    token: z.string().min(1),
    model: z.string().min(1).max(120),
    threshold: z.coerce.number().min(0.5).max(1),
  }).parse({
    url: env.SPEECH_PROVIDER_URL, token: env.SPEECH_PROVIDER_TOKEN,
    model: env.SPEECH_PROVIDER_MODEL, threshold: env.SPEECH_MIN_CONFIDENCE ?? '0.8',
  })

  return {
    enabled: true,
    async evaluate(input) {
      try {
        const response = await request(provider.url, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provider.token}` },
          body: JSON.stringify({ ...input, model: provider.model }),
        })
        if (!response.ok) throw new Error('語音服務回傳錯誤')
        const result = providerResponse.parse(await response.json())
        if (result.model !== provider.model) throw new Error('語音模型不符')
        if (result.confidence < provider.threshold) return {
          ...withoutScore('low_confidence', '這次辨識的信心度偏低。請在安靜的地方靠近麥克風，再試一次。'),
          confidence: result.confidence, model: result.model,
        }
        return { ...result, status: 'evaluated' }
      } catch {
        return withoutScore('unavailable', '語音服務暫時無法使用。你仍可重聽錄音，稍後再試。')
      }
    },
  }
}
