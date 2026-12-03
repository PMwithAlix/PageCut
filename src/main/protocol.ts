import path from 'node:path'
import { open, readFile, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { app } from 'electron'
import { safeAssetRelative } from '@shared/assetPath'
import { getSession } from './sessions'
import { log } from './logger'

const MAX_RANGE = 16 * 1024 * 1024

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Range, Content-Length, Content-Type'
}

export async function handlePdfRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: cors })
  }

  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return new Response('Bad request', { status: 400, headers: cors })
  }
  if (url.hostname === 'assets') return serveAsset(url, request.method)
  if (url.hostname !== 'session') return new Response('Not found', { status: 404, headers: cors })
  const id = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
  const session = getSession(id)
  if (!session) return new Response('Not found', { status: 404, headers: cors })

  const handle = await open(session.path, 'r')
  let handedOff = false
  try {
    const size = (await handle.stat()).size
    const range = parseRange(request.headers.get('range'), size)
    if (range === 'invalid') {
      return new Response('Range not satisfiable', {
        status: 416,
        headers: { ...cors, 'Content-Range': `bytes */${size}` }
      })
    }
    if (!range) {
      if (request.method === 'HEAD') return new Response(null, { status: 200, headers: baseHeaders(size) })
      const node = handle.createReadStream()
      handedOff = true
      const closeHandle = () => {
        void handle.close().catch(() => undefined)
      }
      node.on('close', closeHandle)
      node.on('error', closeHandle)
      return new Response(Readable.toWeb(node) as ReadableStream, { status: 200, headers: baseHeaders(size) })
    }
    const length = range.end - range.start + 1
    if (request.method === 'HEAD') {
      return new Response(null, { status: 206, headers: rangeHeaders(range.start, range.end, size, length) })
    }
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, range.start)
    return new Response(buffer, { status: 206, headers: rangeHeaders(range.start, range.end, size, length) })
  } catch (error) {
    log('error', 'PDF read failed', { code: error instanceof Error ? error.name : 'error' })
    return new Response('Read failed', { status: 500, headers: cors })
  } finally {
    if (!handedOff) await handle.close().catch(() => undefined)
  }
}

async function serveAsset(url: URL, method: string): Promise<Response> {
  const relative = safeAssetRelative(url.pathname)
  if (!relative) return new Response('Not found', { status: 404, headers: cors })
  const root = path.resolve(app.getAppPath(), 'out', 'renderer')
  const filePath = path.resolve(root, ...relative.split('/'))
  if (filePath !== path.join(root, ...relative.split('/'))) {
    return new Response('Not found', { status: 404, headers: cors })
  }
  try {
    const info = await stat(filePath)
    if (!info.isFile() || info.size <= 0 || info.size > 20 * 1024 * 1024) {
      return new Response('Not found', { status: 404, headers: cors })
    }
    const headers = assetHeaders(path.extname(filePath).toLowerCase(), info.size)
    if (method === 'HEAD') return new Response(null, { status: 200, headers })
    const body = new Uint8Array(await readFile(filePath))
    return new Response(body, { status: 200, headers })
  } catch (error) {
    log('error', 'Asset read failed', { code: error instanceof Error ? error.name : 'error' })
    return new Response('Not found', { status: 404, headers: cors })
  }
}

function assetHeaders(ext: string, size: number): Record<string, string> {
  const type =
    ext === '.ttf' ? 'font/ttf'
    : ext === '.wasm' ? 'application/wasm'
    : ext === '.js' ? 'text/javascript'
    : 'application/octet-stream'
  return {
    ...cors,
    'Content-Type': type,
    'Content-Length': String(size),
    'Cache-Control': 'public, max-age=31536000'
  }
}

function baseHeaders(size: number): Record<string, string> {
  return {
    ...cors,
    'Content-Type': 'application/pdf',
    'Content-Length': String(size),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store'
  }
}

function rangeHeaders(start: number, end: number, size: number, length: number): Record<string, string> {
  return {
    ...baseHeaders(length),
    'Content-Range': `bytes ${start}-${end}/${size}`
  }
}

function parseRange(header: string | null, size: number): { start: number; end: number } | null | 'invalid' {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match) return 'invalid'
  let start: number
  let end: number
  if (match[1] === '') {
    const suffix = Number(match[2])
    if (!Number.isInteger(suffix) || suffix <= 0) return 'invalid'
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? size - 1 : Number(match[2])
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= size || end < start) return 'invalid'
  end = Math.min(end, size - 1, start + MAX_RANGE - 1)
  return { start, end }
}
