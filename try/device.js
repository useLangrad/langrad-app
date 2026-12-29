// The model on this device: keeps its files in the browser and runs it on the
// graphics card, beside the page. It only gets files and never sends a word.
import start, { begin_card, next_card, open_card } from "./card/langrad.js";
import { MODELS } from "./models.js";

// The page starts one of these for each model it uses: device.js?its-id
const MODEL = MODELS[decodeURIComponent(location.search.slice(1))];
const FOLDER = MODEL.folder;
const BASE = new URL(`../models/${FOLDER}/`, import.meta.url);
// Several ways to the same files. From some networks one connection in three to
// the website hardly moves, and a browser keeps using the one it has. Each of
// these is a connection of its own: also the third, as browsers do not mix
// requests with and without cookies. What the files must be is always asked
// from BASE, so another way can only be faster or slower, never change them.
const WAYS = [
  [BASE, "same-origin"],
  [new URL(`https://langrad-models.accuard.workers.dev/models/${FOLDER}/`), "omit"],
  [BASE, "omit"],
];
let way = 0;
const SLOW = 150e3; // bytes a second; below this the other way is tried
const LOOK = 6000; // milliseconds before judging
const AT_ONCE = 4;
const CONTEXT = 2048;
const say = (m) => postMessage(m);

let engine;
let pause; // ends the download
let stop = false;
let busy = false;

async function list() {
  const cached = await caches.open("langrad-try").catch(() => null);
  const url = new URL("list.json", BASE).href;
  try {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(`list.json: ${reply.status}`);
    await cached?.put(url, reply.clone()).catch(() => {});
    return await reply.json();
  } catch (e) {
    const old = await cached?.match(url);
    if (old) return old.json();
    throw e;
  }
}

const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true });

async function sizes(dir) {
  const all = new Map();
  for await (const [name, file] of dir.entries()) all.set(name, (await file.getFile()).size);
  return all;
}

// Why this browser cannot do it, or nothing.
async function problem() {
  if (MODEL.size > 200e6 && (/iPhone|iPad|Android|Mobile/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))))
    return "This model is too large for phones and tablets. Choose a smaller one, or open this page on a computer.";
  if (!navigator.gpu) return "This browser does not let pages use the graphics card. A new Chrome, Edge or Safari on a computer does.";
  const card = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }).catch(() => null);
  if (!card || card.info?.isFallbackAdapter) return "No usable graphics card was found.";
  if (card.limits.maxStorageBufferBindingSize < MODEL.needs || card.limits.maxBufferSize < MODEL.needs) return "The graphics card is too small for this model.";
  if (navigator.deviceMemory < MODEL.memory) return "This device has too little memory for this model.";
  if (!navigator.storage?.getDirectory) return "This browser cannot keep the model.";
}

async function look() {
  const why = await problem();
  if (why) return say({ is: "seen", why });
  const { parts } = await list();
  const have = await folder().then(sizes);
  const got = parts.filter((p) => have.get(p.path) === p.size).reduce((n, p) => n + p.size, 0);
  say({ is: "seen", got, size: parts.reduce((n, p) => n + p.size, 0) });
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function part(dir, p, signal, more) {
  for (let tries = 0, slow = 0; ; tries++) {
    let read = 0;
    const mine = way;
    const turn = new AbortController(); // gives up on this way, not on the download
    // After trying all ways twice the network itself is slow, and we wait.
    const watch = slow < 2 * WAYS.length && setTimeout(() => { if (read < Math.min(p.size, SLOW * LOOK / 1000)) turn.abort(); }, LOOK);
    try {
      const reply = await fetch(new URL(p.path, WAYS[mine][0]), { signal: AbortSignal.any([signal, turn.signal]), cache: "no-store", credentials: WAYS[mine][1] });
      if (!reply.ok) throw new Error(`the server answered ${reply.status}`);
      const bytes = new Uint8Array(p.size);
      for (const reader = reply.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes.set(value, read);
        read += value.length;
        more(value.length);
      }
      if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== p.sha256) throw new Error("a part arrived damaged");
      const file = await (await dir.getFileHandle(p.path, { create: true })).createSyncAccessHandle();
      try {
        file.truncate(0);
        if (file.write(bytes, { at: 0 }) !== p.size) throw new Error("There is not enough free space on this device.");
        file.flush();
      } finally {
        file.close();
      }
      return;
    } catch (e) {
      more(-read);
      if (signal.aborted || e.name === "QuotaExceededError") throw e;
      if (way === mine) way = (mine + 1) % WAYS.length;
      if (turn.signal.aborted) { slow++; tries--; continue; }
      if (tries === 4) throw e;
      await new Promise((go) => setTimeout(go, 1000 * 2 ** tries));
    } finally {
      clearTimeout(watch);
    }
  }
}

