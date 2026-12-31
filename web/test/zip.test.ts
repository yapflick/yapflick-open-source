import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { crc32, zip } from '../src/zip.ts'

test('crc32 matches the published check value', async () => {
  assert.equal(await crc32(new Blob(['123456789'])), 0xcbf43926)
  assert.equal(await crc32(new Blob([])), 0)
})

test('another program can open the archive', async (t) => {
  const python = ['python3', 'python'].find((p) => { try { execFileSync(p, ['--version'], { stdio: 'ignore' }); return true } catch { return false } })
  if (!python) return t.skip('Python is not installed')
  const big = new Uint8Array(200_000).map((_, i) => i * 31)
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'zip-')), 'out.zip')
  const made = await zip([
    { name: 'clips/one.bin', blob: new Blob([big]), modified: new Date(2026, 11, 31, 14, 46, 20) },
    { name: 'café 🎬.txt', blob: new Blob(['hello']) },
    { name: 'empty', blob: new Blob([]) },
  ])
  writeFileSync(file, Buffer.from(await made.arrayBuffer()))
  const script = 'import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps([[i.filename,i.file_size,list(i.date_time)] for i in z.infolist()]))'
  const list = JSON.parse(execFileSync(python, ['-c', script, file]).toString())
  assert.deepEqual(list.map((x: unknown[]) => x.slice(0, 2)), [['clips/one.bin', 200_000], ['café 🎬.txt', 5], ['empty', 0]])
  assert.deepEqual(list[0][2], [2026, 12, 31, 14, 46, 20])
  assert.equal(readFileSync(file).length, made.size)
})

test('refuses unsafe and repeated names', async () => {
  const blob = new Blob(['x'])
  for (const name of ['../up.txt', 'a/../../b', '/root', 'a\\b', '']) await assert.rejects(zip([{ name, blob }]), /Unsafe name/)
  await assert.rejects(zip([{ name: 'a', blob }, { name: 'a', blob }]), /Two files/)
})

test('refuses archives that would need Zip64', async () => {
  const blob = Object.defineProperty(new Blob(['x']), 'size', { value: 5e9 })
  await assert.rejects(zip([{ name: 'huge', blob }]), /4 GB/)
})
