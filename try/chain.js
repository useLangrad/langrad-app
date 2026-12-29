// Reads a token or a wallet of Robinhood Chain straight from the chain, in the
// browser: name, logo, supply, who holds it, and which holders sent it to each
// other. Names and logos are written by strangers and are treated like that.
import { price } from "./market.js";

const NODE = "https://rpc.mainnet.chain.robinhood.com", DEX = "https://api.dexscreener.com/";
export const EXPLORER = "https://robinhoodchain.blockscout.com/address/";
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const LAUNCHED = "0x842c5bda411a0e2bd89d5c6ff6127908991b5ace838b8ffea29341800846f331"; // TokenLaunchedInstant
const SOLD = "0x8d4aad4953d0ca700d468f3753aa14432d1b35b43ec6409f051fb6aa43a89607"; // a sale starts: token, sale, creator
const ZERO = "0x" + "0".repeat(40), DEAD = "0x000000000000000000000000000000000000dead";
const WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73", PONS = "0x39dbed3a2bd333467115de45665cc57f813c4571";
const FACTORY = "0x134216de473810945cd63d6c874e7a5c42e64ced";
// Contracts of the launchpad Pons, from docs.ponsfamily.com (29 December 2026)
const FACTORIES = [FACTORY, "0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e", "0xf4fc0cd27fc8ecf17e55ee4c3f7201897df3eb75", "0xa5aab3f0c6eeadf30ef1d3eb997108e976351feb", "0x0c37a24f5d23a486fa692d1500881d698b1f77a4", "0x7e1eabd52ae29598e6483f72dcf1a70b14284db8", "0xd3c2280f23d813be8f9a6b5452753efff7799fd7"];
const KNOWN = {
  [ZERO]: "burned", [DEAD]: "burned", "0x8366a39cc670b4001a1121b8f6a443a643e40951": "pool",
  "0xa147624fd91da5586ed01506ddf598888e7a4631": "locked", "0x267444d099b10fb5ed7c3cc7b7c767adca574952": "locked", "0x10f2756e373bab14999fdc9177587d51d30a1cf5": "locked", "0x736d76699c26d0d966744cae304c000d471f7f35": "locked", "0x31ca5e101941a93a7dd6d0497928700625cf54b5": "locked",
  "0x18cdff81e5ae2a3ea6833f4b67450c6fdce6e980": "launchpad", "0x42df2a798f82289e177311362e8f5ccc45c1219c": "launchpad", "0xb496109611aafb4f4b3792fff19f7bc80e5d65cc": "launchpad", "0xe5e702641ea86f4ae6cc3cdaed2b886f976be044": "launchpad", "0xbb7cfc31ce0f041d8c63c6a21d8c1076e29ee95c": "launchpad", "0xd3afeb2a57f70ef218aa82451c51b2fb0416ac9e": "launchpad", "0xf4448c66031f84937c3393a046e003fc96fac03e": "launchpad",
  ...Object.fromEntries(FACTORIES.map((f) => [f, "launchpad"])),
};
const WIDEST = 10_000_000, MOST = 150_000, SHOWN = 50, LONGEST = 30_000;

/// The address in a text, or what looks like a secret key.
export const addressIn = (text) => {
  if (/(?<![0-9a-z])(0x)?[0-9a-f]{64}(?![0-9a-z])/i.test(text)) return { secret: true };
  const own = /(?<![0-9a-z])0x[0-9a-f]{40}(?![0-9a-z])/i.exec(text);
  if (own) return { address: own[0].toLowerCase() };
  const other = /(?<![0-9a-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![0-9a-z])/i.exec(text);
  if (other && /\d/.test(other[0]) && /[a-z]/.test(other[0]) && /[A-Z]/.test(other[0])) return { address: other[0], foreign: true };
};

const hex = (n) => "0x" + n.toString(16);
const wide = (address) => address.slice(2).padStart(64, "0");
const slim = (word) => "0x" + word.slice(-40).toLowerCase();
const clean = (text, most = 40) => text.normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, most);

