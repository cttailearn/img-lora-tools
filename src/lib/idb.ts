type StoreName = 'labels' | 'crops'

const DB_NAME = 'image-labeler'
const DB_VERSION = 1

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('labels')) db.createObjectStore('labels')
      if (!db.objectStoreNames.contains('crops')) db.createObjectStore('crops')
    }
  })
  return dbPromise
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        const s = t.objectStore(store)
        const req = fn(s)
        req.onsuccess = () => resolve(req.result as T)
        req.onerror = () => reject(req.error)
      }),
  )
}

export async function idbGetOne<T>(store: StoreName, key: string): Promise<T | undefined> {
  return tx<T | undefined>(store, 'readonly', (s) => s.get(key))
}

export async function idbSetOne<T>(store: StoreName, key: string, value: T): Promise<void> {
  await tx(store, 'readwrite', (s) => s.put(value as any, key))
}

export async function idbDelete(store: StoreName, key: string): Promise<void> {
  await tx(store, 'readwrite', (s) => s.delete(key))
}

export async function idbGetAllWithPrefix<T>(store: StoreName, prefix: string): Promise<Array<[string, T]>> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const out: Array<[string, T]> = []
    const t = db.transaction(store, 'readonly')
    const s = t.objectStore(store)
    const cursorReq = s.openCursor()
    cursorReq.onerror = () => reject(cursorReq.error)
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result
      if (!cursor) {
        resolve(out)
        return
      }
      const key = cursor.key
      if (typeof key === 'string' && key.startsWith(prefix)) out.push([key, cursor.value as T])
      cursor.continue()
    }
  })
}

