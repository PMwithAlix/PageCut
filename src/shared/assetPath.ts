const FOLDERS = new Set(['standard_fonts', 'cmaps', 'wasm', 'iccs'])
const EXTENSIONS = new Set(['.ttf', '.pfb', '.bcmap', '.wasm', '.icc', '.js'])

export function safeAssetRelative(pathname: string): string | null {
  if (pathname.includes('\0') || pathname.includes('\\') || pathname.includes('..')) return null
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0') || decoded.includes('\\') || decoded.includes('..')) return null
  const parts = decoded.replace(/^\/+/, '').split('/').filter(Boolean)
  if (parts.length !== 2) return null
  const [folder, name] = parts
  if (!folder || !name || !FOLDERS.has(folder)) return null
  if (name.includes('/') || name.startsWith('.')) return null
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return null
  const ext = name.slice(dot).toLowerCase()
  if (!EXTENSIONS.has(ext)) return null
  return `${folder}/${name}`
}
