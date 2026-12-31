import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { mediaLedger, scanMedia, updateLedger } from '../src/media-ledger.ts'

const cli = path.join(import.meta.dirname, '../src/media-ledger-cli.ts')
const good = { status: 'approved', source: 'Filmed by us', licence: 'Own work', credit: '' }
function project(ledger?: object) {
  const root = mkdtempSync(path.join(tmpdir(), 'ledger-')), dir = path.join(root, 'public/clips')
  mkdirSync(path.join(dir, 'sand'), { recursive: true })
  for (const f of ['a.mp4', 'b.mp4', 'sand/c.webm', 'notes.txt']) writeFileSync(path.join(dir, f), f)
  if (ledger) writeFileSync(path.join(dir, 'licences.json'), JSON.stringify(ledger))
  return { root, dir }
}
const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })

test('new files start unchecked, and scanning writes nothing', () => {
  const { dir } = project()
  const scan = scanMedia({ dir })
  assert.deepEqual(scan.files.map((f) => [f.key, f.problem]), [['a.mp4', 'unchecked'], ['b.mp4', 'unchecked'], ['sand/c.webm', 'unchecked']])
  assert.ok(!existsSync(path.join(dir, 'licences.json')))
})
test('approval needs a source and a licence', () => {
  const { dir } = project({ 'a.mp4': good, 'b.mp4': { ...good, licence: ' ' }, 'sand/c.webm': { ...good, status: 'yes' }, 'gone.mp4': good })
  const scan = scanMedia({ dir })
  assert.deepEqual(scan.files.map((f) => f.problem), ['', 'approved, but licence not filled in', 'unknown status "yes"'])
  assert.deepEqual(scan.missing, ['gone.mp4'])
})
test('update adds new files and keeps every record', () => {
  const { dir } = project({ 'a.mp4': good, 'gone.mp4': good })
  updateLedger({ dir })
  const saved = JSON.parse(readFileSync(path.join(dir, 'licences.json'), 'utf8'))
  assert.deepEqual(Object.keys(saved), ['a.mp4', 'gone.mp4', 'b.mp4', 'sand/c.webm'])
  assert.deepEqual(saved['a.mp4'], good)
})
test('the command line reports with its exit code', () => {
  const { dir } = project({ 'a.mp4': good })
  assert.equal(run('check', dir).status, 1)
  assert.equal(run('update', dir).status, 0)
  writeFileSync(path.join(dir, 'licences.json'), JSON.stringify({ 'a.mp4': good, 'b.mp4': good, 'sand/c.webm': good }))
  assert.match(run('check', dir).stdout, /3 of 3/)
  assert.equal(run('check', dir).status, 0)
  assert.equal(run('check').status, 2)
  assert.equal(run('check', dir + '-nope').status, 2)
})
test('the build plugin stops, or leaves unapproved files out', () => {
  const { root, dir } = project({ 'a.mp4': good })
  const config = { root, build: { outDir: 'dist' } }, options = { dir: 'public/clips', output: 'clips' }
  const strict = mediaLedger(options)
  strict.configResolved(config)
  assert.throws(() => strict.buildStart(), /b\.mp4: unchecked/)

  const lenient = mediaLedger({ ...options, unapproved: 'remove' })
  lenient.configResolved(config)
  lenient.buildStart()
  cpSync(dir, path.join(root, 'dist/clips'), { recursive: true })
  lenient.closeBundle()
  const left = ['a.mp4', 'b.mp4', 'sand/c.webm', 'licences.json'].filter((f) => existsSync(path.join(root, 'dist/clips', f)))
  assert.deepEqual(left, ['a.mp4'])
  assert.ok(existsSync(path.join(dir, 'b.mp4')), 'the originals are never touched')
  assert.throws(() => mediaLedger({ ...options, output: '../..' }).configResolved(config), /inside the build folder/)
})
