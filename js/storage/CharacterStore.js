window.TLT = window.TLT || {};

// IndexedDB persistence. If IndexedDB is unavailable (e.g. private browsing),
// it falls back to memory so the game still works for the session.
TLT.Store = (function () {
  const DB_NAME = 'the-last-tribute';
  const STORE = 'characters';
  const VERSION = 1;

  let dbPromise = null;
  let useMemory = false;
  const mem = {};

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) throw new Error('IndexedDB not available');
        const req = indexedDB.open(DB_NAME, VERSION);
        req.onupgradeneeded = function () {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
        req.onblocked = function () { reject(new Error('IndexedDB blocked')); };
      } catch (e) {
        reject(e);
      }
    }).then(function (db) {
      try {
        if (navigator.storage && navigator.storage.persist) {
          navigator.storage.persist().catch(function () {});
        }
      } catch (e) { /* ignore */ }
      return db;
    }).catch(function (err) {
      console.warn('Storage fallback to memory:', err);
      useMemory = true;
      return null;
    });
    return dbPromise;
  }

  function run(mode, work, memWork) {
    return open().then(function (db) {
      if (!db) return memWork();
      return new Promise(function (resolve, reject) {
        try {
          const t = db.transaction(STORE, mode);
          const req = work(t.objectStore(STORE));
          let result;
          req.onsuccess = function () { result = req.result; };
          t.oncomplete = function () { resolve(result); };
          t.onerror = function () { reject(t.error || new Error('Transaction failed')); };
          t.onabort = function () { reject(t.error || new Error('Transaction aborted')); };
        } catch (e) {
          reject(e);
        }
      });
    });
  }

  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  return {
    // True when data survives a page refresh
    persistent: function () { return !useMemory; },

    save: function (c) {
      const data = copy(c);
      return run('readwrite',
        function (s) { return s.put(data); },
        function () { mem[data.id] = data; return data.id; });
    },

    get: function (id) {
      return run('readonly',
        function (s) { return s.get(id); },
        function () { return mem[id] ? copy(mem[id]) : undefined; });
    },

    getAll: function () {
      return run('readonly',
        function (s) { return s.getAll(); },
        function () { return Object.keys(mem).map(function (k) { return copy(mem[k]); }); }
      ).then(function (list) {
        return (list || []).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      });
    },

    remove: function (id) {
      return run('readwrite',
        function (s) { return s.delete(id); },
        function () { delete mem[id]; });
    }
  };
})();
