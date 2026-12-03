import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const source = path.join(root, 'node_modules', 'pdfjs-dist')
const target = path.join(root, 'src', 'renderer', 'public')
const folders = ['cmaps', 'standard_fonts', 'wasm', 'iccs']

if (!existsSync(source)) {
  console.error('pdfjs-dist is not installed.')
  process.exit(1)
}

mkdirSync(target, { recursive: true })
for (const folder of folders) {
  const from = path.join(source, folder)
  const to = path.join(target, folder)
  if (!existsSync(from)) {
    console.log(`skip ${folder}`)
    continue
  }
  rmSync(to, { recursive: true, force: true })
  cpSync(from, to, { recursive: true })
  console.log(`copied ${folder}`)
}