async function get() {
  const { parts } = await list();
  const dir = await folder();
  const have = await sizes(dir);
  const size = parts.reduce((n, p) => n + p.size, 0);
  const missing = parts.filter((p) => have.get(p.path) !== p.size);
  let got = size - missing.reduce((n, p) => n + p.size, 0);
  const { quota, usage } = await navigator.storage.estimate();
  if (quota - usage < size - got) throw new Error("There is not enough free space for this model. Private windows give pages little space.");
  // Asks the browser not to throw the model away when space gets short.
  await navigator.storage.persist?.().catch(() => {});
  pause = new AbortController();
  const ends = pause;
  let told = 0;
  const more = (n) => {
    got += n;
    if (performance.now() - told < 200) return;
    told = performance.now();
    say({ is: "got", got, size });
  };
  const next = async () => {
    for (let p; (p = missing.shift());) await part(dir, p, ends.signal, more);
  };
  try {
    await Promise.all(Array.from({ length: AT_ONCE }, next));
  } catch (e) {
    const paused = ends.signal.aborted;
    ends.abort();
    if (paused) return say({ is: "paused", got, size });
    throw e;
  } finally {
    pause = undefined;
  }
  say({ is: "got", got: size, size });
  say({ is: "whole" });
}

const text = () => new TextDecoder().decode(new Uint8Array(engine.memory.buffer, engine.text_at(), engine.text_size()));
const right = (code) => {
  if (code < 0) throw new Error(text());
  return code === 1;
};
const give = (value) => {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const at = engine.room(bytes.length);
  new Uint8Array(engine.memory.buffer, at, bytes.length).set(bytes);
};

async function open() {
  const { files, parts } = await list();
  const dir = await folder();
  engine ??= await start();
  let next = 0;
  let read = 0;
  const size = files.reduce((n, f) => n + f.size, 0);
  for (const file of files) {
    const at = engine.room(file.size);
    let to = 0;
    for (const p of parts.slice(next, next += file.parts)) {
      const bytes = new Uint8Array(await (await (await dir.getFileHandle(p.path)).getFile()).arrayBuffer());
      if (bytes.length !== p.size) throw new Error("A part of the model is missing. Remove it and get it again.");
      new Uint8Array(engine.memory.buffer, at + to, bytes.length).set(bytes);
      to += bytes.length;
      read += bytes.length;
      say({ is: "opening", percent: Math.floor(80 * read / size) });
    }
  }
  right(await open_card(CONTEXT));
  say({ is: "open" });
}

async function ask({ question }) {
  stop = false;
  give(question);
  right(await begin_card());
  const began = performance.now();
  let looked = began;
  let pieces = 0;
  while (!stop && right(await next_card())) {
    pieces++;
    say({ is: "text", text: text() });
    // Lets a "stop" from the page in.
    if (performance.now() - looked > 50) {
      await new Promise((go) => setTimeout(go));
      looked = performance.now();
    }
  }
  say({ is: "done", speed: 1000 * pieces / Math.max(1, performance.now() - began) });
}

async function remove() {
  await (await navigator.storage.getDirectory()).removeEntry(FOLDER, { recursive: true });
  await look();
}

function pieces({ text: words }) {
  const bytes = new TextEncoder().encode(words);
  const at = engine.room(bytes.length);
  new Uint8Array(engine.memory.buffer, at, bytes.length).set(bytes);
  right(engine.pieces());
  say({ is: "pieces", pieces: JSON.parse(text()) });
}

const orders = { look, get, open, ask, remove, pieces };
onmessage = async ({ data }) => {
  if (data.do === "pause") return pause?.abort();
  if (data.do === "stop") return void (stop = true);
  if (busy) return say({ is: "wrong", of: data.do, why: "The model is still busy." });
  busy = true;
  try {
    await orders[data.do](data);
  } catch (e) {
    const memory = e instanceof WebAssembly.RuntimeError || e instanceof RangeError;
    say({ is: "wrong", of: data.do, why: memory ? "There was not enough memory for this model." : e instanceof TypeError && data.do === "get" ? "The connection was lost. What arrived is kept." : String(e?.message ?? e) });
  } finally {
    busy = false;
  }
};
