window.TLT = window.TLT || {};

// IndexedDB persistence. If IndexedDB is unavailable (e.g. private browsing),
// it falls back to memory so the game still works for the session.
//   characters  : permanent Tribute profiles (keyPath id)
//   simulations : temporary simulation state (keyPath characterId)
TLT.Store = (function () {
  const DB_NAME = 'the-last-tribute';
  const CHARS = 'characters';
  const SIMS = 'simulations';
  const VERSION = 2;

  let dbPromise = null;
  let useMemory = false;
  const mem = {};
  const memSims = {};

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) throw new Error('IndexedDB not available');
        const req = indexedDB.open(DB_NAME, VERSION);
        req.onupgradeneeded = function () {
          const db = req.result;
          // Only ever ADD stores here. Version 1 data must survive.
          if (!db.objectStoreNames.contains(CHARS)) {
            db.createObjectStore(CHARS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(SIMS)) {
            db.createObjectStore(SIMS, { keyPath: 'characterId' });
          }
        };
        req.onsuccess = function () {
          const db = req.result;
          db.onversionchange = function () { db.close(); };
          resolve(db);
        };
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

  function run(storeName, mode, work, memWork) {
    return open().then(function (db) {
      if (!db) return memWork();
      return new Promise(function (resolve, reject) {
        try {
          const t = db.transaction(storeName, mode);
          const req = work(t.objectStore(storeName));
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

    // ----- character profiles -----

    save: function (c) {
      const data = copy(c);
      return run(CHARS, 'readwrite',
        function (s) { return s.put(data); },
        function () { mem[data.id] = data; return data.id; });
    },

    get: function (id) {
      return run(CHARS, 'readonly',
        function (s) { return s.get(id); },
        function () { return mem[id] ? copy(mem[id]) : undefined; });
    },

    getAll: function () {
      return run(CHARS, 'readonly',
        function (s) { return s.getAll(); },
        function () { return Object.keys(mem).map(function (k) { return copy(mem[k]); }); }
      ).then(function (list) {
        return (list || []).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      });
    },

    // Deleting a Tribute also deletes its simulation state
    remove: function (id) {
      const self = this;
      return run(CHARS, 'readwrite',
        function (s) { return s.delete(id); },
        function () { delete mem[id]; }
      ).then(function () { return self.removeSim(id); });
    },

    // ----- simulation state -----

    saveSim: function (rec) {
      const data = copy(rec);
      return run(SIMS, 'readwrite',
        function (s) { return s.put(data); },
        function () { memSims[data.characterId] = data; return data.characterId; });
    },

    getSim: function (characterId) {
      return run(SIMS, 'readonly',
        function (s) { return s.get(characterId); },
        function () { return memSims[characterId] ? copy(memSims[characterId]) : undefined; });
    },

    removeSim: function (characterId) {
      return run(SIMS, 'readwrite',
        function (s) { return s.delete(characterId); },
        function () { delete memSims[characterId]; });
    }
  };
})();