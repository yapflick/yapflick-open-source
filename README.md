# YapFlick Open Source

Reusable parts from two YapFlick projects: a website that makes videos in the browser, and a Roblox game in development.

The web modules have no runtime dependencies. The Roblox modules are single files you can copy in.

| Web and Node (TypeScript) | What it does |
| --- | --- |
| [`zip`](docs/web.md#zip) | Puts Blobs into a `.zip` without compressing them, which suits video, audio and images |
| [`blob-store`](docs/web.md#blob-store) | Keeps files in IndexedDB, and still works for the visit when storage is full or blocked |
| [`voice-fx`](docs/web.md#voice-fx) | Turns recorded speech into a whisper or a shout, and changes speed and pitch separately |
| [`delivery`](docs/web.md#delivery) | Reads stage directions such as `(whispering)` out of a line of dialogue |
| [`ui-sounds`](docs/web.md#ui-sounds) | Nine interface sounds made with Web Audio, with no audio files |
| [`media-ledger`](docs/web.md#media-ledger) | Records where each media file came from, and keeps unapproved files out of a build |

| Roblox (Luau) | What it does |
| --- | --- |
| [`PathTrack`](docs/roblox.md#pathtrack) | Smooth paths measured in real distance, with progress tracking that ignores shortcuts |
| [`SessionStore`](docs/roblox.md#sessionstore) | Player saves with a session lock, so two servers cannot overwrite each other |
| [`ClaimLedger`](docs/roblox.md#claimledger) | Pays each reward once, even if the event repeats |
| [`Ease`](docs/roblox.md#ease) | Motion curves for doors, lids and UI |

## Install

### Web and Node

This is not on npm. Install it from GitHub:

```sh
npm install github:yapflick/yapflick-open-source
```

npm builds it during the install. If your npm blocks install scripts from Git packages, clone this repository, run `npm install && npm pack`, and install the `.tgz` file that makes.

The modules are ES modules. `media-ledger` needs Node 20.12 or newer.

### Roblox

Choose one:

- **Copy.** Paste the files you want from [`roblox/src`](roblox/src) into ModuleScripts. No module needs another one.
- **Rojo.** Run `rojo build -o YapFlickOpenSource.rbxm`, then insert that file into ReplicatedStorage.

## Quick start

Whisper a recorded line, then offer it in a zip:

```js
import { applyVoiceStyle } from '@yapflick/open-source/voice-fx'
import { playSound } from '@yapflick/open-source/ui-sounds'
import { zip } from '@yapflick/open-source/zip'

// `recording` is an AudioBuffer, from decodeAudioData for example
const samples = applyVoiceStyle(recording.getChannelData(0), recording.sampleRate, 'whisper')

playSound(audioContext, 'notify')
const archive = await zip([{ name: 'clips/one.mp4', blob: firstVideo }])
```

Follow a road in Roblox:

```lua
local PathTrack = require(game.ReplicatedStorage.YapFlickOpenSource.PathTrack)

local road = PathTrack.new({ Vector3.new(0, 5, 0), Vector3.new(0, 5, -300), Vector3.new(200, 25, -450) })
local halfway = road:at(road.length / 2, 8, 3) -- 8 studs right of the centre, 3 up
local hit = road:project(car.Position, lastDistance)
print(hit.s, hit.right)
```

## Examples

- [`examples/web`](examples/web): a page that tries the browser modules. Run `npm install && npm run demo`.
- [`examples/media-ledger`](examples/media-ledger): a small ledger with one file waiting for approval, and a Vite config.
- [`examples/roblox`](examples/roblox): saving players, tracking a race, and a swinging door.

## What has been tested

The web modules are tested in Node and in Chrome. The Roblox modules are tested outside Roblox with [Lune](https://github.com/lune-org/lune), using stand-ins for DataStores. They have not been load-tested on live Roblox servers in this form, so try `SessionStore` in a test place before you trust it with real players.

This is an early version. The API may change before 1.0, and [CHANGELOG.md](CHANGELOG.md) will list what did.

## Where the code comes from

The ideas and most of the algorithms were taken from YapFlick's private projects, then rewritten to stand alone. The rewrite, tests and documentation were made with help from Claude, Anthropic's AI model.

This repository contains no game content, media, accounts or payment code from those projects, and it does not cover the YapFlick name or logo.

## Contributing

Bug reports and small improvements are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described in [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE)
