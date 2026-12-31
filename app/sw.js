// Written by tools/app-version.mjs: the version, and every file with its type and check sum.
const VERSION = "02cc0c40";
const FILES = {"./":["text/html"],"page.css":["text/css","sha256-NCV5hNMMHO6Qlnh2RklMxqIFrjY5TT3WzoKFF0kcJ1A="],"page.js":["text/javascript","sha256-ti0EocsK4VXM/7AC2CHP0vywUzWd/Ws8sE2adzw7EDI="],"where.js":["text/javascript","sha256-hyVPY0Gx0au+0c3YmB5eG/qKGAryzIql9T/y1Fzaj+c="],"lessons.js":["text/javascript","sha256-SQCbFc8N0/lLJf23r8cJwP2OOjHatl7hyafpJgH4MmI="],"save.js":["text/javascript","sha256-JEr20k/mwSmpnG+BJY3sSZXeEcnVXxBQ7g35SnV4RxQ="],"teacher.js":["text/javascript","sha256-RQqP3iDs/525553fnskYPrQOGnd8zAvC/UUKkKISlks="],"teach.js":["text/javascript","sha256-d7LhuOQ6nbErvGAr2YDqM2ZYOHjP6wgR9B0SUNgmrXw="],"chat.js":["text/javascript","sha256-FvyjZG5FAuUiWmDB19S/fYIyN/urM9ofvRw1PxyvaNc="],"chats.js":["text/javascript","sha256-vKyu20whUrs9MLvht+Jh8P36TjaJJo2+8gPEEz7hIns="],"models.js":["text/javascript","sha256-Td87iy/xad98AUqgOg+EFDkV9gZ8se7sxZuxuDbdxdg="],"words.js":["text/javascript","sha256-ikswJPBj4TvAlOK65XWDRmYCnrswYoBbbG4tyAxUCfE="],"device.js":["text/javascript","sha256-MUJzDUMAV5WiaUU4CzGjnlK6neBnwz0Kkr80nI0ByLE="],"../try/chain.js":["text/javascript","sha256-hPhMgmVkUIncQjSHmqpN33JjTPeUfC/iRleJmvjvGVY="],"../try/limit.js":["text/javascript","sha256-lAftKOkkGlGHsu5+gFWaoKctSQpnOseYxveNl15oX7o="],"../try/market.js":["text/javascript","sha256-tJatwOqIcFkyJQDl9VrTloT4I1EL+pP6YCp1zBdiXhk="],"../try/models.js":["text/javascript","sha256-p62vm4EMkVEcrYADOguTxbiE45SRegN14NwBYqRL+hM="],"../try/vault.js":["text/javascript","sha256-GyBBQXw8bZOgHO4FsNZOSYEv1obo0JVwU5Q/I+5zoTE="],"qr.svg":["image/svg+xml","sha256-XVQ+KQzzE7X/yn2WiQ7/VafLa1JkOvX1XU7b4Dnp2ts="],"../icon.svg":["image/svg+xml","sha256-cLanUAkjRVdqFbqVVYdJwD0t4CU0sTSnYK5ZvbSSAdQ="],"../fonts/geist-latin-wght-normal.woff2":["font/woff2","sha256-GfnJJUaqMAwxIjXjElrxuBOU2NuaS8SkJc1bZB0tVOE="],"../fonts/geist-mono-latin-wght-normal.woff2":["font/woff2","sha256-aErVtTH4HUPB6McDgmLV23zcH2gAbgTWx3ae+o0zyMw="]};
// The engines that teach and chat. Each is kept from the first time it is used.
const ENGINES = {"teach":{"id":"2d09c21c","files":{"../teach/worker.js":["text/javascript","sha256-meI0Ln1jmwGKN4ZBcRFV+GvBBPt85ciTKp+p3pqIjos="],"../teach/teach.wasm":["application/wasm","sha256-Da1fK2GdIGdrhXVRx9Z6g6HhlMJ5Gp6fLOkun6O6cAY="],"../teach/card/teach.js":["text/javascript","sha256-ZuZ60rG7PCTayQsI/EUPaDgZyliAdweBKBxOafH9v58="],"../teach/card/teach_bg.wasm":["application/wasm","sha256-diYLhPjlDjIe+DVV+/B34n2ceILHzVAVgkIiE0HWrwU="],"../teach/model/files.json":["application/json","sha256-a/3Dzl3/7GXijCNYQJzdgflYi1etRCcXTlhkHHNk60s="]}},"chat":{"id":"5d325b86","files":{"../try/device.js":["text/javascript","sha256-e5tyrtHHKGZ15A8PtBJyMZ38J/WsuBwacBSci3Zz0b0="],"../try/card/langrad.js":["text/javascript","sha256-Z1+KS1HavpQQ6rpGYHyn6QFOeWylHM2iEb5FvekBCt4="],"../try/card/langrad_bg.wasm":["application/wasm","sha256-i7NjuOot6TpYtJgNwp/0dJ1Dwi23KO0nVztibwjTM58="]}}};
// Keeps the app's own files, so that it opens without internet. Models stay
// where their engines put them; answers and lessons are never stored here.
const NAME = `langrad-app-${VERSION}`;
const HOME = self.registration.scope;
const at = (file) => new URL(file, HOME).href;
const OWN = new Set(Object.keys(FILES).map(at));
const USED = new Map(); // address -> { file, sign, place }; a place of its own, so that a new page needs no new engine
for (const [name, { id, files }] of Object.entries(ENGINES)) for (const [file, sign] of Object.entries(files)) USED.set(at(file), { file, sign, place: `langrad-app-${name}-${id}` });
const PLACES = new Set([...USED.values()].map((u) => u.place));

