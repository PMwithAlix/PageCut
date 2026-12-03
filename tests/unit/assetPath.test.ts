import { describe, expect, it } from 'vitest'
import { safeAssetRelative } from '../../src/shared/assetPath'

describe('safeAssetRelative', () => {
  it('accepts a known font file', () => {
    expect(safeAssetRelative('/standard_fonts/LiberationSans-Regular.ttf')).toBe(
      'standard_fonts/LiberationSans-Regular.ttf'
    )
  })

  it('rejects traversal, unknown folders and extra segments', () => {
    expect(safeAssetRelative('/standard_fonts/../secrets.txt')).toBeNull()
    expect(safeAssetRelative('/other/file.ttf')).toBeNull()
    expect(safeAssetRelative('/wasm/nested/quickjs-eval.js')).toBeNull()
    expect(safeAssetRelative('/cmaps/LICENSE')).toBeNull()
    expect(safeAssetRelative('/wasm/%2e%2e/secrets.js')).toBeNull()
  })
})