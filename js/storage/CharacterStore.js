window.TLT = window.TLT || {};

// IndexedDB persistence. If IndexedDB is unavailable (e.g. private browsing),
// it falls back to memory so the game still works for the session.
//   characters   : permanent Tribute profiles (keyPath id)
//   simulations  : temporary simulation state (keyPath characterId)
//   inventories  : items carried + items lying in the world (keyPath characterId)
TLT.Store = (function () {
  const DB_NAME = 'the-last-tribute';
  const CHARS = 'characters';
  const SIMS = 'simulations';
  const INVS = 'inventories';
  const VERSION = 3;

  let dbPromise = null;
  let useMemory = false;
  const mem = {};
  const memSims = {};
  const memInvs = {};

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      try {
        if (!window.indexedDB) throw new Error('IndexedDB not available');
        let opened = false;
        const req = indexedDB.open(DB_NAME, VERSION);
        req.onupgradeneeded = function () {
          const db = req.result;
          // Only ever ADD stores here. Older data must survive.
          if (!db.objectStoreNames.contains(CHARS)) {
            db.createObjectStore(CHARS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(SIMS)) {
            db.createObjectStore(SIMS, { keyPath: 'characterId' });
          }
          if (!db.objectStoreNames.contains(INVS)) {
            db.createObjectStore(INVS, { keyPath: 'characterId' });
          }
        };
        req.onsuccess = function () {
          opened = true;
          const db = req.result;
          db.onversionchange = function () { db.close(); };
          resolve(db);
        };
        req.onerror = function () { reject(req.error || new Error('IndexedDB open failed')); };
        req.onblocked = function () {
          console.warn('IndexedDB upgrade is waiting for other tabs of the game to close.');
          setTimeout(function () {
            if (!opened) reject(new Error('IndexedDB blocked'));
          }, 5000);
        };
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

    // Deleting a Tribute also deletes its simulation state and inventory
    remove: function (id) {
      const self = this;
      return run(CHARS, 'readwrite',
        function (s) { return s.delete(id); },
        function () { delete mem[id]; }
      ).then(function () { return self.removeSim(id); })
       .then(function () { return self.removeInv(id); });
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
    },

    // ----- inventory + world items (one atomic record per Tribute) -----

    saveInv: function (rec) {
      const data = copy(rec);
      return run(INVS, 'readwrite',
        function (s) { return s.put(data); },
        function () { memInvs[data.characterId] = data; return data.characterId; });
    },

    getInv: function (characterId) {
      return run(INVS, 'readonly',
        function (s) { return s.get(characterId); },
        function () { return memInvs[characterId] ? copy(memInvs[characterId]) : undefined; });
    },

    removeInv: function (characterId) {
      return run(INVS, 'readwrite',
        function (s) { return s.delete(characterId); },
        function () { delete memInvs[characterId]; });
    }
  };
})();