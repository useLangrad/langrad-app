// The card of a token or a wallet: it builds itself from pixels, and its map
// shows the largest holders as bubbles, joined where they sent the token to
// each other.
import { EXPLORER, brief, sums } from "./chain.js";
import { price } from "./market.js";

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, className = "", text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};
const short = (a) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
const NAMES = { wallet: "Wallet", creator: "Creator", contract: "Contract", pool: "Pool", locked: "Locked", launchpad: "Launchpad", burned: "Burned", self: "This address" };
const mixed = (seed) => { // the same numbers for the same address
  let n = 2166136261;
  for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => { n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0; n = (n ^ (n >>> 13)) >>> 0; return n / 2 ** 32; };
};

/// Runs `draw` with the seconds since the start, only while it can be seen.
const play = (canvas, draw) => {
  let seen = false, running = 0, clock = 0, before = 0;
  const step = (now) => {
    running = 0;
    if (!seen || !canvas.isConnected) return;
    clock += Math.min(0.05, (now - (before || now)) / 1000);
    before = now;
    if (draw(clock) !== false) running = requestAnimationFrame(step);
  };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; before = 0; if (seen && !running) running = requestAnimationFrame(step); }).observe(canvas);
  return () => { before = 0; if (seen && !running) running = requestAnimationFrame(step); };
};

/// Letters made of squares.
const letters = (text) => {
  const c = el("canvas", "letters"), g = c.getContext("2d", { willReadFrequently: true }), font = '700 15px "Geist Mono", ui-monospace, monospace';
  const words = [...text].slice(0, 14).join("");
  g.font = font;
  c.width = Math.max(8, Math.ceil(g.measureText(words).width) + 2); c.height = 19;
  g.font = font; g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.fillText(words, 1, 14);
  const whole = g.getImageData(0, 0, c.width, c.height), dots = [];
  for (let i = 0; i < whole.data.length; i += 4) if (whole.data[i + 3] > 105) dots.push([(i / 4) % c.width, Math.floor(i / 4 / c.width), Math.random()]);
  c.style.aspectRatio = `${c.width} / ${c.height}`; c.style.width = `${c.width * 2.4}px`;
  c.setAttribute("aria-hidden", "true");
  const draw = (t) => {
    g.clearRect(0, 0, c.width, c.height);
    for (const [x, y, late] of dots) {
      const part = still ? 1 : Math.min(1, Math.max(0, t * 1.5 - late * 0.7 - x / c.width * 0.5));
      if (!part) continue;
      g.fillStyle = part < 1 ? `rgb(255 255 255 / ${0.35 + 0.4 * Math.random()})` : "#fff";
      g.fillRect(x, y + Math.round((1 - part) * (late * 12 - 6)), 1, 1);
    }
    return !still && t < 1.4;
  };
  play(c, draw);
  return c;
};

/// The logo, from a few large squares to many small ones. Without a picture
/// the address makes a pattern of its own.
const badge = (d) => {
  const c = el("canvas", "badge"), g = c.getContext("2d"), small = document.createElement("canvas"), s = small.getContext("2d");
  c.width = c.height = 192;
  c.setAttribute("role", "img"); c.setAttribute("aria-label", d.name ? `Logo of ${d.name}` : "Pattern of this address");
  g.imageSmoothingEnabled = false;
  const steps = [3, 6, 10, 16, 24, 48], random = mixed(d.address), cells = Array.from({ length: 32 }, () => random());
  const pattern = () => {
    g.fillStyle = "#161616"; g.fillRect(0, 0, 192, 192);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = cells[y * 4 + Math.min(x, 7 - x)];
      if (v > 0.5) { g.fillStyle = v > 0.82 ? "#fff" : v > 0.66 ? "#a6a6a4" : "#4b4b49"; g.fillRect(x * 24, y * 24, 24, 24); }
    }
  };
  pattern();
  const show = (picture, n) => {
    small.width = small.height = n;
    const side = Math.min(picture.naturalWidth, picture.naturalHeight);
    s.drawImage(picture, (picture.naturalWidth - side) / 2, (picture.naturalHeight - side) / 2, side, side, 0, 0, n, n);
    g.clearRect(0, 0, 192, 192); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, 192, 192);
  };
  let best = false;
  const load = (url, spare) => {
    const picture = new Image();
    picture.referrerPolicy = "no-referrer";
    picture.onload = () => {
      if (spare && best) return;
      best ||= !spare;
      if (still) return show(picture, 48);
      let at = -1;
      play(c, (t) => { const n = Math.min(steps.length - 1, Math.floor(t / 0.16)); if (n !== at) show(picture, steps[at = n]); return n < steps.length - 1; });
    };
    picture.onerror = () => { const other = url.replace("https://ipfs.filebase.io/", "https://gateway.pinata.cloud/"); if (other !== url) load(other, spare); };
    picture.src = url;
  };
  // The one written in the token wins; the other is often faster.
  if (d.second) load(d.second, true);
  if (d.logo) load(d.logo);
  return c;
};

