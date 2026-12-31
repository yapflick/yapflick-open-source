# Web and Node modules

Import each module by its own path, such as `@yapflick/open-source/zip`. All of them include TypeScript types.

## zip

```js
import { zip } from '@yapflick/open-source/zip'

const blob = await zip([
  { name: 'clips/one.mp4', blob: first },
  { name: 'clips/two.mp4', blob: second, modified: new Date() },
])
```

- Files are stored, not compressed. Use a library such as [fflate](https://github.com/101arrowz/fflate) when you want text to shrink.
- Each file is read in chunks to work out its checksum, so large files are not copied into memory.
- Names are UTF-8. Repeated names, absolute paths, backslashes and `..` throw an error.
- There is no Zip64. Archives of 4 GB or more, or with over 65,535 files, throw an error.

`crc32(blob)` is exported too.

## blob-store

```js
import { createBlobStore } from '@yapflick/open-source/blob-store'

const store = createBlobStore({ database: 'my-app' })
const kept = await store.put('intro', file)
if (!kept) showMessage('This file will be gone when you close the page.')

await store.get('intro') // Blob or null
await store.keys()
await store.delete('intro')
```

`put` resolves to `false`, rather than throwing, when the browser has no room or blocks storage. The file is then held in memory until the page closes.

A browser may clear IndexedDB when the device runs low on space. Do not keep somebody's only copy of a file here.

## voice-fx

Works on mono samples in a `Float32Array`, so it runs in a page, a worker or Node.

```js
import { applyVoiceStyle, voiceStyles } from '@yapflick/open-source/voice-fx'

const scared = applyVoiceStyle(samples, sampleRate, 'scared')
const deep = applyVoiceStyle(samples, sampleRate, { speed: 1, pitch: 0.85, level: 0.15 })
```

The built-in styles are `whisper`, `shout`, `angry`, `sad`, `scared` and `excited`. A style of your own takes:

| Field | Meaning |
| --- | --- |
| `speed` | Speaking speed. 1 is unchanged |
| `pitch` | Pitch. 1 is unchanged |
| `level` | Target loudness (RMS), from 0 to 1 |
| `drive` | Optional. Strain in the voice, around 2 to 3 for a shout |
| `tremble` | Optional. Nervous wobble, from 0 to 1 |
| `whisper` | Optional. `true` swaps the voice for breath |

The steps are exported separately:

| Function | What it does |
| --- | --- |
| `stretch(samples, speed, sampleRate)` | Changes speed and keeps pitch, using WSOLA |
| `resample(samples, ratio)` | Changes speed and pitch together |
| `whisper(samples, sampleRate)` | Uses linear prediction to keep the shape of the mouth, and noise in place of the voice |
| `tidy(samples, level, sampleRate)` | Trims silence, evens the loudness and fades the edges |

These effects are made for one clear voice. Music and background noise will sound rough. Long recordings take a while, so process them in a worker.

Only change a voice that you have permission to use.

## delivery

```js
import { deliveryOf, setDelivery, withoutDelivery } from '@yapflick/open-source/delivery'

deliveryOf('(whispering) He is on the stairs')      // 'whisper'
withoutDelivery('(crying) See you at six (maybe)')  // 'See you at six (maybe)'
setDelivery('(angry) Hello', 'sad')                 // '(sad) Hello'
```

The names match the styles in `voice-fx`, so the two work together. It matches a short list of English words and does not understand the sentence.

## ui-sounds

```js
import { playSound, soundNames } from '@yapflick/open-source/ui-sounds'

const context = new AudioContext()
button.onclick = async () => {
  await context.resume() // browsers keep sound off until a click
  playSound(context, 'send')
}
```

The sounds are `receive`, `send`, `key`, `ring`, `hangup`, `notify`, `suspense`, `boing` and `impact`.

Pass `at` to schedule a sound and `destination` to send it through your own nodes. With an `OfflineAudioContext`, the same call renders into a file:

```js
const offline = new OfflineAudioContext(2, 48000 * 10, 48000)
playSound(offline, 'impact', { at: 4.2 })
const track = await offline.startRendering()
```

`tone` and `hiss` are the building blocks, for making more.

## media-ledger

Keeps a `licences.json` beside your media, with one record for each file:

```json
{
  "waves.mp4": {
    "status": "approved",
    "source": "Filmed by us",
    "licence": "Own work",
    "credit": ""
  }
}
```

`status` is `unchecked`, `approved` or `rejected`. A file counts as approved only when its source and licence are filled in too.

### Command line

```sh
npx --no media-ledger update public/clips   # adds a blank record for each new file
npx --no media-ledger check public/clips    # exits with 1 if anything is not approved
```

Install the package first. `--no` stops npx from fetching an unrelated package if you have not.

Run `check` in CI to stop a release that contains an unchecked file. Add `--ledger path/to/file.json` to keep the ledger somewhere else.

### Vite

```js
import { mediaLedger } from '@yapflick/open-source/media-ledger'

export default {
  plugins: [mediaLedger({ dir: 'public/clips', output: 'clips' })],
}
```

By default the build stops when a file is not approved. Set `unapproved: 'remove'` to finish the build without those files. Your source folder is never changed, and the ledger itself is left out of the build when it sits inside `dir`.

The plugin removes files that Vite copies from `public`. It cannot see media that you `import` from code, because Vite renames those.

### In your own scripts

`scanMedia({ dir })` returns every file, whether it is approved and why not. `updateLedger({ dir })` does the same and saves new records.

This tool keeps your records in order. It does not know whether a licence really covers your use, and it is not legal advice.
