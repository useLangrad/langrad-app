// Runs the model beside the page, so the page stays responsive.
// Where the files are: beside this one, or where another page says (site/app).
const HOME = self.TEACH ?? location.href;
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "model.safetensors"];
let engine;
// The calls for the graphics card, while the lessons of the open model run there.
let card = null;
let stop = false;

const say = (m) => postMessage(m);
const text = () => new TextDecoder().decode(new Uint8Array(engine.memory.buffer, engine.text_at(), engine.text_size()));
const check = (code) => { if (code < 0) throw new Error(text()); return code; };
const breathe = () => new Promise((go) => setTimeout(go));

function give(parts) {
  const size = parts.reduce((n, p) => n + p.length, 0);
  let to = engine.room(size);
  for (const p of parts) {
    new Uint8Array(engine.memory.buffer, to, p.length).set(p);
    to += p.length;
  }
}
const giveJson = (v) => give([new TextEncoder().encode(JSON.stringify(v))]);

const made = () => new Uint8Array(engine.memory.buffer, engine.made_at(), engine.made_size()).slice();

// What was learned stays in this browser, apart for each model.
const kept = (how, run) => new Promise((go, fail) => {
  const ask = indexedDB.open("langrad-teach", 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore("kept");
  ask.onerror = () => fail(ask.error);
  ask.onsuccess = () => {
    const t = ask.result.transaction("kept", how);
    const r = run(t.objectStore("kept"));
    t.oncomplete = () => { ask.result.close(); go(r?.result); };
    t.onabort = t.onerror = () => { ask.result.close(); fail(t.error); };
  };
});
let model = "";
async function keep() {
  try {
    check(engine.keep());
    const v = { lessons: text(), learned: made() };
    await kept("readwrite", (s) => s.put(v, model));
    return true;
  } catch { return false; } // private windows and full disks; the lessons still work
}

const MOST = 700e6; // the page keeps the model twice while it loads

async function pieces(reply, seen) {
  const all = [];
  for (const reader = reply.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) return all;
    all.push(value);
    seen(value.length);
  }
}

// The browser keeps the files, so the second visit needs no download.
async function ours() {
  const list = await (await fetch(new URL("model/files.json", HOME))).json();
  const cache = await self.caches?.open(`langrad-teach-${list.id}`).catch(() => null);
  for (const name of await self.caches?.keys().catch(() => []) ?? []) {
    if (name.startsWith("langrad-teach-") && name !== `langrad-teach-${list.id}`) await caches.delete(name);
  }
  const total = FILES.flatMap((f) => list.files[f]).reduce((n, p) => n + p.size, 0);
  let got = 0;
  for (const file of FILES) {
    const all = [];
    for (const part of list.files[file]) {
      const url = new URL(`model/${part.name}`, HOME).href;
      const old = await cache?.match(url);
      const reply = old ?? await fetch(url);
      if (!reply.ok) throw new Error(`The model could not be loaded (${reply.status}).`);
      const some = await pieces(reply, (n) => { got += n; say({ percent: Math.min(100, Math.floor(100 * got / total)), bytes: total, kept: !!old }); });
      if (some.reduce((n, p) => n + p.length, 0) !== part.size) throw new Error("The download was cut off. Load the page again.");
      if (!old) await cache?.put(url, new Response(new Blob(some))).catch(() => {});
      all.push(...some);
    }
    give(all);
  }
  return list.id;
}

// A public model on Hugging Face, straight from there.
async function hub(name) {
  const at = /^(?:https:\/\/huggingface\.co\/)?([\w.-]+\/[\w.-]+?)\/?$/.exec(name.trim())?.[1];
  if (!at) throw new Error("Write the name as on Hugging Face, such as HuggingFaceTB/SmolLM2-135M-Instruct.");
  for (const file of FILES) {
    const reply = await fetch(`https://huggingface.co/${at}/resolve/main/${file}`).catch(() => { throw new Error("Hugging Face does not answer."); });
    if (!reply.ok && file === "tokenizer_config.json") { give([new TextEncoder().encode("{}")]); continue; }
    if (!reply.ok) throw new Error(reply.status === 404 && file === "model.safetensors" ? "This model has no model.safetensors in one piece. Larger models need the app." : `${file} of ${at} could not be loaded (${reply.status}).`);
    const total = Number(reply.headers.get("Content-Length")) || 0;
    if (total > MOST) throw new Error("This model is too large for a web page. Use the app for it.");
    let got = 0;
    give(await pieces(reply, (n) => {
      got += n;
      if (got > MOST) throw new Error("This model is too large for a web page. Use the app for it.");
      if (file === "model.safetensors") say({ percent: total ? Math.min(100, Math.floor(100 * got / total)) : 0, bytes: total || got });
    }));
  }
  return `hub:${at}`;
}

