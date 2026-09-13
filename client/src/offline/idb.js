/**
 * Minimal promise-based IndexedDB wrapper for the offline logbook queue.
 * No authentication secrets are ever stored here.
 */

const DB_NAME = 'uimms-offline';
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('dailyActivities')) {
        const store = db.createObjectStore('dailyActivities', { keyPath: 'localId', autoIncrement: true });
        store.createIndex('state', 'state', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txRequest(db, storeName, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const request = fn(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function addQueueItem(store, record) {
  const db = await openDb();
  const result = await txRequest(db, store, 'readwrite', (s) => s.add(record));
  db.close();
  return result;
}

export async function getAllQueueItems(store) {
  const db = await openDb();
  const result = await txRequest(db, store, 'readonly', (s) => s.getAll());
  db.close();
  return result || [];
}

export async function updateQueueItem(store, localId, patch) {
  const db = await openDb();
  await txRequest(db, store, 'readwrite', (s) => {
    const getReq = s.get(localId);
    getReq.onsuccess = () => {
      const record = getReq.result;
      if (record) {
        s.put({ ...record, ...patch });
      }
    };
    return getReq;
  });
  db.close();
}

export async function removeQueueItem(store, localId) {
  const db = await openDb();
  await txRequest(db, store, 'readwrite', (s) => s.delete(localId));
  db.close();
}

export async function clearQueueStore(store) {
  const db = await openDb();
  await txRequest(db, store, 'readwrite', (s) => s.clear());
  db.close();
}