/// A curtain of squares that falls apart over a new card.
const curtain = (box) => {
  if (still) return;
  const c = el("canvas", "curtain"), g = c.getContext("2d");
  c.setAttribute("aria-hidden", "true");
  box.append(c);
  requestAnimationFrame(() => {
    const w = c.width = Math.ceil(box.clientWidth / 12), h = c.height = Math.ceil(box.clientHeight / 12);
    const late = Array.from({ length: w * h }, (_, i) => Math.random() * 0.45 + ((i % w) / w + Math.floor(i / w) / h) * 0.3);
    play(c, (t) => {
      g.clearRect(0, 0, w, h);
      late.forEach((l, i) => {
        const left = l - t;
        if (left < 0) return;
        g.fillStyle = left < 0.1 ? "#8b8b88" : left < 0.17 ? "#3a3a39" : "#0c0c0c";
        g.fillRect(i % w, Math.floor(i / w), 1, 1);
      });
      if (t < 1.1) return true;
      c.remove();
      return false;
    });
  });
};

/// Squares that flicker while the chain is read.
const waiting = () => {
  const c = el("canvas", "noise"), g = c.getContext("2d");
  c.width = 64; c.height = 10;
  c.setAttribute("aria-hidden", "true");
  play(c, (t) => {
    for (let y = 0; y < 10; y++) for (let x = 0; x < 64; x++) {
      const v = Math.sin(x * 0.32 - t * 5 + Math.sin(y * 0.9 + t * 1.7) * 1.4) * 0.5 + 0.5, n = Math.max(0, v - 0.55 + (Math.random() - 0.5) * 0.25);
      g.fillStyle = `rgb(${Array(3).fill(Math.round(20 + 400 * n)).join(" ")})`;
      g.fillRect(x, y, 1, 1);
    }
    return !still;
  });
  return c;
};

