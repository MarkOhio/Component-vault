// Thin promise wrapper around IndexedDB. One database per account scope
// ("local" for signed-out use, "u-<uid>" per signed-in user).

const STORES = ['components', 'collections'];

export class LocalDatabase {
  constructor() {
    this.db = null;
    this.scope = null;
  }

  open(scope) {
    this.close();
    this.scope = scope;
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(`component-vault-${scope}`, 1);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        this.db = req.result;
        resolve();
      };
      req.onerror = () => reject(req.error || new Error('Could not open local storage.'));
    });
  }

  close() {
    if (this.db) this.db.close();
    this.db = null;
  }

  _tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(store, mode);
      const os = tx.objectStore(store);
      let result;
      Promise.resolve(fn(os)).then((r) => (result = r));
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Local storage write failed.'));
    });
  }

  getAll(store) {
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  get(store, id) {
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(store, 'readonly').objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  put(store, record) {
    return this._tx(store, 'readwrite', (os) => os.put(record));
  }

  putMany(store, records) {
    return this._tx(store, 'readwrite', (os) => records.forEach((r) => os.put(r)));
  }

  delete(store, id) {
    return this._tx(store, 'readwrite', (os) => os.delete(id));
  }

  clear(store) {
    return this._tx(store, 'readwrite', (os) => os.clear());
  }
}

export const localDb = new LocalDatabase();
