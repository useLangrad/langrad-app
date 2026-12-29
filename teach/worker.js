// Runs the model beside the page, so the page stays responsive.
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "model.safetensors"];
let engine;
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

// The browser keeps the files, so the second visit needs no download.
async function open() {
  const list = await (await fetch("model/files.json")).json();
  const cache = await self.caches?.open(`langrad-teach-${list.id}`).catch(() => null);
  for (const name of await self.caches?.keys().catch(() => []) ?? []) {
    if (name.startsWith("langrad-teach-") && name !== `langrad-teach-${list.id}`) await caches.delete(name);
  }
  const total = FILES.flatMap((f) => list.files[f]).reduce((n, p) => n + p.size, 0);
  let got = 0;
  for (const file of FILES) {
    const all = [];
    for (const part of list.files[file]) {
      const url = new URL(`model/${part.name}`, location.href).href;
      const old = await cache?.match(url);
      const reply = old ?? await fetch(url);
      if (!reply.ok) throw new Error(`The model could not be loaded (${reply.status}).`);
      const pieces = [];
      for (const reader = reply.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces.push(value);
        got += value.length;
        say({ percent: Math.min(100, Math.floor(100 * got / total)), bytes: total, kept: !!old });
      }
      if (pieces.reduce((n, p) => n + p.length, 0) !== part.size) throw new Error("The download was cut off. Load the page again.");
      if (!old) await cache?.put(url, new Response(new Blob(pieces))).catch(() => {});
      all.push(...pieces);
    }
    give(all);
  }
  check(engine.open(512));
}

async function answer(question, untaught) {
  giveJson({ question, untaught, most: 80, seed: 1 });
  check(engine.begin());
  while (!stop && check(engine.next())) {
    say({ piece: text() });
    await breathe();
  }
}

async function teach(pair) {
  const began = performance.now();
  giveJson(pair);
  check(engine.lesson());
  while (!stop && check(engine.study())) {
    say({ study: JSON.parse(text()) });
    await breathe();
  }
  const end = stop ? { stopped: true } : JSON.parse(text());
  say({ taught: { ...end, seconds: (performance.now() - began) / 1000 } });
}

async function start() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch("teach.wasm"));
  engine = instance.exports;
  await open();
  say({ ready: true });
}

let queue = Promise.resolve();
const next = (work) => { queue = queue.then(work).catch((e) => say({ error: String(e?.message ?? e) })); };
onmessage = ({ data: m }) => {
  if (m.stop) { stop = true; return; }
  next(async () => {
    stop = false;
    if (m.start) await start();
    if (m.ask) await answer(m.ask, !!m.untaught);
    if (m.teach) await teach(m.teach);
    if (m.forget) check(engine.forget());
    if (!m.start) say({ done: true });
  });
};