const SCALE = 2; // one square of the map in points of the screen
const map = (d) => {
  const box = el("div", "map"), c = el("canvas"), g = c.getContext("2d"), tip = el("div", "tip");
  c.tabIndex = 0;
  c.setAttribute("role", "img");
  c.setAttribute("aria-label", d.kind === "token" ? `Map of the ${d.top.length} largest holders, with ${d.links.length} links between them. The list below has the largest.` : `Map of ${d.top.length - 1} addresses that exchanged tokens with this one.`);
  tip.hidden = true;
  box.append(c, tip);
  const random = mixed(d.address), grouped = new Map(d.groups.flatMap((list, n) => list.map((i) => [i, n])));
  let w = 0, h = 0, chosen = -1, heat = 1, held = -1, moved = false;
  const dots = d.top.map((t, i) => ({ ...t, i, x: 0, y: 0, vx: 0, vy: 0, r: 0, born: still ? -9 : 0.15 + i * 0.022 }));
  const near = dots.map(() => new Set());
  for (const [a, b] of d.links) { near[a].add(b); near[b].add(a); }

  const fit = () => {
    const width = Math.round(box.clientWidth / SCALE), height = Math.round((box.clientWidth < 520 ? 320 : 380) / SCALE);
    if (!width || (width === w && height === h)) return;
    const first = !w;
    [w, h] = [c.width = width, c.height = height];
    // All bubbles together fill about a third of the map.
    const weight = dots.reduce((n, p) => n + Math.max(p.s, 0.12), 0), unit = Math.sqrt((w * h * 0.34) / (Math.PI * weight));
    for (const p of dots) {
      p.r = Math.max(2.5, Math.min(Math.min(w, h) * 0.3, Math.sqrt(Math.max(p.s, 0.12)) * unit));
      if (first) { const turn = random() * 6.283, far = (0.15 + 0.85 * random()) * Math.min(w, h) * 0.5; p.x = w / 2 + Math.cos(turn) * far; p.y = h / 2 + Math.sin(turn) * far; }
    }
    heat = 1;
    if (first) for (let n = 0; n < (still ? 400 : 60); n++) push();
    wake();
  };
  const push = () => {
    for (const p of dots) {
      p.vx += (w / 2 - p.x) * 0.0022 * heat * (h / w); p.vy += (h / 2 - p.y) * 0.0022 * heat;
    }
    for (const [a, b] of d.links) {
      const p = dots[a], q = dots[b], dx = q.x - p.x, dy = q.y - p.y, far = Math.hypot(dx, dy) || 1, pull = (far - p.r - q.r - 10) * 0.012 * heat;
      p.vx += dx / far * pull; p.vy += dy / far * pull; q.vx -= dx / far * pull; q.vy -= dy / far * pull;
    }
    for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
      const p = dots[i], q = dots[j];
      let dx = q.x - p.x, dy = q.y - p.y;
      const far = Math.hypot(dx, dy) || 0.01, over = p.r + q.r + 3 - far;
      if (over <= 0) continue;
      dx /= far; dy /= far;
      const share = q.r * q.r / (p.r * p.r + q.r * q.r);
      p.x -= dx * over * share * 0.5; p.y -= dy * over * share * 0.5; q.x += dx * over * (1 - share) * 0.5; q.y += dy * over * (1 - share) * 0.5;
    }
    for (const p of dots) {
      if (p.i === held) { p.vx = p.vy = 0; continue; }
      p.vx *= 0.86; p.vy *= 0.86;
      p.x = Math.max(p.r + 1, Math.min(w - p.r - 1, p.x + p.vx)); p.y = Math.max(p.r + 1, Math.min(h - p.r - 1, p.y + p.vy));
    }
    heat = Math.max(0.12, heat * 0.995);
  };
  // A round shape out of squares. The pattern says what it is.
  const bubble = (p, r, lit) => {
    const X = Math.round(p.x), Y = Math.round(p.y), R = Math.round(r), whose = grouped.get(p.i), plain = ["wallet", "creator", "self"].includes(p.k);
    const inside = p.k === "creator" || p.k === "self" ? "#fff" : whose !== undefined ? ["#d9d9d6", "#a9a9a6", "#c2c2bf", "#929290"][whose % 4] : plain ? "#4b4b49" : "#1b1b1b";
    for (let y = -R; y <= R; y++) {
      const half = Math.floor(Math.sqrt(R * R - y * y + R * 0.6));
      g.fillStyle = inside; g.fillRect(X - half, Y + y, half * 2 + 1, 1);
      if (!plain) { g.fillStyle = "#6b6b69"; for (let x = -half; x <= half; x++) if (((x + y) % 4 + 4) % 4 === 0) g.fillRect(X + x, Y + y, 1, 1); }
      const next = Math.abs(y) === R ? -1 : Math.floor(Math.sqrt(Math.max(0, R * R - (Math.abs(y) + 1) ** 2 + R * 0.6)));
      g.fillStyle = lit ? "#fff" : p.k === "creator" || p.k === "self" ? "#fff" : "#8b8b88";
      const edge = Math.max(1, half - next);
      g.fillRect(X - half, Y + y, edge, 1); g.fillRect(X + half - edge + 1, Y + y, edge, 1);
    }
  };
  const wake = play(c, (t) => {
    if (!w) return false;
    if (!still) push();
    g.fillStyle = "#070707"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#191919";
    for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x, y, 1, 1);
    for (const [a, b, n] of d.links) {
      const p = dots[a], q = dots[b], lit = chosen < 0 || a === chosen || b === chosen, long = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y))), shift = still ? 0 : t * 14;
      if (t < Math.max(p.born, q.born) + 0.35) continue;
      for (let s = 0; s <= long; s++) {
        const beat = ((s - shift) % 9 + 9) % 9 < 2;
        g.fillStyle = !lit ? "#262626" : beat ? "#fff" : "#6b6b69";
        g.fillRect(Math.round(p.x + (q.x - p.x) * s / long), Math.round(p.y + (q.y - p.y) * s / long), n > 5 ? 2 : 1, 1);
      }
    }
    for (const p of dots) {
      const age = Math.min(1, Math.max(0, (t - p.born) / 0.45));
      if (!age) continue;
      const grown = still ? 1 : 1 - (1 - age) ** 3 * Math.cos(age * 7);
      g.globalAlpha = chosen < 0 || p.i === chosen || near[chosen].has(p.i) ? 1 : 0.35;
      bubble(p, Math.max(1, p.r * grown), p.i === chosen);
      g.globalAlpha = 1;
    }
    return !still;
  });
  const choose = (i, keep) => {
    if (i === chosen && !keep) return;
    chosen = i;
    tip.hidden = i < 0;
    if (i >= 0) {
      const p = dots[i], n = near[i].size;
      const link = el("a", "", short(p.a));
      Object.assign(link, { href: EXPLORER + p.a, target: "_blank", rel: "noopener noreferrer", title: p.a });
      tip.replaceChildren(el("b", "", d.kind === "token" ? `${p.s < 0.01 ? "<0.01" : p.s.toFixed(2)}%` : p.k === "self" ? "This address" : `${p.n} transfers`), el("span", "", NAMES[p.k]), link, ...(n && d.kind === "token" ? [el("span", "", `linked with ${n}`)] : []));
      tip.style.left = `${Math.max(4, Math.min(box.clientWidth - tip.offsetWidth - 4, p.x * SCALE - tip.offsetWidth / 2))}px`;
      const above = (p.y - p.r) * SCALE - tip.offsetHeight - 8;
      tip.style.top = `${above > 4 ? above : Math.min(box.clientHeight - tip.offsetHeight - 4, (p.y + p.r) * SCALE + 8)}px`;
    }
    wake();
  };
  const find = (e) => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * w, y = (e.clientY - r.top) / r.height * h, wide = e.pointerType === "touch" ? 6 : 2;
    let best = -1, close = Infinity;
    for (const p of dots) { const far = Math.hypot(p.x - x, p.y - y) - p.r; if (far < wide && far < close) { close = far; best = p.i; } }
    return [best, x, y];
  };
  c.onpointerdown = (e) => { const [i] = find(e); moved = false; if (e.pointerType !== "touch" && i >= 0) { held = i; c.setPointerCapture(e.pointerId); } choose(i); };
  c.onpointermove = (e) => { const [i, x, y] = find(e); if (held >= 0) { moved = true; heat = 1; dots[held].x = x; dots[held].y = y; choose(held, true); } else if (e.pointerType !== "touch") { c.style.cursor = i >= 0 ? "grab" : ""; if (i >= 0) choose(i); } };
  c.onpointerup = c.onpointercancel = () => { held = -1; };
  c.onkeydown = (e) => {
    const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (way) { e.preventDefault(); choose((chosen + way + dots.length) % dots.length); }
    if (e.key === "Escape") choose(-1);
  };
  box.onpointerleave = (e) => { if (e.pointerType !== "touch" && held < 0) choose(-1); };
  new ResizeObserver(fit).observe(box);
  return box;
};

