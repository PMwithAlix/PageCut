import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { replaceFile } from '../../src/pdf/replaceFile'

describe('replaceFile', () => {
  it('replaces an existing file and removes the backup', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'pagecut-replace-'))
    const destination = path.join(dir, 'out.pdf')
    const source = path.join(dir, 'out.pdf.pagecut-tmp')
    await writeFile(destination, 'old')
    await writeFile(source, 'new')
    await replaceFile(source, destination)
    expect(await readFile(destination, 'utf8')).toBe('new')
    await expect(readFile(`${destination}.pagecut-bak`)).rejects.toThrow()
  })
})