/// Asks the node one thing after the other: it refuses crowds.
const node = (signal, get) => {
  let line = Promise.resolve();
  const send = async (calls) => {
    for (let pause = 500; ; pause *= 1.8) {
      let reply;
      try {
        reply = await get(NODE, { method: "POST", headers: { "content-type": "application/json" }, signal, body: JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params }))) });
      } catch (e) {
        if (signal?.aborted || pause > 6000) throw e;
      }
      if (reply?.ok) {
        const all = await reply.json();
        if (Array.isArray(all) && !all.some((a) => a.error?.code === 429)) return calls.map((_, id) => all.find((a) => a.id === id) ?? {});
      }
      if (pause > 6000) throw new Error("The chain service is busy. Try again in a minute.");
      await new Promise((r) => setTimeout(r, pause));
      signal?.throwIfAborted();
    }
  };
  return (calls) => {
    const mine = line.then(async () => {
      const out = [];
      for (let i = 0; i < calls.length; i += 12) out.push(...await send(calls.slice(i, i + 12)));
      return out;
    });
    line = mine.catch(() => {});
    return mine;
  };
};

const call = (to, data) => ["eth_call", [{ to, data }, "latest"]];
const count = (answer) => { try { return BigInt(answer.result.slice(0, 66)); } catch { return null; } };
const textAt = (data, at) => { // a string of the answer of a contract
  const start = Number(BigInt("0x" + data.slice(at * 2, at * 2 + 64))), long = Number(BigInt("0x" + data.slice(start * 2, start * 2 + 64)));
  if (!(long <= 4000)) return "";
  const bytes = data.slice(start * 2 + 64, start * 2 + 64 + long * 2).match(/../g) ?? [];
  return new TextDecoder().decode(new Uint8Array(bytes.map((b) => parseInt(b, 16))));
};
const word = (answer) => {
  const data = answer.result?.slice(2) ?? "";
  try {
    if (data.length > 64) return clean(textAt(data, 0));
    return clean(new TextDecoder().decode(new Uint8Array((data.match(/../g) ?? []).map((b) => parseInt(b, 16)))).replace(/\0/g, "")); // old tokens
  } catch { return ""; }
};

/// Only places that keep public pictures: any other address could count visitors.
export const picture = (url) => {
  const file = /(?:^ipfs:\/\/(?:ipfs\/)?|\/ipfs\/)([a-zA-Z0-9]{46,64}(?:\/[\w.%-]+)*)/.exec(url ?? "");
  if (file) return `https://ipfs.filebase.io/ipfs/${file[1]}`;
  if (/^https:\/\/cdn\.dexscreener\.com\/[\w./?=&%-]+$/.test(url ?? "")) return url.replace(/width=\d+&height=\d+/, "width=256&height=256");
};

const trade = async (address, get, signal) => {
  try {
    const reply = await get(`${DEX}latest/dex/tokens/${address}`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7000)]) : AbortSignal.timeout(7000) });
    const pairs = ((await reply.json()).pairs ?? []).filter((p) => p.baseToken.address.toLowerCase() === address.toLowerCase());
    pairs.sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0));
    const p = pairs[0];
    if (!p) return { pools: [] };
    return {
      pools: pairs.map((x) => x.pairAddress.toLowerCase()), chain: p.chainId, name: clean(p.baseToken.name), symbol: clean(p.baseToken.symbol, 16), price: Number(p.priceUsd) || null, day: p.priceChange?.h24 ?? null,
      cap: p.marketCap ?? p.fdv ?? null, liquid: p.liquidity?.usd ?? null, volume: p.volume?.h24 ?? null, logo: picture(p.info?.imageUrl), url: /^https:\/\/dexscreener\.com\//.test(p.url) ? p.url : undefined,
    };
  } catch (e) {
    if (signal?.aborted) throw e;
    return { pools: [] };
  }
};

/// All transfers, newest first, until there are too many.
const transfers = async (ask, token, latest, tell) => {
  const all = [];
  const start = Date.now();
  let to = latest, width = WIDEST, whole = true, minted = false;
  while (to >= 0) {
    const from = Math.max(0, to - width + 1);
    const [answer] = await ask([["eth_getLogs", [{ address: token, topics: [TRANSFER], fromBlock: hex(from), toBlock: hex(to) }]]]);
    if (answer.error || !answer.result) {
      if (width <= 200) throw new Error("The chain service did not give the transfers.");
      width = Math.max(200, Math.floor(Math.min(width, to + 1) / 3));
      continue;
    }
    for (const l of answer.result) {
      if (l.topics.length !== 3) throw new Error("This is a contract for unique items, not a token.");
      all.push({ from: slim(l.topics[1]), to: slim(l.topics[2]), amount: BigInt(l.data.length > 2 ? l.data.slice(0, 66) : 0) });
      minted ||= l.topics[1].endsWith("0".repeat(40));
    }
    tell(all.length);
    to = from - 1;
    // Before the block in which it was made there is nothing.
    if (minted && !answer.result.length) break;
    if (all.length >= MOST || Date.now() - start > LONGEST) { whole = to < 0; break; }
    // The node gives 10,000 at once: aim well below that.
    width = Math.max(200, Math.min(WIDEST, Math.floor(width * Math.min(8, 6000 / Math.max(1, answer.result.length)))));
  }
  return { all, whole };
};

