/**
 * A record of where every media file came from, and a build step that ships only what you
 * have approved. New files start as "unchecked", so nothing slips into a release unnoticed.
 */
import { readFileSync, readdirSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export interface LedgerRecord {
  status: 'unchecked' | 'approved' | 'rejected'
  source: string
  licence: string
  credit: string
}
export type Ledger = Record<string, LedgerRecord>

export interface MediaFile {
  /** Path inside the media folder, always with forward slashes. */
  key: string
  record: LedgerRecord
  approved: boolean
  /** Why the file is not approved. Empty when it is. */
  problem: string
}
export interface Scan {
  files: MediaFile[]
  /** Files that had no record yet. */
  added: string[]
  /** Records whose file has gone. They are kept, in case the file comes back. */
  missing: string[]
  ledger: Ledger
}
export interface LedgerOptions {
  /** Folder to scan, including its subfolders. */
  dir: string
  /** Defaults to `licences.json` inside `dir`. */
  ledger?: string
  /** Defaults to common video, audio and image types. */
  extensions?: string[]
}

export const mediaExtensions = ['mp4', 'm4v', 'webm', 'mov', 'mp3', 'wav', 'ogg', 'm4a', 'flac', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg']
const statuses = ['unchecked', 'approved', 'rejected']
const ledgerPath = (o: LedgerOptions) => o.ledger ?? path.join(o.dir, 'licences.json')

function readLedger(file: string): Ledger {
  if (!existsSync(file)) return {}
  let data: unknown
  try { data = JSON.parse(readFileSync(file, 'utf8')) } catch (e) { throw new Error(`${file} is not valid JSON: ${(e as Error).message}`) }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`${file} must hold one object, keyed by file path`)
  return data as Ledger
}

function problemWith(record: LedgerRecord): string {
  if (!statuses.includes(record?.status)) return `unknown status "${record?.status}"`
  if (record.status !== 'approved') return record.status
  const blank = (['source', 'licence'] as const).filter((k) => !record[k]?.trim())
  return blank.length ? `approved, but ${blank.join(' and ')} not filled in` : ''
}

/** Reads the folder and its ledger. Changes nothing on disk. */
export function scanMedia(options: LedgerOptions): Scan {
  if (!existsSync(options.dir)) throw new Error(`There is no folder at ${options.dir}`)
  const wanted = new Set((options.extensions ?? mediaExtensions).map((e) => '.' + e.replace(/^\./, '').toLowerCase()))
  const keys = (readdirSync(options.dir, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && wanted.has(path.extname(f.name).toLowerCase()))
    .map((f) => path.relative(options.dir, path.join(f.parentPath, f.name)).split(path.sep).join('/'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const saved = new Map(Object.entries(readLedger(ledgerPath(options))))
  const added = keys.filter((k) => !saved.has(k))
  for (const k of added) saved.set(k, { status: 'unchecked', source: '', licence: '', credit: '' })
  const files = keys.map((key) => {
    const record = saved.get(key)!
    const problem = problemWith(record)
    return { key, record, approved: !problem, problem }
  })
  const present = new Set(keys)
  return { files, added, missing: [...saved.keys()].filter((k) => !present.has(k)), ledger: Object.fromEntries(saved) }
}

/** Saves blank records for new files, ready to be filled in. Existing records are not changed. */
export function updateLedger(options: LedgerOptions): Scan {
  const scan = scanMedia(options)
  if (scan.added.length) writeFileSync(ledgerPath(options), JSON.stringify(scan.ledger, null, 2) + '\n')
  return scan
}

export interface LedgerPluginOptions extends LedgerOptions {
  /** Where the folder ends up inside the build output, such as `clips` for `public/clips`. */
  output: string
  /** `remove` leaves unapproved files out of the build. `fail` stops the build. Defaults to `fail`. */
  unapproved?: 'remove' | 'fail'
}

/** The parts of a Vite plugin used here, so that Vite does not have to be a dependency. */
export interface LedgerPlugin {
  name: string
  apply: 'build'
  configResolved(config: { root: string; build: { outDir: string } }): void
  buildStart(): void
  closeBundle(): void
}

/** Vite plugin. It checks the source folder before the build and cleans the output after it. */
export function mediaLedger(options: LedgerPluginOptions): LedgerPlugin {
  const { output, unapproved = 'fail' } = options
  let source: LedgerOptions = options
  let folder = ''
  return {
    name: 'media-ledger',
    apply: 'build',
    configResolved(config) {
      source = { ...options, dir: path.resolve(config.root, options.dir), ledger: options.ledger && path.resolve(config.root, options.ledger) }
      const out = path.resolve(config.root, config.build.outDir)
      folder = path.resolve(out, output)
      if (folder !== out && !folder.startsWith(out + path.sep)) throw new Error('media-ledger: "output" must be inside the build folder')
    },
    buildStart() {
      const bad = scanMedia(source).files.filter((f) => !f.approved)
      if (bad.length && unapproved === 'fail') throw new Error(`media-ledger: ${bad.length} file(s) are not approved\n` + bad.map((f) => `  ${f.key}: ${f.problem}`).join('\n'))
    },
    closeBundle() {
      if (!existsSync(folder)) return
      for (const f of scanMedia(source).files) if (!f.approved) rmSync(path.join(folder, f.key), { force: true })
      // The ledger is a working note, not something for visitors.
      const inside = path.relative(source.dir, ledgerPath(source))
      if (!inside.startsWith('..') && !path.isAbsolute(inside)) rmSync(path.join(folder, inside), { force: true })
    },
  }
}
