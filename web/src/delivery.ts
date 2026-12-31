/**
 * Reads stage directions out of a line of dialogue: "(whispering) He's on the stairs".
 * Brackets that are not directions, like "(maybe)", are left alone. English only.
 */
export type Delivery = 'whisper' | 'shout' | 'angry' | 'sad' | 'scared' | 'excited'

const words: Record<Delivery, { tag: string; match: RegExp }> = {
  whisper: { tag: 'whispering', match: /\bwhisper|\bhushed\b|\bquietly\b|under (his|her|my|their) breath/i },
  shout: { tag: 'shouting', match: /\bshout|\byell|\bscream/i },
  angry: { tag: 'angry', match: /\bangr|\bfurious|\bannoyed\b|\bmad\b|\braging\b|\bsnapping\b/i },
  sad: { tag: 'sad', match: /\bsad|\bcrying\b|\bcries\b|\bupset\b|\bsobbing\b|\bsigh|\bheartbroken\b|\btired\b/i },
  scared: { tag: 'scared', match: /\bscared\b|\bterrified\b|\bpanic|\bnervous|\bafraid\b|\bfrightened\b|\bshaking\b/i },
  excited: { tag: 'excited', match: /\bexcited|\bhappy\b|\bhappily\b|\blaugh|\bcheerful|\bgiggl/i },
}

export const deliveries = Object.keys(words) as Delivery[]

const bracketed = /[([]([^)\]]{2,40})[)\]]/g
const read = (text: string): Delivery | null => deliveries.find((d) => words[d].match.test(text)) ?? null

/** The first direction in the line, or null. */
export function deliveryOf(line: string): Delivery | null {
  for (const [, inside] of line.matchAll(bracketed)) {
    const found = read(inside)
    if (found) return found
  }
  return null
}

/** The words to speak, without the directions. */
export function withoutDelivery(line: string): string {
  return line.replace(bracketed, (all, inside: string) => (read(inside) ? '' : all)).replace(/\s{2,}/g, ' ').trim()
}

/** Replaces any direction in the line. Pass null to clear it. */
export function setDelivery(line: string, delivery: Delivery | null): string {
  const spoken = withoutDelivery(line)
  return delivery ? `(${words[delivery].tag}) ${spoken}` : spoken
}