/// Wallets that sent the token to each other, as pairs, and who belongs together.
export const joined = (all, places) => {
  const pairs = new Map(), boss = [...places.keys()].map((_, i) => i), index = new Map([...places].map((a, i) => [a, i]));
  const head = (i) => { while (boss[i] !== i) i = boss[i]; return i; };
  for (const t of all) {
    const a = index.get(t.from), b = index.get(t.to);
    if (a === undefined || b === undefined || a === b || !t.amount) continue;
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
    boss[head(b)] = head(a);
  }
  return { links: [...pairs].map(([k, n]) => [...k.split(" ").map(Number), n]), group: (i) => head(i) };
};

const token = async (address, ask, get, signal, tell, first, latest) => {
  const info = await ask([
    call(address, "0x06fdde03"), call(address, "0x95d89b41"), call(address, "0x313ce567"), call(address, "0x18160ddd"), call(address, "0xabb1dc44"), call(address, "0x8da5cb5b"),
  ]);
  const supply = count(info[3]);
  if (!supply) return;
  const places = Number(count(info[2]) ?? 0n);
  const [market, made] = await Promise.all([trade(address, get, signal), ask(FACTORIES.map((f) => call(f, "0x" + GET_LAUNCHED + wide(address))))]);
  let logo, creator;
  try {
    const data = info[4].result.slice(2);
    if (data.length > 256) { creator = slim(data.slice(0, 64)); logo = picture(textAt(data, 32)); }
  } catch { /* it has no such words */ }
  const pons = made.some((m) => m.result?.includes(wide(address)));
  if (!pons) creator = undefined; // anybody can write a name there

  const early = {
    kind: "token", address, name: word(info[0]) || market.name || "Unnamed", symbol: word(info[1]).slice(0, 16) || market.symbol || "?", logo: logo ?? market.logo, second: logo ? market.logo : undefined,
    supply: Number(supply) / 10 ** places, pons, price: market.price ?? null, day: market.day ?? null, cap: market.cap ?? null, liquid: market.liquid ?? null, volume: market.volume ?? null, url: market.url,
  };
  tell(0, early);
  const { all, whole } = await transfers(ask, address, latest, tell);
  const holds = new Map();
  let odd = false;
  const move = (a, n) => { if (a !== ZERO) holds.set(a, (holds.get(a) ?? 0n) + n); };
  for (const t of all) { move(t.from, -t.amount); move(t.to, t.amount); }
  if (!whole) {
    // Too many transfers to add up: ask for the balance of those who got the most lately.
    const some = [...holds].sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, 110).map(([a]) => a);
    const extra = [creator, ...market.pools.filter((p) => p.length === 42).slice(0, 4), ...Object.keys(KNOWN)].filter((a) => a && a !== ZERO && !some.includes(a));
    const asked = [...new Set([...some, ...extra])], amounts = await ask(asked.map((a) => call(address, "0x70a08231" + wide(a))));
    holds.clear();
    asked.forEach((a, i) => holds.set(a, count(amounts[i]) ?? 0n));
  } else odd = [...holds.values()].some((b) => b < 0n);
  const order = [...holds].filter(([, b]) => b > 0n).sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : a[0] < b[0] ? -1 : 1));
  const top = order.slice(0, SHOWN);
  const codes = await ask(top.map(([a]) => ["eth_getCode", [a, "latest"]]));
  const share = (n) => Math.round(Number((n * 1_000_000n) / supply)) / 10_000;
  const kinds = top.map(([a], i) => KNOWN[a] ?? (market.pools.includes(a) ? "pool" : a === creator ? "creator" : (codes[i].result?.length ?? 2) > 2 && !codes[i].result.startsWith("0xef0100") ? "contract" : "wallet"));
  const people = new Set(top.filter((_, i) => ["wallet", "creator"].includes(kinds[i])).map(([a]) => a));
  const { links, group } = joined(all, people);
  const names = [...people], at = new Map(top.map(([a], i) => [a, i]));
  const place = (i) => at.get(names[i]);
  const sizes = new Map();
  names.forEach((_, i) => sizes.set(group(i), (sizes.get(group(i)) ?? 0) + 1));
  const groups = [...sizes].filter(([, n]) => n > 1).map(([g]) => names.map((_, i) => i).filter((i) => group(i) === g).map(place));
  const owner = info[5].result?.length === 66 ? slim(info[5].result) : undefined;
  return {
    ...early, holders: whole ? order.filter(([a]) => !KNOWN[a] && !market.pools.includes(a)).length : null, transfers: all.length, whole, odd, creator,
    creatorShare: creator ? share(holds.get(creator) ?? 0n) : null, owner: owner && owner !== ZERO && owner !== DEAD ? owner : null,
    top: top.map(([a, b], i) => ({ a, s: share(b), k: kinds[i] })), links: links.map(([a, b, n]) => [place(a), place(b), n]).slice(0, 300), groups,
  };
};
const GET_LAUNCHED = "3cf28b5a";

