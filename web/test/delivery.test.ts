import assert from 'node:assert/strict'
import test from 'node:test'
import { deliveryOf, setDelivery, withoutDelivery } from '../src/delivery.ts'

test('finds directions and leaves other brackets alone', () => {
  assert.equal(deliveryOf("(whispering) He's on the stairs"), 'whisper')
  assert.equal(deliveryOf('[yells] Run!'), 'shout')
  assert.equal(deliveryOf('See you at six (maybe)'), null)
  assert.equal(deliveryOf("I'm not scared"), null)
  assert.equal(withoutDelivery('(crying) See you at six (maybe)'), 'See you at six (maybe)')
})
test('does not find directions inside other words', () => {
  for (const word of ['made', 'nomad', 'crusading', 'encouraging']) assert.equal(deliveryOf(`(${word} it)`), null)
})
test('sets, swaps and clears a direction', () => {
  assert.equal(setDelivery('Hello', 'angry'), '(angry) Hello')
  assert.equal(setDelivery('(angry) Hello', 'sad'), '(sad) Hello')
  assert.equal(setDelivery('(sad) Hello', null), 'Hello')
})
