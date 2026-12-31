/**
 * Keeps files in the browser with IndexedDB. When the browser has no room, or blocks
 * storage as some private windows do, files last until the page closes instead of failing.
 */
export interface BlobStore {
  /** Resolves to true when the file will survive a reload, false when it lasts for this visit only. */
  put(id: string, blob: Blob): Promise<boolean>
  get(id: string): Promise<Blob | null>
  /** Resolves to false when a saved copy could not be removed. */
  delete(id: string): Promise<boolean>
  keys(): Promise<string[]>
}

export interface BlobStoreOptions {
  /** IndexedDB database name. Use one that is unique to your app. */
  database: string
  store?: string
}

export function createBlobStore({ database, store = 'files' }: BlobStoreOptions): BlobStore {
  const visitOnly = new Map<string, Blob>()
  let opening: Promise<IDBDatabase> | null = null

  function open(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(database, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(store)
      request.onsuccess = () => {
        const db = request.result
        // Let another tab upgrade or delete the database, and reopen next time.
        db.onversionchange = () => { db.close(); opening = null }
        db.onclose = () => { opening = null }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch((error) => { opening = null; throw error })
    return opening
  }

  async function run<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store, mode)
      const request = action(transaction.objectStore(store))
      // Wait for the transaction: a full disk is only reported when it commits.
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? request.error)
    })
  }

  return {
    async put(id, blob) {
      try {
        await run('readwrite', (s) => s.put(blob, id))
        visitOnly.delete(id)
        return true
      } catch {
        visitOnly.set(id, blob)
        return false
      }
    },
    async get(id) {
      const held = visitOnly.get(id)
      if (held) return held
      try { return (await run<Blob | undefined>('readonly', (s) => s.get(id))) ?? null } catch { return null }
    },
    async delete(id) {
      visitOnly.delete(id)
      try { await run('readwrite', (s) => s.delete(id)); return true } catch { return false }
    },
    async keys() {
      let saved: string[] = []
      try { saved = (await run('readonly', (s) => s.getAllKeys())).map(String) } catch { /* storage is blocked */ }
      return [...new Set([...saved, ...visitOnly.keys()])]
    },
  }
}
