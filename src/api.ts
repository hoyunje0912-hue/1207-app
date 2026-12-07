import { useCallback, useEffect, useState } from 'react'

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: options.method,
    credentials: 'same-origin',
    headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  })
  const json = await response.json().catch(() => null)
  if (!response.ok) throw new Error(json?.error ?? '伺服器暫時無法連線')
  if (json === null) throw new Error('伺服器未回傳資料')
  return json as T
}

export function message(error: unknown) {
  if (error instanceof TypeError) return '目前無法連線，請確認網路後再試一次。'
  return error instanceof Error ? error.message : '操作失敗，請再試一次。'
}

export function useApi<T>(path: string | null) {
  const [snapshot, setSnapshot] = useState<{ path: string; data?: T; error?: string }>()
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => {
    setSnapshot(undefined)
    setAttempt((value) => value + 1)
  }, [])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api<T>(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setSnapshot({ path, data }) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setSnapshot({ path, error: message(error) })
      })
    return () => controller.abort()
  }, [path, attempt])
  const current = snapshot?.path === path ? snapshot : undefined
  return { data: current?.data, error: current?.error, loading: !!path && !current, reload }
}

export function stored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) as T : fallback
  } catch { return fallback }
}

export function store<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage can be unavailable */ }
}
