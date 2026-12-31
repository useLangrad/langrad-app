// What a typed text holds: an address, a secret key, or a recovery phrase. The
// home page needs this without the rest of chain.js. `addressIn` is the same
// function as in chain.js, which the phone app keeps with a check sum and which
// therefore stays as it is; a test holds the two together.

/// The address in a text, or what looks like a secret key.
export const addressIn = (text) => {
  if (/(?<![0-9a-z])(0x)?[0-9a-f]{64}(?![0-9a-z])/i.test(text)) return { secret: true };
  const own = /(?<![0-9a-z])0x[0-9a-f]{40}(?![0-9a-z])/i.exec(text);
  if (own) return { address: own[0].toLowerCase() };
  const other = /(?<![0-9a-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![0-9a-z])/i.exec(text);
  if (other && /\d/.test(other[0]) && /[a-z]/.test(other[0]) && /[A-Z]/.test(other[0])) return { address: other[0], foreign: true };
};

/// What is said when a text is refused. The secret itself is never repeated.
export const KEY = "This has the form of a private key, or of the number of a transaction. It was not sent anywhere and is not kept. Never paste a private key into a website; whoever has it has the money. If it was a key, treat that wallet as exposed. For a token or a wallet, use its address: 0x and 40 characters.";
export const PHRASE = "This looks like the recovery phrase of a wallet. It was not sent anywhere and is not kept. Never type a recovery phrase into a website; whoever has it has the money. Treat that wallet as exposed.";
const UNCHECKED = "The page could not check your text for a recovery phrase, so it was not sent. Check your connection and try again.";

// A phrase has 12, 15, 18, 21 or 24 words, each of 3 to 8 letters, from one
// list of 2048, and its last word is partly a checksum of the others. Ordinary
// writing does not stay inside that list for twelve words in a row ("the",
// "and", "is", "of", "to" and "a" are not in it), and a row of twelve nouns that
// does, such as a list of animals, almost never has the right checksum.
const SIZES = [24, 21, 18, 15, 12];
const likely = (w) => /^[a-z]{3,8}$/.test(w);
/// The rows of at least twelve words that all `fit`, each as what `fit` gave.
const rows = (words, fit) => {
  const all = [];
  let now = [];
  for (const w of [...words, ""]) {
    const is = w ? fit(w) : undefined;
    if (is !== undefined && is !== false) { now.push(is); continue; }
    if (now.length >= SIZES.at(-1)) all.push(now);
    now = [];
  }
  return all;
};
const bits = (numbers, wide) => numbers.map((n) => n.toString(2).padStart(wide, "0")).join("");
/// Whether these places in the list make a phrase a wallet would accept.
const sound = async (places) => {
  const all = bits(places, 11), long = all.length * 32 / 33;
  const bytes = Uint8Array.from({ length: long / 8 }, (_, i) => parseInt(all.slice(i * 8, i * 8 + 8), 2));
  const sum = bits([...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))], 8);
  return sum.slice(0, long / 32) === all.slice(long);
};
let list;

/// Whether a text holds a recovery phrase, also numbered, with commas, or in
/// the middle of a sentence. The list of words is only fetched for a text with
/// twelve words of the right lengths in a row, so an ordinary question loads
/// nothing.
export const phraseIn = async (text) => {
  const words = text.toLowerCase().split(/[\s\d.,;:()[\]"'`|/_-]+/).filter(Boolean);
  if (!rows(words, likely).length) return false;
  try {
    list ??= new Map((await import("./words.js")).default.split(" ").map((w, i) => [w, i]));
  } catch {
    throw new Error(UNCHECKED);
  }
  for (const row of rows(words, (w) => list.get(w))) {
    if (!globalThis.crypto?.subtle) return true; // no way to check the sum here: the careful answer
    for (const size of SIZES) for (let at = 0; at + size <= row.length; at++) if (await sound(row.slice(at, at + size))) return true;
  }
  return false;
};
