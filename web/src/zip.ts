/**
 * Writes a .zip from Blobs without compressing them. Video, audio and images are
 * already compressed, so storing them is much faster and costs almost no extra space.
 */
export interface ZipEntry {
  /** Path inside the archive. Use forward slashes for folders. */
  name: string
  blob: Blob
  /** Defaults to the time the archive is made. */
  modified?: Date
}

const MAX_32 = 0xffffffff
const MAX_ENTRIES = 0xffff
const LOCAL_HEADER = 30
const CENTRAL_HEADER = 46
const END_RECORD = 22

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})

/** CRC-32 of a Blob, read in chunks so large files are never held in memory whole. */
export async function crc32(blob: Blob): Promise<number> {
  let crc = MAX_32
  const reader = blob.stream().getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return (crc ^ MAX_32) >>> 0
    for (let i = 0; i < value.length; i++) crc = crcTable[(crc ^ value[i]) & 255] ^ (crc >>> 8)
  }
}

/** Zip keeps local time in two-second steps, and cannot hold years outside 1980 to 2107. */
function dosTime(d: Date): { time: number; date: number } {
  const year = Math.min(2107, Math.max(1980, d.getFullYear()))
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

function record(length: number, write: (view: DataView) => void): ArrayBuffer {
  const buffer = new ArrayBuffer(length)
  write(new DataView(buffer))
  return buffer
}

function checkNames(entries: ZipEntry[]): void {
  const seen = new Set<string>()
  for (const { name } of entries) {
    if (!name || name.startsWith('/') || name.includes('\\') || name.split('/').includes('..')) throw new Error(`Unsafe name in zip: "${name}"`)
    if (seen.has(name)) throw new Error(`Two files in the zip are called "${name}"`)
    seen.add(name)
  }
}

/** Throws when the archive would need Zip64 (4 GB or more, or over 65,535 files). */
export async function zip(entries: ZipEntry[]): Promise<Blob> {
  checkNames(entries)
  const files = entries.map((e) => ({ ...e, bytes: new TextEncoder().encode(e.name) }))
  const total = files.reduce((sum, f) => sum + f.blob.size + f.bytes.length * 2 + LOCAL_HEADER + CENTRAL_HEADER, END_RECORD)
  if (total >= MAX_32) throw new Error('This is too big for one zip (4 GB limit)')
  if (files.length > MAX_ENTRIES) throw new Error('This is too many files for one zip (65,535 limit)')

  const body: BlobPart[] = []
  const directory: BlobPart[] = []
  let offset = 0
  let directorySize = 0
  for (const file of files) {
    const crc = await crc32(file.blob)
    const { time, date } = dosTime(file.modified ?? new Date())
    const start = offset
    // The local header and the central directory share this block of fields.
    const shared = (v: DataView, at: number) => {
      v.setUint16(at, 20, true) // version needed
      v.setUint16(at + 2, 0x800, true) // names are UTF-8
      v.setUint16(at + 6, time, true)
      v.setUint16(at + 8, date, true)
      v.setUint32(at + 10, crc, true)
      v.setUint32(at + 14, file.blob.size, true)
      v.setUint32(at + 18, file.blob.size, true)
      v.setUint16(at + 22, file.bytes.length, true)
    }
    body.push(record(LOCAL_HEADER, (v) => { v.setUint32(0, 0x04034b50, true); shared(v, 4) }), file.bytes, file.blob)
    offset += LOCAL_HEADER + file.bytes.length + file.blob.size
    directory.push(record(CENTRAL_HEADER, (v) => {
      v.setUint32(0, 0x02014b50, true)
      v.setUint16(4, 20, true)
      shared(v, 6)
      v.setUint32(42, start, true)
    }), file.bytes)
    directorySize += CENTRAL_HEADER + file.bytes.length
  }
  const end = record(END_RECORD, (v) => {
    v.setUint32(0, 0x06054b50, true)
    v.setUint16(8, files.length, true)
    v.setUint16(10, files.length, true)
    v.setUint32(12, directorySize, true)
    v.setUint32(16, offset, true)
  })
  return new Blob([...body, ...directory, end], { type: 'application/zip' })
}