const wallet = async (address, ask, latest, first, get, signal) => {
  const contract = (first[0].result?.length ?? 2) > 2 && !first[0].result.startsWith("0xef0100");
  // The node reads one contract at a time over long stretches.
  const stretches = [];
  for (let to = latest; to >= 0; to -= WIDEST) stretches.push({ fromBlock: hex(Math.max(0, to - WIDEST + 1)), toBlock: hex(to) });
  const mine = "0x" + wide(address);
  const starts = await ask(stretches.flatMap((r) => [["eth_getLogs", [{ ...r, address: FACTORY, topics: [LAUNCHED, null, mine] }]], ["eth_getLogs", [{ ...r, address: FACTORIES[1], topics: [SOLD, null, null, mine] }]]]));
  const launched = [...new Set(starts.flatMap((l) => l.result ?? []).sort((a, b) => b.blockNumber - a.blockNumber).map((x) => slim(x.topics[1])))];
  const counted = starts.every((l) => l.result);
  const coins = [...new Set([PONS, WETH, ...launched.slice(0, 6)])];
  const facts = await ask(coins.flatMap((c) => [call(c, "0x70a08231" + wide(address)), call(c, "0x95d89b41"), call(c, "0x313ce567")]));
  const holds = coins.map((c, i) => ({ a: c, symbol: word(facts[3 * i + 1]).slice(0, 16) || "?", amount: Number(count(facts[3 * i]) ?? 0n) / 10 ** Number(count(facts[3 * i + 2]) ?? 18n), own: launched.includes(c) })).filter((h) => h.amount > 0 || h.own);
  const moves = await ask(coins.flatMap((c) => [["eth_getLogs", [{ ...stretches[0], address: c, topics: [TRANSFER, mine] }]], ["eth_getLogs", [{ ...stretches[0], address: c, topics: [TRANSFER, null, mine] }]]]));
  const others = new Map();
  moves.forEach((m, i) => { for (const l of m.result ?? []) { const a = slim(l.topics[i % 2 ? 1 : 2]); if (a !== address) others.set(a, (others.get(a) ?? 0) + 1); } });
  const near = [...others].sort((a, b) => b[1] - a[1]).slice(0, 24);
  const codes = await ask(near.map(([a]) => ["eth_getCode", [a, "latest"]]));
  const most = near[0]?.[1] ?? 1;
  const eth = Number(count(first[1]) ?? 0n) / 1e18, sent = Number(count(first[2]) ?? 0n);
  return {
    kind: contract ? "contract" : "wallet", address, eth, sent, holds, launched: counted ? launched.length : null, seen: moves.every((m) => m.result),
    top: [{ a: address, s: 12, k: "self" }, ...near.map(([a, n], i) => ({ a, n, s: 1 + 6 * (n / most), k: KNOWN[a] ?? ((codes[i].result?.length ?? 2) > 2 && !codes[i].result.startsWith("0xef0100") ? "contract" : "wallet") }))],
    links: near.map(([, n], i) => [0, i + 1, n]), groups: [],
  };
};

