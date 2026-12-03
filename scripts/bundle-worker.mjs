import path from 'node:path'
import { build } from 'esbuild'

const root = process.cwd()

await build({
  entryPoints: [path.join(root, 'src/main/pdfWorker.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: path.join(root, 'out/main/pdfWorker.js'),
  alias: {
    '@shared': path.join(root, 'src/shared'),
    '@pdf': path.join(root, 'src/pdf')
  },
  external: ['electron'],
  legalComments: 'none',
  logLevel: 'info'
})
