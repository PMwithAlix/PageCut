import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = process.cwd()
mkdirSync(path.join(root, 'resources'), { recursive: true })

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x += 1) {
      const pixel = paint(x, y, size)
      const index = row + 1 + x * 4
      raw[index] = pixel[0]
      raw[index + 1] = pixel[1]
      raw[index + 2] = pixel[2]
      raw[index + 3] = pixel[3]
    }
  }
  const idat = deflateSync(raw)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length)
  return out
}

function crc(buf) {
  let c = ~0
  for (const byte of buf) {
    c ^= byte
    for (let bit = 0; bit < 8; bit += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  return ~c >>> 0
}

function paint(x, y, size) {
  const radius = size * 0.22
  if (!insideRound(x, y, size, radius)) return [0, 0, 0, 0]
  const base = [14, 110, 104, 255]
  const pageX = size * 0.28
  const pageY = size * 0.18
  const pageW = size * 0.46
  const pageH = size * 0.64
  const cut = Math.abs(y - (pageY + pageH * 0.58)) < size * 0.035 && x > pageX - size * 0.04 && x < pageX + pageW + size * 0.08
  if (cut) return [11, 58, 56, 255]
  if (x >= pageX && x <= pageX + pageW && y >= pageY && y <= pageY + pageH) {
    const fold = x > pageX + pageW * 0.68 && y < pageY + pageH * 0.22
    if (fold && x + y > pageX + pageW + pageY + size * 0.02) return [214, 232, 229, 255]
    return [255, 255, 255, 255]
  }
  const nx = x + size * 0.08
  const ny = y + size * 0.07
  if (nx >= pageX && nx <= pageX + pageW && ny >= pageY && ny <= pageY + pageH && y > pageY + pageH * 0.58) {
    return [232, 244, 242, 255]
  }
  return base
}

function insideRound(x, y, size, radius) {
  const left = x < radius
  const right = x > size - radius
  const top = y < radius
  const bottom = y > size - radius
  if (!(left || right) || !(top || bottom)) return true
  const cx = left ? radius : size - radius
  const cy = top ? radius : size - radius
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= radius * radius
}

function ico(images) {
  const count = images.length
  const header = 6 + count * 16
  let offset = header
  const entries = []
  const blobs = []
  for (const image of images) {
    const entry = Buffer.alloc(16)
    entry[0] = image.size >= 256 ? 0 : image.size
    entry[1] = image.size >= 256 ? 0 : image.size
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(image.png.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    blobs.push(image.png)
    offset += image.png.length
  }
  const dir = Buffer.alloc(6)
  dir.writeUInt16LE(0, 0)
  dir.writeUInt16LE(1, 2)
  dir.writeUInt16LE(count, 4)
  return Buffer.concat([dir, ...entries, ...blobs])
}

const sizes = [16, 32, 48, 256]
const images = sizes.map((size) => ({ size, png: png(size) }))
writeFileSync(path.join(root, 'resources', 'icon.ico'), ico(images))
writeFileSync(path.join(root, 'resources', 'icon-256.png'), images[3].png)
console.log('wrote resources/icon.ico')
