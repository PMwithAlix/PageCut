import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { extractPdfBytes, extractPdfFile } from '@pdf/extractPdf'
import { inspectPdfFile } from '@pdf/inspectPdf'
import { AppError } from '@shared/errors'

describe('pdf extraction', () => {
  it('extracts one page and keeps its text', async () => {
    const source = await makeBook(['Alpha', 'Beta', 'Gamma'])
    const output = await extractPdfBytes(source, [2])
    const doc = await PDFDocument.load(output)
    expect(doc.getPageCount()).toBe(1)
    expect(await readText(output)).toContain('Beta')
    expect(doc.getCreator()).toContain('PageCut')
  })

  it('extracts a range and an unsorted selection in the requested order', async () => {
    const source = await makeBook(['P1', 'P2', 'P3', 'P4', 'P5'])
    const range = await extractPdfBytes(source, [2, 3, 4])
    expect(await readText(range)).toEqual(['P2', 'P3', 'P4'])
    const manual = await extractPdfBytes(source, [5, 1, 3])
    expect(await readText(manual)).toEqual(['P5', 'P1', 'P3'])
  })

  it('preserves rotation and different page sizes', async () => {
    const doc = await PDFDocument.create()
    const font = await doc.embedFont(StandardFonts.Helvetica)
    const small = doc.addPage([200, 200])
    small.drawText('Small', { x: 20, y: 20, size: 16, font })
    const wide = doc.addPage([500, 220])
    wide.drawText('Wide', { x: 20, y: 20, size: 16, font })
    const turned = doc.addPage([240, 360])
    turned.setRotation(degrees(90))
    turned.drawText('Turned', { x: 20, y: 20, size: 16, font })
    const output = await extractPdfBytes(await doc.save(), [3, 1])
    const check = await PDFDocument.load(output)
    expect(check.getPage(0).getRotation().angle).toBe(90)
    expect(check.getPage(0).getSize().width).toBe(turned.getSize().width)
    expect(check.getPage(1).getSize()).toEqual(small.getSize())
    expect(await readText(output)).toEqual(['Turned', 'Small'])
  })

  it('rejects an out-of-range page, a corrupt file, and an encrypted marker', async () => {
    const source = await makeBook(['Only'])
    await expect(extractPdfBytes(source, [4])).rejects.toMatchObject({ code: 'invalid_range' })
    await expect(extractPdfBytes(new Uint8Array(Buffer.from('%PDF-1.7\nnot-a-real-body')), [1])).rejects.toMatchObject({
      code: 'corrupt'
    })
    const encrypted = new Uint8Array(Buffer.from('%PDF-1.4\ntrailer\n<< /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF'))
    await expect(extractPdfBytes(encrypted, [1])).rejects.toMatchObject({ code: 'encrypted' })
  })

  it('can cancel before writing a file', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'pagecut-cancel-'))
    const input = path.join(dir, 'in.pdf')
    const output = path.join(dir, 'out.pdf')
    await writeFile(input, await makeBook(['A', 'B', 'C']))
    let cancel = false
    await expect(
      extractPdfFile(input, output, [1, 2, 3], {
        shouldCancel: () => cancel,
        onProgress: (progress) => {
          if (progress.phase === 'copy') cancel = true
        }
      })
    ).rejects.toBeInstanceOf(AppError)
    await expect(readFile(output).then(() => true, () => false)).resolves.toBe(false)
    await rm(dir, { recursive: true, force: true })
  })

  it('writes through a Persian path and reads the result back', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'pagecut-فارسی-'))
    const input = path.join(dir, 'کتاب نمونه.pdf')
    const output = path.join(dir, 'کتاب نمونه_Pages_1-2.pdf')
    await writeFile(input, await makeBook(['یک', 'دو', 'سه'].map((_, index) => `Page${index + 1}`)))
    const inspected = await inspectPdfFile(input)
    expect(inspected.name).toBe('کتاب نمونه.pdf')
    const result = await extractPdfFile(input, output, [1, 2])
    expect(result.pageCount).toBe(2)
    expect(await readText(new Uint8Array(await readFile(output)))).toEqual(['Page1', 'Page2'])
    await rm(dir, { recursive: true, force: true })
  })

  it('extracts a slice from a 120-page document', async () => {
    const labels = Array.from({ length: 120 }, (_, index) => `N${index + 1}`)
    const output = await extractPdfBytes(await makeBook(labels), [100, 101, 120])
    expect(await readText(output)).toEqual(['N100', 'N101', 'N120'])
  })
})

describe('pdf file inspection', () => {
  it('rejects an empty file, a non-pdf, and a missing file', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'pagecut-inspect-'))
    const empty = path.join(dir, 'empty.pdf')
    const text = path.join(dir, 'notes.pdf')
    await writeFile(empty, Buffer.alloc(0))
    await writeFile(text, 'hello')
    await expect(inspectPdfFile(empty)).rejects.toMatchObject({ code: 'empty' })
    await expect(inspectPdfFile(text)).rejects.toMatchObject({ code: 'not_pdf' })
    await expect(inspectPdfFile(path.join(dir, 'missing.pdf'))).rejects.toMatchObject({ code: 'not_found' })
    await expect(inspectPdfFile(path.join(dir, 'notes.txt'))).rejects.toMatchObject({ code: 'not_pdf' })
    await rm(dir, { recursive: true, force: true })
  })
})

async function makeBook(labels: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (const label of labels) {
    const page = doc.addPage([320, 420])
    page.drawText(label, { x: 48, y: 360, size: 24, font })
  }
  doc.setTitle('Fixture')
  doc.setAuthor('PageCut')
  return doc.save()
}

async function readText(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const fonts = pathToFileURL(path.join(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts')).href + '/'
  const task = pdfjs.getDocument({ data: bytes, useSystemFonts: false, standardFontDataUrl: fonts })
  const doc = await task.promise
  const lines: string[] = []
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber)
    const content = await page.getTextContent()
    lines.push(
      content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join('')
        .replace(/\s+/g, '')
    )
  }
  await doc.loadingTask.destroy()
  return lines
}
