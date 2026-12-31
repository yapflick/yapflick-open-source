// Checks the parts that need a real browser. Uses the Chrome that is already installed.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serve } from '../../examples/web/serve.mjs'

const { server, url } = await serve()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  await page.goto(url)

  const sounds = await page.evaluate(async () => {
    const { playSound, soundNames } = await import('/dist/ui-sounds.js')
    const out = []
    for (const name of soundNames) {
      const context = new OfflineAudioContext(1, 48000 * 2.5, 48000)
      playSound(context, name, { at: 0.1 })
      const data = (await context.startRendering()).getChannelData(0)
      const peak = (from, to) => data.subarray(from * 48000, to * 48000).reduce((m, x) => Math.max(m, Math.abs(x)), 0)
      out.push({ name, before: peak(0, 0.099), peak: peak(0, 2.5), after: peak(2.45, 2.5) })
    }
    return out
  })
  assert.equal(sounds.length, 9)
  for (const s of sounds) assert.ok(s.before === 0 && s.peak > 0.005 && s.peak <= 1 && s.after < 0.001, `sound ${JSON.stringify(s)}`)
  console.log('ok    every sound plays on time, does not clip and ends')

  const keep = { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }
  await page.setInputFiles('#files', keep)
  await page.getByText('Kept: note.txt').waitFor()
  await page.reload()
  await page.getByText('Kept: note.txt').waitFor()
  console.log('ok    a stored file survives a reload')

  const download = page.waitForEvent('download')
  await page.click('#download')
  assert.equal((await download).suggestedFilename(), 'files.zip')
  await page.click('#clear')
  await page.getByText('Nothing is kept yet.').waitFor()
  console.log('ok    the demo zips and deletes')

  // One second of a 150 Hz buzz as a WAV file.
  const rate = 24000
  const wav = Buffer.alloc(44 + rate * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + rate * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(rate * 2, 40)
  for (let i = 0; i < rate; i++) wav.writeInt16LE(Math.round(9000 * Math.sin((2 * Math.PI * 150 * i) / rate)), 44 + i * 2)
  await page.setInputFiles('#voice', { name: 'voice.wav', mimeType: 'audio/wav', buffer: wav })
  await page.getByText('voice.wav is ready.').waitFor()
  await page.click('#say')
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT, fullPage: true })
  assert.deepEqual(problems, [])
  console.log('ok    the demo styles a voice, with no errors on the page')
} finally {
  await browser.close()
  server.close()
}
