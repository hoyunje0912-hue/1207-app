import 'dotenv/config'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { z } from 'zod'
import { apiRouter } from './api.js'
import { connectDatabase } from './database.js'
import { HttpError } from './http.js'
import { createSpeechAdapter } from './speech.js'

const env = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  APP_ORIGIN: z.url().transform((value) => new URL(value).origin).optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
}).parse(process.env)

const { pool, db } = connectDatabase(env.DATABASE_URL)
const app = express()
app.disable('x-powered-by')
app.set('trust proxy', env.TRUST_PROXY)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'media-src': ["'self'", 'blob:', 'https:'],
      'upgrade-insecure-requests': null,
    },
  },
  strictTransportSecurity: process.env.NODE_ENV === 'production' ? undefined : false,
}))
app.use('/api', apiRouter(db, createSpeechAdapter(), process.env.NODE_ENV === 'production', env.APP_ORIGIN))

const web = resolve('dist/web')
if (existsSync(web)) {
  app.use('/assets', express.static(resolve(web, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
  app.use(express.static(web, { index: false, setHeaders(res, path) {
    if (path.endsWith('/sw.js') || path.endsWith('/index.html')) res.setHeader('Cache-Control', 'no-cache')
  } }))
  app.get(/.*/, (req, res) => {
    if (!req.accepts('html') || /\.[a-z0-9]+$/i.test(req.path)) return res.sendStatus(404)
    res.set('Cache-Control', 'no-cache').sendFile(resolve(web, 'index.html'))
  })
}

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) { res.status(error.status).json({ error: error.message }); return }
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: '請檢查輸入資料', fields: error.issues.map(({ path }) => path.join('.')) })
    return
  }
  if (error.status === 400 || error.status === 413) {
    res.status(error.status).json({ error: error.status === 413 ? '內容大小超過上限' : '請提供有效的 JSON' })
    return
  }
  if (error.status === 404) { res.sendStatus(404); return }
  console.error('伺服器錯誤', error.code ?? error.name)
  res.status(500).json({ error: '系統暫時無法處理，請稍後再試' })
}
app.use(errorHandler)

const server = app.listen(env.PORT, '0.0.0.0', () => console.log(`HakkaGo 正在監聽連接埠 ${env.PORT}`))
const stop = () => server.close(() => { void pool.end() })
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