const fact = (name, value, note) => {
  const e = el("div", "fact");
  e.append(el("dt", "", name), el("dd", "", value));
  if (note) e.append(el("small", "", note));
  return e;
};
const copied = (address) => {
  const b = el("button", "address", short(address));
  b.type = "button"; b.title = address; b.setAttribute("aria-label", `Copy the address ${address}`);
  b.onclick = () => navigator.clipboard.writeText(address).then(() => { b.textContent = "Copied"; setTimeout(() => { b.textContent = short(address); }, 1200); }, () => {});
  return b;
};
const change = (n) => (n == null ? "" : `${n < 0 ? "▼" : "▲"} ${Math.abs(n).toFixed(1)}% in 24 h`);

const head = (d) => {
  const e = el("header"), names = el("div", "names"), title = el("h3", "", "");
  const main = d.symbol ?? (d.kind === "contract" ? "CONTRACT" : d.kind === "unknown" ? "UNKNOWN" : "WALLET");
  title.append(letters(main), el("span", "sr", d.name ? `${d.name}, ${main}` : main));
  const row = el("p", "row");
  if (d.name) row.append(el("span", "full", d.name));
  row.append(copied(d.address));
  const tags = el("p", "tags");
  for (const t of [d.kind === "elsewhere" ? d.chain[0].toUpperCase() + d.chain.slice(1) : d.kind === "unknown" ? null : "Robinhood Chain", d.pons && "Launched on Pons"]) if (t) tags.append(el("span", "", t));
  names.append(title, row, tags);
  e.append(badge(d), names);
  return e;
};
const money = (d) => [
  d.price != null && fact("Price", `$${price(d.price)}`, change(d.day)), d.cap != null && fact("Market value", `$${brief(d.cap)}`), d.liquid != null && fact("In its pool", `$${brief(d.liquid)}`),
].filter(Boolean);

