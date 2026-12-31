# Contributing

Thank you for helping. Bug reports, fixes and clearer documentation are all useful.

## Before you start

For anything larger than a small fix, open an issue first so that we can agree on it before you spend time.

A new module should solve one problem that people meet in more than one kind of project, work without runtime dependencies, and come with tests and documentation.

## Set up

You need [Node](https://nodejs.org) 22.18 or newer, and [Lune](https://github.com/lune-org/lune) 0.10.4 for the Roblox tests.

```sh
git clone https://github.com/yapflick/yapflick-open-source.git
cd yapflick-open-source
npm install
```

| Command | What it does |
| --- | --- |
| `npm run check` | Checks the TypeScript types |
| `npm test` | Runs the web tests in Node |
| `npm run test:browser` | Runs the browser tests in your installed Chrome |
| `npm run test:roblox` | Runs the Roblox tests |
| `npm run demo` | Opens the demo page on your own computer |

## Style

- Write plain names and short functions. Comments explain why, not what.
- Luau files are `--!strict`.
- Keep each Roblox module in a single file that does not need the others.
- Take time, waiting and storage as options when a test has to control them.

## Pull requests

1. Add a test that fails without your change.
2. Run the checks above.
3. Update the documentation, and add a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md).
4. Say what changed and why.

Only send code you wrote or have the right to share, and name the source of anything adapted from elsewhere. Using an AI tool is fine if you have read, understood and tested the result. Say so in the pull request.

Your contribution is shared under this project's [MIT licence](LICENSE). Please follow the [code of conduct](CODE_OF_CONDUCT.md).
