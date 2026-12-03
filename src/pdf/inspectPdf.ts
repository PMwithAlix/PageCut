import { open, stat } from 'node:fs/promises'
import path from 'node:path'
import { LIMITS } from '@shared/constants'
import { AppError, toAppError } from '@shared/errors'

export function assertPdfPath(input: unknown): string {
  if (typeof input !== 'string' || input.length === 0 || input.length > 4096 || input.includes('\0')) {
    throw new AppError('not_pdf', 'The file path is not valid.')
  }
  const resolved = path.resolve(input)
  if (!resolved.toLowerCase().endsWith('.pdf')) throw new AppError('not_pdf', 'The file is not a PDF.')
  return resolved
}

export async function inspectPdfFile(filePath: string): Promise<{ path: string; size: number; name: string }> {
  const resolved = assertPdfPath(filePath)
  let info: Awaited<ReturnType<typeof stat>>
  try {
    info = await stat(resolved)
  } catch (error) {
    throw toAppError(error)
  }
  if (!info.isFile()) throw new AppError('not_pdf', 'The path is not a file.')
  if (info.size <= 0) throw new AppError('empty', 'The PDF file is empty.')
  if (info.size > LIMITS.maxFileBytes) throw new AppError('too_large', 'The PDF is larger than the supported limit.')

  const header = Buffer.alloc(1024)
  const handle = await open(resolved, 'r')
  try {
    const { bytesRead } = await handle.read(header, 0, header.length, 0)
    const text = header.subarray(0, bytesRead).toString('latin1')
    if (!text.includes('%PDF-')) throw new AppError('not_pdf', 'The file does not look like a PDF.')
  } catch (error) {
    if (error instanceof AppError) throw error
    throw toAppError(error)
  } finally {
    await handle.close()
  }

  return { path: resolved, size: info.size, name: path.basename(resolved) }
}