// The files of a model on this device. They are read here and not sent.
async function files(all) {
  const digest = [];
  for (const file of FILES) {
    const f = all.find((f) => f.name === file);
    if (!f && file === "tokenizer_config.json") { give([new TextEncoder().encode("{}")]); continue; }
    if (!f) throw new Error(`Choose ${file} too. Needed are config.json, tokenizer.json and model.safetensors.`);
    if (f.size > MOST) throw new Error("This model is too large for a web page. Use the app for it.");
    const raw = new Uint8Array(await f.arrayBuffer());
    give([raw]);
    if (file !== "tokenizer_config.json") digest.push(...new Uint8Array(await crypto.subtle.digest("SHA-256", raw)));
  }
  const id = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(digest)));
  return "own:" + [...id.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function open(from) {
  model = from.files ? await files(from.files) : from.hub ? await hub(from.hub) : await ours();
  check(engine.open(512));
  const old = await kept("readonly", (s) => s.get(model)).catch(() => null);
  if (!old) return [];
  try {
    give([old.learned]);
    give([new TextEncoder().encode(old.lessons)]);
    check(engine.recall());
    return JSON.parse(old.lessons);
  } catch {
    check(engine.forget());
    return [];
  }
}

async function answer(question, untaught) {
  giveJson({ question, untaught, most: 80, seed: 1 });
  check(engine.begin());
  while (!stop && check(engine.next())) {
    say({ piece: text() });
    await breathe();
  }
}

async function teach(lessons) {
  const began = performance.now();
  giveJson(lessons);
  check(engine.lessons());
  while (!stop && check(card ? await card.study_card() : engine.study())) {
    say({ study: JSON.parse(text()) });
    await breathe();
  }
  const end = stop ? { stopped: true } : JSON.parse(text());
  say({ taught: { ...end, seconds: (performance.now() - began) / 1000, kept: await keep(), card: !!card } });
}

// The engine that can use the graphics card, where the browser has one for
// pages. Everything else is the same in both, so any failure means the other.
async function withCard() {
  if (!navigator.gpu) return null;
  try {
    const calls = await import("./card/teach.js");
    return { calls, exports: await calls.default() };
  } catch { return null; }
}

// What the browser tells about the card it gives to pages. The engine asks
// for the same one: the strong card, where a device has two.
async function named() {
  const info = (await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }).catch(() => null))?.info ?? {};
  const words = info.description || [info.vendor, info.device || info.architecture].filter(Boolean).join(" ");
  return words.replace(/[^\w .,()+-]/g, "").slice(0, 60);
}

async function start(from) {
  const made = await withCard();
  card = null;
  engine = made ? made.exports : (await WebAssembly.instantiateStreaming(fetch(new URL("teach.wasm", HOME)))).instance.exports;
  const lessons = await open(from);
  let name = "";
  // A card that cannot hold this model is no error: the lessons stay on the CPU.
  if (made && await made.calls.open_card().catch(() => -1) > 0) { card = made.calls; name = text().replace("(BrowserWebGpu)", "").trim() || await named(); }
  say({ ready: true, lessons, card: !!card, name });
}

let queue = Promise.resolve();
const next = (work) => { queue = queue.then(work).catch((e) => say({ error: String(e?.message ?? e) })); };
onmessage = ({ data: m }) => {
  if (m.stop) { stop = true; return; }
  next(async () => {
    stop = false;
    if (m.start) await start(m.start);
    if (m.ask) await answer(m.ask, !!m.untaught);
    if (m.teach) await teach(m.teach);
    if (m.read) {
      giveJson(m.read);
      check(engine.file());
      say({ found: JSON.parse(text()) });
    }
    if (m.export) {
      check(engine.export());
      const file = made();
      postMessage({ file }, [file.buffer]);
    }
    if (m.forget) {
      check(engine.forget());
      await kept("readwrite", (s) => s.delete(model)).catch(() => {});
    }
    if (!m.start) say({ done: true });
  });
};
