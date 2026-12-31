// The chats of the app, encrypted like those of /try/ and with the same key,
// but in a list of their own.
import { seal, unseal } from "../try/vault.js";

const PLACE = "langrad-app-chats";
const MOST = 50;
const sealed = new WeakMap(); // chat -> the encrypted text that is stored for it

/// Every chat that can still be read, the newest first.
export async function read() {
  let all = [];
  try { all = JSON.parse(localStorage.getItem(PLACE)) ?? []; } catch { /* a private window */ }
  const chats = [];
  for (const text of all) {
    try {
      const c = JSON.parse(await unseal(text));
      sealed.set(c, text);
      chats.push(c);
    } catch { /* made with a key this browser no longer has */ }
  }
  return chats;
}

// Every change starts from what is stored now, one after another. So nothing is
// lost when another window changed it, or when the list was not read yet.
let last = Promise.resolve();
const change = (how) => (last = last.then(async () => {
  try {
    const all = how(await read()).slice(0, MOST);
    for (const c of all) if (!sealed.has(c)) sealed.set(c, await seal(JSON.stringify(c)));
    localStorage.setItem(PLACE, JSON.stringify(all.map((c) => sealed.get(c))));
    return all;
  } catch { return null; } // this browser keeps nothing, or is full
}));
/// Both give the new list, or null when this browser keeps nothing.
export const put = (chat) => change((all) => { sealed.delete(chat); return [chat, ...all.filter((c) => c.id !== chat.id)]; });
export const drop = (id) => change((all) => all.filter((c) => c.id !== id));

/// Calls back when another window of the app changed them.
export const watch = (then) => addEventListener("storage", (e) => { if (e.key === PLACE) then(); });
