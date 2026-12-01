/* =========================================================
   数据层
   - records：记录本体（轻量，不含图片）
   - files  ：证书原件（Blob），按记录 id 存，用到才取
   失败自动降级到 localStorage
   ========================================================= */
(function () {
  'use strict';

  const DB_NAME    = 'award-file';
  const STORE      = 'records';
  const FILE_STORE = 'files';
  const VER        = 2;
  const LS_KEY     = 'af.records';
  const LS_FILES   = 'af.files';

  let mode = 'idb';   // 'idb' | 'ls'
  let db = null;
  let ready = null;
  let storageOk = true;

  function openDB() {
    return new Promise(resolve => {
      let settled = false;
      const done = (handle, m) => {
        if (settled) return;
        settled = true;
        mode = m;
        db = handle;
        resolve();
      };

      if (!('indexedDB' in window)) return done(null, 'ls');

      let req;
      try {
        req = indexedDB.open(DB_NAME, VER);
      } catch (e) {
        return done(null, 'ls');
      }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) {
          d.createObjectStore(STORE, { keyPath: 'id' });
        }
        if (!d.objectStoreNames.contains(FILE_STORE)) {
          d.createObjectStore(FILE_STORE);
        }
      };
      req.onsuccess = () => done(req.result, 'idb');
      req.onerror   = () => done(null, 'ls');
      req.onblocked = () => done(null, 'ls');
    });
  }

  function ensure() {
    if (!ready) ready = openDB().then(() => {
      try {
        localStorage.setItem('af.__probe', '1');
        localStorage.removeItem('af.__probe');
        storageOk = true;
      } catch (e) {
        storageOk = false;
      }
    });
    return ready;
  }

  function p(req) {
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror   = () => rej(req.error);
    });
  }

  function lsAll() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]') || []; }
    catch (e) { return []; }
  }
  function lsSave(arr) { localStorage.setItem(LS_KEY, JSON.stringify(arr)); }

  function lsFiles() {
    try { return JSON.parse(localStorage.getItem(LS_FILES) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function lsFilesSave(obj) { localStorage.setItem(LS_FILES, JSON.stringify(obj)); }

  function blobToDataUrl(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  const repo = {
    init: ensure,
    storageMode: () => mode,
    storageOk: () => storageOk,

    async all() {
      await ensure();
      if (mode === 'ls') return lsAll();
      const tx = db.transaction(STORE, 'readonly');
      return (await p(tx.objectStore(STORE).getAll())) || [];
    },

    async put(rec) {
      await ensure();
      if (mode === 'ls') {
        const arr = lsAll();
        const i = arr.findIndex(x => x.id === rec.id);
        if (i >= 0) arr[i] = rec; else arr.push(rec);
        lsSave(arr);
        return rec;
      }
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(rec);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
      return rec;
    },

    async remove(id) {
      await ensure();
      await repo.deleteFile(id);
      if (mode === 'ls') {
        lsSave(lsAll().filter(x => x.id !== id));
        return;
      }
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    },

    async bulkPut(list) {
      await ensure();
      if (mode === 'ls') {
        const map = new Map(lsAll().map(x => [x.id, x]));
        (list || []).forEach(x => map.set(x.id, x));
        lsSave([...map.values()]);
        return;
      }
      const tx = db.transaction(STORE, 'readwrite');
      const s = tx.objectStore(STORE);
      (list || []).forEach(x => s.put(x));
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    },

    async clear() {
      await ensure();
      if (mode === 'ls') { lsSave([]); lsFilesSave({}); return; }
      const tx = db.transaction([STORE, FILE_STORE], 'readwrite');
      tx.objectStore(STORE).clear();
      tx.objectStore(FILE_STORE).clear();
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    },

    /* ---------- 证书原件 ---------- */
    async putFile(id, blob) {
      await ensure();
      if (mode === 'ls') {
        const files = lsFiles();
        files[id] = await blobToDataUrl(blob);
        lsFilesSave(files);
        return;
      }
      const tx = db.transaction(FILE_STORE, 'readwrite');
      tx.objectStore(FILE_STORE).put(blob, id);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    },

    async getFile(id) {
      await ensure();
      if (mode === 'ls') {
        const dataUrl = lsFiles()[id];
        if (!dataUrl) return null;
        const res = await fetch(dataUrl);
        return await res.blob();
      }
      const tx = db.transaction(FILE_STORE, 'readonly');
      return (await p(tx.objectStore(FILE_STORE).get(id))) || null;
    },

    async deleteFile(id) {
      await ensure();
      if (mode === 'ls') {
        const files = lsFiles();
        if (files[id]) { delete files[id]; lsFilesSave(files); }
        return;
      }
      const tx = db.transaction(FILE_STORE, 'readwrite');
      tx.objectStore(FILE_STORE).delete(id);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
    }
  };

  window.AF = window.AF || {};
  window.AF.db = repo;
})();