/// Looks at an address. `tell` hears how many transfers were read so far.
export const look = async ({ address, foreign }, { signal, tell = () => {}, get = (...all) => fetch(...all) } = {}) => {
  const elsewhere = async () => {
    const m = await trade(address, get, signal);
    return m.name && { kind: "elsewhere", address, ...m, pools: undefined, top: [], links: [], groups: [] };
  };
  if (foreign) return (await elsewhere()) ?? { kind: "unknown", address, top: [], links: [], groups: [] };
  const ask = node(signal, get);
  const first = await ask([["eth_getCode", [address, "latest"]], ["eth_getBalance", [address, "latest"]], ["eth_getTransactionCount", [address, "latest"]], ["eth_blockNumber", []]]);
  const latest = Number(BigInt(first[3].result));
  if ((first[0].result?.length ?? 2) > 2) {
    const found = await token(address, ask, get, signal, tell, first, latest);
    if (found) return found;
  } else if (count(first[1]) === 0n && count(first[2]) === 0n) {
    const found = await elsewhere();
    if (found) return found;
  }
  return wallet(address, ask, latest, first, get, signal);
};

const brief = (n) => (n >= 1e12 ? `${(n / 1e12).toFixed(2)} trillion` : n >= 1e9 ? `${+(n / 1e9).toFixed(2)} billion` : n >= 1e6 ? `${+(n / 1e6).toFixed(2)} million` : n.toLocaleString("en-US", { maximumFractionDigits: 4 }));
export { brief };
const part = (list) => list.reduce((n, h) => n + h.s, 0);
export const sums = (d) => {
  const people = d.top.filter((h) => ["wallet", "creator", "contract"].includes(h.k));
  return { largest: people[0]?.s ?? 0, ten: part(people.slice(0, 10)), pool: part(d.top.filter((h) => h.k === "pool")), linked: d.groups.flat().length, linkedShare: part(d.groups.flat().map((i) => d.top[i])) };
};

/// The card in words, for the model.
export const told = (d) => {
  if (d.kind === "unknown") return `${d.address}: no token with a market was found for it. Wallets outside Robinhood Chain cannot be read here.`;
  const money = [d.price && `price $${price(d.price)}`, d.day != null && `24 hours ${d.day}%`, d.cap && `market value $${brief(d.cap)}`, d.liquid && `money in its pool $${brief(d.liquid)}`].filter(Boolean).join(", ");
  if (d.kind === "elsewhere") return `${d.address} is the token "${d.name}" (${d.symbol}) on the chain ${d.chain}. ${money}. Holders can only be read on Robinhood Chain.`;
  if (d.kind !== "token") return `${d.address} is a ${d.kind} on Robinhood Chain. It has ${d.eth.toFixed(5)} ETH and sent ${d.sent} transactions. Tokens it launched on Pons: ${d.launched ?? "could not be read"}. Of the few tokens that were checked it holds: ${d.holds.filter((h) => h.amount > 0).map((h) => `${brief(h.amount)} ${h.symbol}`).join(", ") || "none"}. Addresses it exchanged them with in the last two weeks: ${d.seen ? d.links.length : "could not be read fully"}. Other tokens were not looked at.`;
  const s = sums(d);
  return [
    `${d.address} is the token "${d.name}" (${d.symbol}) on Robinhood Chain, ${d.pons ? "launched on Pons" : "not launched on Pons"}.`,
    `Total supply ${brief(d.supply)}. ${d.holders == null ? "It has too many transfers to count all holders; shares are only of holders that moved it lately, so a large quiet holder can be missing." : `Holders: ${d.holders}.`} ${money}`,
    `Largest holder that is not the pool: ${s.largest.toFixed(1)}%. Ten largest together: ${s.ten.toFixed(1)}%. In the pool: ${s.pool.toFixed(1)}%.${d.creatorShare != null ? ` Its creator holds ${d.creatorShare.toFixed(1)}%.` : ""}`,
    s.linked ? `${s.linked} of the 50 largest holders sent the token to each other; together they hold ${s.linkedShare.toFixed(1)}%.` : "None of the 50 largest holders sent the token to each other directly.",
    d.owner ? "The contract has an owner." : "", d.odd ? "Its transfers do not add up, so shares can be wrong." : "",
  ].filter(Boolean).join("\n");
};
