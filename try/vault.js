// Chats are kept encrypted in this browser (AES-256-GCM). The key is made here,
// stays in this browser and cannot be read out, not even by this page. Whoever
// can use this browser can still open the chats; copied files are unreadable.
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const base64 = (all) => {
  let out = "";
  for (let i = 0; i < all.length; i += 8192) out += String.fromCharCode(...all.subarray(i, i + 8192));
  return btoa(out);
};
const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

let key;
const theKey = () => (key ??= (async () => {
  const open = indexedDB.open("langrad-vault", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("keys");
  const db = await done(open);
  const store = (mode) => db.transaction("keys", mode).objectStore("keys");
  const old = await done(store("readonly").get("chats"));
  if (old) return old;
  const made = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  // Two pages may start at once: the first key stays.
  await done(store("readwrite").add(made, "chats")).catch(() => {});
  return done(store("readonly").get("chats"));
})());

export async function seal(text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // new for every text
  const closed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await theKey(), new TextEncoder().encode(text)));
  const all = new Uint8Array(12 + closed.length);
  all.set(iv);
  all.set(closed, 12);
  return base64(all);
}

export async function unseal(sealed) {
  const all = bytes(sealed);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12) }, await theKey(), all.subarray(12)));
}
