export type ErrorCode =
  | 'not_pdf'
  | 'empty'
  | 'too_large'
  | 'too_many_pages'
  | 'encrypted'
  | 'corrupt'
  | 'no_access'
  | 'not_found'
  | 'disk_full'
  | 'invalid_range'
  | 'cancelled'
  | 'write_failed'
  | 'verify_failed'
  | 'busy'
  | 'no_session'
  | 'unknown'

export class AppError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  const err = error as { code?: string }
  if (err?.code === 'ENOSPC') return new AppError('disk_full', 'Not enough disk space.')
  if (err?.code === 'EACCES' || err?.code === 'EPERM') return new AppError('no_access', 'Access to the path was denied.')
  if (err?.code === 'ENOENT') return new AppError('not_found', 'The file was not found.')
  if (err?.code === 'EBUSY') return new AppError('write_failed', 'The file is in use.')
  const name = error instanceof Error ? error.name : 'Error'
  if (name === 'EncryptedPDFError') return new AppError('encrypted', 'The PDF is encrypted.')
  const message = error instanceof Error ? error.message : 'Unknown error'
  return new AppError('unknown', sanitizeDetail(message))
}

export function sanitizeDetail(value: string): string {
  return value.replace(/[\u0000-\u001F]/g, ' ').trim().slice(0, 300)
}
