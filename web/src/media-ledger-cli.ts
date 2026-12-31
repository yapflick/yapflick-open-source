#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { scanMedia, updateLedger } from './media-ledger.ts'

const usage = `Usage:
  media-ledger check  <folder> [--ledger file.json]   exits with 1 if anything is not approved
  media-ledger update <folder> [--ledger file.json]   adds a blank record for each new file`

try {
  const { positionals: [command, dir], values } = parseArgs({ allowPositionals: true, options: { ledger: { type: 'string' }, help: { type: 'boolean', short: 'h' } } })
  if (values.help) console.log(usage)
  else if (!dir || (command !== 'check' && command !== 'update')) { console.error(usage); process.exitCode = 2 }
  else {
    const options = { dir, ledger: values.ledger }
    const scan = command === 'update' ? updateLedger(options) : scanMedia(options)
    const bad = scan.files.filter((f) => !f.approved)
    for (const f of bad) console.log(`not approved  ${f.key}: ${f.problem}`)
    for (const k of scan.missing) console.log(`file missing  ${k}`)
    console.log(`${scan.files.length - bad.length} of ${scan.files.length} file(s) approved${command === 'update' ? `, ${scan.added.length} new record(s) added` : ''}`)
    if (command === 'check' && bad.length) process.exitCode = 1
  }
} catch (e) {
  console.error((e as Error).message)
  process.exitCode = 2
}
