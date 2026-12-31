// Speaks with the program that runs and teaches the model. One order at a time.
let worker;
let started; // while it opens, and once it is open
let busy = false;
export const working = () => busy;
export const running = () => !!worker;

// A tiny program with one of the instructions the engine needs.
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
export const able = () => { try { return WebAssembly.validate(SIMD); } catch { return false; } };

/// Sends an order. `hear` gets what comes meanwhile; the result is every message.
function order(message, end, hear = () => {}) {
  if (busy) return Promise.reject(new Error("Your AI is still busy."));
  busy = true;
  return new Promise((ok, no) => {
    const all = {};
    const over = (then, value) => { busy = false; then(value); };
    worker.onmessage = ({ data }) => {
      if (data.error) return over(no, new Error(data.error));
      Object.assign(all, data);
      hear(data);
      if (data[end]) over(ok, all);
    };
    // The phone ended it, or it never started. The next order starts a new one.
    worker.onerror = (e) => { e.preventDefault?.(); close(); over(no, new Error("The model stopped. This phone may be short of memory. Try again.")); };
    worker.postMessage(message);
  });
}
function close() {
  worker?.terminate();
  worker = started = undefined;
}

/// Opens the model, with a download only if it is not on this phone yet.
export function open(hear) {
  return (started ??= (async () => {
    worker = new Worker("teach.js");
    try { return await order({ start: { ours: true } }, "ready", hear); } catch (e) { close(); throw e; }
  })());
}
export const ask = (question, hear) => order({ ask: question }, "done", hear);
export const teach = (lessons, hear) => order({ teach: lessons }, "done", hear);
export const read = (name, text) => order({ read: [name, text] }, "done");
export const make = () => order({ export: true }, "done");
export const wipe = () => order({ forget: true }, "done");
export const stop = () => worker?.postMessage({ stop: true });

// ---- what is on this phone, without starting the model

const list = async () => (await fetch("../teach/model/files.json")).json();

/// Whether the model was downloaded before.
export async function here() {
  try {
    const { id, files } = await list();
    if (!(await caches.has(`langrad-teach-${id}`))) return false;
    const kept = await (await caches.open(`langrad-teach-${id}`)).keys();
    return kept.length >= Object.values(files).flat().length;
  } catch { return false; }
}

// The same store, in the same form, as in site/teach/worker.js.
const store = (how, run) => new Promise((ok, no) => {
  const base = indexedDB.open("langrad-teach", 1);
  base.onupgradeneeded = () => base.result.createObjectStore("kept");
  base.onerror = () => no(base.error);
  base.onsuccess = () => {
    const t = base.result.transaction("kept", how);
    const r = run(t.objectStore("kept"));
    t.oncomplete = () => { base.result.close(); ok(r.result); };
    t.onabort = t.onerror = () => { base.result.close(); no(t.error); };
  };
});
export async function lessons() {
  try {
    const { id } = await list();
    const kept = await store("readonly", (s) => s.get(id));
    return kept ? JSON.parse(kept.lessons) : [];
  } catch { return []; }
}
export const erase = async () => { const { id } = await list(); await store("readwrite", (s) => s.delete(id)); };
