import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'

const main = path.join(process.cwd(), 'out', 'main', 'index.js')

test('shows the Persian home screen', async () => {
  const app = await electron.launch({ args: [main] })
  const win = await app.firstWindow()
  await expect(win.getByTestId('add-pdf')).toHaveText('افزودن PDF')
  await expect(win.getByText('پردازش کاملاً محلی است')).toBeVisible()
  await app.close()
})

test('opens a PDF and extracts a page range', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pagecut-e2e-'))
  const source = path.join(dir, 'fixture.pdf')
  const outDir = path.join(dir, 'out')
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (const label of ['One', 'Two', 'Three']) {
    doc.addPage().drawText(label, { x: 50, y: 700, size: 24, font })
  }
  await writeFile(source, await doc.save())

  const app = await electron.launch({
    args: [main, '--open', source],
    env: { ...process.env, PAGECUT_E2E: '1', PAGECUT_E2E_OUT: outDir }
  })
  try {
    const win = await app.firstWindow()
    await expect(win.getByTestId('page-count')).toContainText('3')
    await win.getByTestId('range-start').fill('1')
    await win.getByTestId('range-end').fill('2')
    await win.getByTestId('export').click()
    await expect(win.getByTestId('ai-ready')).toBeVisible()
    const saved = await PDFDocument.load(await readFile(path.join(outDir, 'fixture_Pages_1-2.pdf')))
    expect(saved.getPageCount()).toBe(2)
    expect(saved.getCreator()).toContain('PageCut')
  } finally {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  }
})