// Only the real file is kept: not a sign-in page or Cloudflare's question
// instead of it, and not a file of another version.
async function get(file, [type, sum] = FILES[file]) {
  const reply = await fetch(at(file), { cache: "reload", ...(sum && { integrity: sum }) });
  const got = reply.headers.get("content-type") ?? "";
  if (!reply.ok || reply.redirected || reply.headers.has("cf-mitigated") || got.split(";")[0].trim() !== type) throw new Error(`${file}: ${reply.status} ${got}`);
  // The page itself carries the version instead of a check sum.
  if (!sum && !(await reply.clone().text()).includes(`<meta name="version" content="${VERSION}">`)) throw new Error(`${file}: another version`);
  return reply;
}

/// "teach" or "chat" for a place where an engine is kept.
const engine = (name) => /^langrad-app-([a-z]+)-/.exec(name)?.[1];
async function used(url) {
  const { file, sign, place } = USED.get(url);
  const kept = await caches.open(place);
  const old = await kept.match(url);
  if (old) return old;
  const reply = await get(file, sign);
  await kept.put(url, reply.clone()).catch(() => {}); // a full phone still works online
  return reply;
}

self.addEventListener("install", (e) => e.waitUntil((async () => {
  const files = Object.keys(FILES);
  const replies = await Promise.all(files.map((file) => get(file)));
  const kept = await caches.open(NAME);
  await Promise.all(files.map((file, i) => kept.put(at(file), replies[i])));
  // Whoever uses an engine gets its new files now, and not when offline.
  for (const name of await caches.keys()) if (engine(name) && !PLACES.has(name))
    for (const { url } of await (await caches.open(name)).keys()) if (USED.has(url)) await used(url);
})()));
// Waits here until the person presses Restart. An old copy goes only when the
// page says that the new one works: the page itself, or an engine.
self.addEventListener("message", (e) => {
  if (e.data === "restart") return self.skipWaiting();
  if (e.data?.version === VERSION) e.waitUntil(tidy(e.data.works));
});
async function tidy(works) {
  // A newer version is on its way: its files are not old ones.
  if (self.registration.waiting || self.registration.installing) return;
  for (const name of await caches.keys()) {
    if (!name.startsWith("langrad-app-") || name === NAME || PLACES.has(name)) continue;
    if ((engine(name) ?? "page") === works) await caches.delete(name);
  }
}
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const asked = e.request.url.split(/[?#]/)[0];
  const file = asked === at("index.html") ? HOME : asked;
  if (e.request.method === "GET" && USED.has(asked)) return e.respondWith(used(asked).catch(() => fetch(e.request)));
  if (e.request.method !== "GET" || !OWN.has(file)) return;
  // A kept file remembers its address without "?...". The chat engine reads there
  // which model it is for, so such a request gets the file without the memory.
  const plain = (kept) => (e.request.url === asked ? kept : new Response(kept.body, { headers: kept.headers }));
  e.respondWith(caches.open(NAME).then((c) => c.match(file)).then((kept) => (kept ? plain(kept) : fetch(e.request))));
});
