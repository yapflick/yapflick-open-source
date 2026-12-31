// Goes in your own Vite project. Clips live in public/clips.
import { mediaLedger } from '@yapflick/open-source/media-ledger'

export default {
  plugins: [mediaLedger({ dir: 'public/clips', output: 'clips', unapproved: 'remove' })],
}
