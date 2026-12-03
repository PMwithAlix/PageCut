import { readFile, rm, stat, writeFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { replaceFile } from './replaceFile'
import { LIMITS } from '@shared/constants'
import { AppError, toAppError } from '@shared/errors'

export interface ExtractProgress {
  phase: 'load' | 'copy' | 'save' | 'verify'
  completed: number
  total: number
}

export interface ExtractHooks {
  shouldCancel?: () => boolean
  onProgress?: (progress: ExtractProgress) => void
}

export async function extractPdfBytes(input: Uint8Array, pages: number[], hooks: ExtractHooks = {}): Promise<Uint8Array> {
  try {
    return await extractPdfBytesUnchecked(input, pages, hooks)
  } catch (error) {
    if (error instanceof AppError) throw error
    if (includesEncryptMarker(input)) throw new AppError('encrypted', 'The PDF is encrypted.')
    throw new AppError('corrupt', 'The PDF could not be read.')
  }
}

async function extractPdfBytesUnchecked(input: Uint8Array, pages: number[], hooks: ExtractHooks): Promise<Uint8Array> {
  assertPageList(pages)
  throwIfCancelled(hooks)
  hooks.onProgress?.({ phase: 'load', completed: 0, total: pages.length })
  const source = await loadSource(input)
  const total = source.getPageCount()
  if (total < 1) throw new AppError('empty', 'The PDF has no pages.')
  for (const page of pages) {
    if (page > total) throw new AppError('invalid_range', `Page ${page} is outside 1-${total}.`)
  }

  const output = await PDFDocument.create()
  const indices = pages.map((page) => page - 1)
  const batchSize = 20
  for (let offset = 0; offset < indices.length; offset += batchSize) {
    throwIfCancelled(hooks)
    const slice = indices.slice(offset, offset + batchSize)
    const copied = await output.copyPages(source, slice)
    for (const page of copied) output.addPage(page)
    hooks.onProgress?.({
      phase: 'copy',
      completed: Math.min(offset + slice.length, indices.length),
      total: indices.length
    })
    await new Promise((resolve) => setImmediate(resolve))
  }

  copyDocumentInfo(source, output)
  output.setCreator('PageCut')
  if (!output.getSubject()) output.setSubject('Extracted by PageCut')
  throwIfCancelled(hooks)
  hooks.onProgress?.({ phase: 'save', completed: pages.length, total: pages.length })
  const saved = await output.save({ useObjectStreams: true })
  hooks.onProgress?.({ phase: 'verify', completed: pages.length, total: pages.length })
  await verifyOutput(source, saved, indices)
  return saved
}

export async function extractPdfFile(
  inputPath: string,
  outputPath: string,
  pages: number[],
  hooks: ExtractHooks = {}
): Promise<{ bytes: number; pageCount: number }> {
  const input = new Uint8Array(await readFile(inputPath))
  const saved = await extractPdfBytes(input, pages, hooks)
  const tempPath = `${outputPath}.part`
  try {
    await writeFile(tempPath, saved)
    await replaceFile(tempPath, outputPath)
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined)
    throw toAppError(error)
  }
  const info = await stat(outputPath)
  if (info.size <= 0) throw new AppError('write_failed', 'The output file is empty.')
  return { bytes: info.size, pageCount: pages.length }
}

async function loadSource(input: Uint8Array): Promise<PDFDocument> {
  try {
    const document = await PDFDocument.load(input, { updateMetadata: false })
    if (document.isEncrypted) throw new AppError('encrypted', 'The PDF is encrypted.')
    return document
  } catch (error) {
    if (error instanceof AppError) throw error
    const name = error instanceof Error ? error.name : ''
    const message = error instanceof Error ? error.message : ''
    if (name === 'EncryptedPDFError' || /encrypt/i.test(message) || includesEncryptMarker(input)) {
      throw new AppError('encrypted', 'The PDF is encrypted.')
    }
    throw new AppError('corrupt', 'The PDF could not be read.')
  }
}

async function verifyOutput(source: PDFDocument, bytes: Uint8Array, indices: number[]): Promise<void> {
  let check: PDFDocument
  try {
    check = await PDFDocument.load(bytes, { updateMetadata: false })
  } catch {
    throw new AppError('verify_failed', 'The output PDF could not be opened.')
  }
  if (check.isEncrypted) throw new AppError('verify_failed', 'The output PDF is not a normal document.')
  if (check.getPageCount() !== indices.length) {
    throw new AppError('verify_failed', 'The output page count does not match the selection.')
  }
  for (let index = 0; index < indices.length; index += 1) {
    const sourcePage = source.getPage(indices[index])
    const outputPage = check.getPage(index)
    const sourceSize = sourcePage.getSize()
    const outputSize = outputPage.getSize()
    if (Math.abs(sourceSize.width - outputSize.width) > 1.5 || Math.abs(sourceSize.height - outputSize.height) > 1.5) {
      throw new AppError('verify_failed', 'An output page size does not match the source.')
    }
    if (normalizeAngle(sourcePage.getRotation().angle) !== normalizeAngle(outputPage.getRotation().angle)) {
      throw new AppError('verify_failed', 'An output page rotation does not match the source.')
    }
  }
}

function copyDocumentInfo(source: PDFDocument, output: PDFDocument): void {
  try {
    const title = cleanMeta(source.getTitle())
    const author = cleanMeta(source.getAuthor())
    if (title) output.setTitle(title)
    if (author) output.setAuthor(author)
  } catch {
    // Metadata is optional. Page content is the contract.
  }
}

function assertPageList(pages: number[]): void {
  if (!Array.isArray(pages) || pages.length === 0) throw new AppError('invalid_range', 'No pages were selected.')
  if (pages.length > LIMITS.maxExportPages) throw new AppError('invalid_range', 'Too many pages were requested.')
  for (const page of pages) {
    if (!Number.isInteger(page) || page < 1) throw new AppError('invalid_range', 'A page number is invalid.')
  }
}

function throwIfCancelled(hooks: ExtractHooks): void {
  if (hooks.shouldCancel?.()) throw new AppError('cancelled', 'The export was cancelled.')
}

function includesEncryptMarker(input: Uint8Array): boolean {
  const marker = Buffer.from('/Encrypt')
  const head = Buffer.from(input.subarray(0, Math.min(input.length, 65_536)))
  const tail = Buffer.from(input.subarray(Math.max(0, input.length - 65_536)))
  return head.includes(marker) || tail.includes(marker)
}

function cleanMeta(value: string | undefined): string | undefined {
  if (!value) return undefined
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim()
  return cleaned ? cleaned.slice(0, 180) : undefined
}

function normalizeAngle(angle: number): number {
  return ((Math.round(angle) % 360) + 360) % 360
}
