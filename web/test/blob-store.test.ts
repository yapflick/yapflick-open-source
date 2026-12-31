import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createBlobStore } from '../src/blob-store.ts'

test('keeps, lists and deletes files', async () => {
  const store = createBlobStore({ database: 'a' })
  assert.equal(await store.put('one', new Blob(['hello'])), true)
  assert.deepEqual(await store.keys(), ['one'])
  assert.ok(await createBlobStore({ database: 'a' }).get('one'), 'a second store sees the same file')
  assert.equal(await store.delete('one'), true)
  assert.equal(await store.get('one'), null)
})

test('files last for the visit when storage is blocked', async () => {
  const real = globalThis.indexedDB
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { open() { throw new Error('blocked') } } })
  try {
    const store = createBlobStore({ database: 'b' })
    assert.equal(await store.put('one', new Blob(['hello'])), false)
    assert.equal(await (await store.get('one'))?.text(), 'hello')
    assert.deepEqual(await store.keys(), ['one'])
    assert.equal(await store.delete('one'), false)
    assert.equal(await store.get('one'), null)
  } finally { Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: real }) }
})