/// A list with bars of squares, for those who cannot use the map.
const list = (d) => {
  const more = el("details"), rows = el("ol");
  more.append(el("summary", "", d.kind === "token" ? "Largest holders" : "Addresses it exchanged tokens with"), rows);
  const shown = d.top.filter((t) => t.k !== "self").slice(0, 12), most = Math.max(...shown.map((t) => (d.kind === "token" ? t.s : t.n)));
  for (const t of shown) {
    const row = el("li"), link = el("a", "", short(t.a)), bar = el("i"), size = d.kind === "token" ? t.s : t.n;
    Object.assign(link, { href: EXPLORER + t.a, target: "_blank", rel: "noopener noreferrer", title: t.a });
    bar.style.setProperty("--part", `${Math.max(3, 100 * size / most)}%`);
    row.append(link, el("span", "", NAMES[t.k]), bar, el("b", "", d.kind === "token" ? `${t.s.toFixed(2)}%` : `${t.n}×`));
    rows.append(row);
  }
  return more;
};

/// The finished card.
export const card = (d, fresh = true) => {
  const e = el("section", "coin");
  e.setAttribute("aria-label", d.name ? `Token ${d.name}` : "Address");
  const facts = el("dl");
  e.append(head(d), facts);
  if (d.kind === "token") {
    const s = sums(d);
    facts.append(fact("Total supply", brief(d.supply), d.symbol), fact("Holders", d.holders == null ? "Many" : d.holders.toLocaleString("en-US"), d.holders == null ? "too many to count here; large quiet ones can be missing" : `${d.transfers.toLocaleString("en-US")} transfers`), ...money(d),
      fact("Ten largest", `${s.ten.toFixed(1)}%`, "without the pool"), ...(d.creatorShare != null ? [fact("Creator holds", `${d.creatorShare.toFixed(1)}%`)] : []), fact("Linked wallets", String(s.linked), s.linked ? `hold ${s.linkedShare.toFixed(1)}% together` : "among the 50 largest"));
  } else if (d.kind === "elsewhere") facts.append(...money(d));
  else if (d.kind !== "unknown") {
    facts.append(fact("Balance", `${d.eth.toLocaleString("en-US", { maximumFractionDigits: 5 })} ETH`), fact("Transactions sent", d.sent.toLocaleString("en-US")), fact("Launched on Pons", d.launched == null ? "Unknown" : String(d.launched), d.launched == null ? "could not be read" : ""),
      ...d.holds.filter((h) => h.amount > 0).map((h) => fact(h.symbol, brief(h.amount), h.own ? "its own token" : "")));
  }
  if (d.top.length > 1) {
    const key = el("p", "key");
    for (const [k, t] of d.kind === "token" ? [["c", "creator"], ["g", "linked wallets"], ["w", "wallet"], ["p", "pool, contract"]] : [["c", "this address"], ["w", "wallet"], ["p", "contract"]]) { const s = el("span", k, t); key.append(s); }
    e.append(map(d), key, list(d));
  }
  const words = d.kind === "token" ? "Lines join wallets that sent this token to each other. One person can also use wallets that never touch. Not advice." : d.kind === "elsewhere" ? "Holders can only be shown for tokens on Robinhood Chain." : d.kind === "unknown" ? "No token with a market has this address. Wallets of other chains cannot be read here." : "Only ETH, WETH, PONS and its own newest launches were looked at. Lines are transfers of these in the last two weeks. The very first launches on Pons are not counted.";
  const foot = el("p", "from", `${words} `);
  if (d.url) { const a = el("a", "", "Dexscreener"); Object.assign(a, { href: d.url, target: "_blank", rel: "noopener noreferrer" }); foot.append("Market data: ", a, "."); }
  e.append(foot);
  if (fresh) curtain(e);
  return e;
};

/// The card while the chain is read: what is known shows at once.
export const early = () => {
  const e = el("section", "coin busy"), words = el("p", "reading", "Reading the chain");
  e.setAttribute("aria-label", "Reading the chain");
  let known = false;
  e.append(waiting(), words);
  return {
    e,
    tell(n, d) {
      if (d && !known) {
        known = true;
        const facts = el("dl");
        facts.append(fact("Total supply", brief(d.supply), d.symbol), ...money(d));
        e.prepend(head(d), facts);
        curtain(e);
      }
      if (n) words.textContent = `Reading the chain: ${n.toLocaleString("en-US")} transfers`;
      else if (known) words.textContent = "Counting the holders";
    },
  };
};
