// Runs the engine beside the page, so the page stays responsive.
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "model.safetensors"];
let engine;
let stop = false;

const say = (m) => postMessage(m);
const text = () => new TextDecoder().decode(new Uint8Array(engine.memory.buffer, engine.text_at(), engine.text_size()));

// Kept by the browser, so the model is downloaded once and later works offline.
async function kept(url) {
  const cache = await self.caches?.open("langrad-model-1").catch(() => null);
  const old = await cache?.match(url);
  if (old) return { reply: old };
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
  return { reply, cache };
}

async function give(name) {
  const url = new URL(`model/${name}`, location.href).href;
  const { reply, cache } = await kept(url);
  const size = Number(reply.headers.get("Content-Length"));
  const parts = [];
  let got = 0;
  for (const reader = reply.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (size > 1e6) say({ percent: Math.min(100, Math.floor(100 * got / size)), bytes: size });
  }
  const at = engine.room(got);
  let to = at;
  for (const p of parts) {
    new Uint8Array(engine.memory.buffer, to, p.length).set(p);
    to += p.length;
  }
  // Without room in the browser's store it is simply downloaded again.
  await cache?.put(url, new Response(new Blob(parts), { headers: { "Content-Length": got } })).catch(() => {});
}

async function start() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch("langrad.wasm"));
  engine = instance.exports;
  for (const name of FILES) await give(name);
  if (engine.open(2048) < 0) throw new Error(text());
  say({ ready: true });
}

async function ask(question) {
  stop = false;
  const raw = new TextEncoder().encode(JSON.stringify(question));
  const at = engine.room(raw.length);
  new Uint8Array(engine.memory.buffer, at, raw.length).set(raw);
  if (engine.begin() < 0) throw new Error(text());
  const began = performance.now();
  let tokens = 0;
  let looked = began;
  while (!stop) {
    const more = engine.next();
    if (more < 0) throw new Error(text());
    if (!more) break;
    tokens += 1;
    say({ text: text() });
    // Let a "stop" from the page in.
    if (performance.now() - looked > 50) {
      await new Promise((go) => setTimeout(go));
      looked = performance.now();
    }
  }
  say({ done: true, tokens, speed: 1000 * tokens / (performance.now() - began) });
}

const guard = (work) => work.catch((e) => say({ error: String(e?.message ?? e) }));
onmessage = ({ data }) => {
  if (data.stop) stop = true;
  else guard(ask(data));
};
guard(start());
