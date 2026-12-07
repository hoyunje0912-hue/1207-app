import { z } from 'zod'

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, '代碼請使用小寫英數字或連字號')
