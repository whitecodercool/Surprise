export const DARK_ROOM_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export interface StoredRoom {
  code: string
  key: string
  handle: string
  invite: string
  joinedAt: number
  lastActiveAt: number
  lastCursor?: number
}

export interface StoredMessage {
  id: string
  roomCode: string
  handle: string
  text: string | null
  ts: number
  own: boolean
  attachment?: { type: 'image' | 'link'; url: string; name?: string }
  delivery?: 'pending' | 'sent'
}

const DB_NAME = 'ghost-dark-room'
const DB_VERSION = 1

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('rooms')) db.createObjectStore('rooms', { keyPath: 'code' })
      if (!db.objectStoreNames.contains('messages')) {
        const messages = db.createObjectStore('messages', { keyPath: 'id' })
        messages.createIndex('roomCode', 'roomCode', { unique: false })
        messages.createIndex('timestamp', 'ts', { unique: false })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function listRooms(): Promise<StoredRoom[]> {
  const db = await openDatabase()
  const rooms = await requestResult(
    db.transaction('rooms', 'readonly').objectStore('rooms').getAll()
  )
  db.close()
  return (rooms as StoredRoom[]).sort((a, b) => b.lastActiveAt - a.lastActiveAt)
}

export async function saveRoom(room: StoredRoom): Promise<void> {
  const db = await openDatabase()
  await requestResult(db.transaction('rooms', 'readwrite').objectStore('rooms').put(room))
  db.close()
}

export async function loadRoomMessages(roomCode: string): Promise<StoredMessage[]> {
  await pruneExpiredMessages()
  const db = await openDatabase()
  const messages = await requestResult(
    db
      .transaction('messages', 'readonly')
      .objectStore('messages')
      .index('roomCode')
      .getAll(roomCode)
  )
  db.close()
  return (messages as StoredMessage[]).sort((a, b) => a.ts - b.ts)
}

export async function saveMessage(message: StoredMessage): Promise<void> {
  const db = await openDatabase()
  await requestResult(db.transaction('messages', 'readwrite').objectStore('messages').put(message))
  db.close()
}

export async function pruneExpiredMessages(now = Date.now()): Promise<number> {
  const db = await openDatabase()
  const transaction = db.transaction('messages', 'readwrite')
  const index = transaction.objectStore('messages').index('timestamp')
  const request = index.openCursor(IDBKeyRange.upperBound(now - DARK_ROOM_RETENTION_MS))
  let deleted = 0
  await new Promise<void>((resolve, reject) => {
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) {
        resolve()
        return
      }
      cursor.delete()
      deleted += 1
      cursor.continue()
    }
    request.onerror = () => reject(request.error)
  })
  db.close()
  return deleted
}
