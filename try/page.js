const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const icon = (name) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
};
const button = (text, onclick, className = "") => el("button", { type: "button", textContent: text, onclick, className });
const say = (text) => { $("say").textContent = text; };

const PLACES = {
  server: {
    name: "Qwen3.8 27B", place: "on our server", icon: "server",
    foot: "Your messages go to our server at Cloudflare to be answered. We do not keep them. Answers can be wrong.",
  },
  device: {
    name: "Qwen3 1.7B", place: "on this device", icon: "device",
    foot: "Answers are made on this device. Your messages are not sent anywhere. A small model is often wrong.",
  },
};
const ABOUT = "You are Qwen3 1.7B, an open model, running on the person's own device in a web page of Langrad. Answer correctly and briefly, usually in one to four sentences. You have no internet: say that you cannot see prices, news or today's date. If you do not know something, say so and invent nothing.";
const IDEAS = ["Who is Elon Musk?", "Explain how a crypto wallet works", "Write a short poem about the sea", "Reverse a string in Rust"];

// ---- what this browser keeps

const kept = (name, other) => {
  try { return JSON.parse(localStorage.getItem(name)) ?? other; } catch { return other; }
};
const keep = (name, value) => {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* private window, or full */ }
};
let chats = kept("langrad-chats", []);
let chat = null; // the open one: { id, title, turns: [[question, answer, place]] }
let place = kept("langrad-place", "server") === "device" ? "device" : "server";
let running = null; // { stop } while an answer is written

const save = () => {
  if (!chats.includes(chat)) chats.unshift(chat);
  chats = chats.slice(0, 50);
  keep("langrad-chats", chats);
};

// ---- the model on this device

// state: new, seen, getting, paused, opening, ready, wrong, never
const device = { state: "new", got: 0, size: 0 };
let worker;
let answering; // { text, done, fail } for the answer being written on the device

function order(message) {
  if (!worker) {
    worker = new Worker("device.js", { type: "module" });
    worker.onmessage = ({ data }) => heard(data);
    worker.onerror = (e) => heard({ is: "wrong", why: e.message || "The engine did not start." });
  }
  worker.postMessage(message);
}

function heard(m) {
  if (m.is === "text") return answering?.text(m.text);
  if (m.is === "done") return answering?.done(m.speed);
  if (m.is === "wrong" && m.of === "ask") return answering?.fail(m.why);
  if (m.is === "wrong") {
    answering?.fail(m.why);
    Object.assign(device, { state: "wrong", why: m.why });
  }
  if (m.is === "seen") {
    Object.assign(device, m.why ? { state: "never", why: m.why } : { state: "seen", got: m.got, size: m.size });
    if (m.size && m.got === m.size) return load();
  }
  if (m.is === "got") {
    const now = performance.now();
    device.past = [...(device.past ?? []).filter(([at]) => now - at < 8000), [now, m.got]];
    Object.assign(device, { state: "getting", got: m.got, size: m.size });
  }
  if (m.is === "paused") Object.assign(device, { state: "paused", got: m.got });
  if (m.is === "whole") return load();
  if (m.is === "opening") Object.assign(device, { state: "opening", percent: m.percent });
  if (m.is === "open") {
    device.state = "ready";
    say("The model is ready on this device.");
    if (place === "device" && !chat?.turns.length) open(null);
  }
  show();
}

function load() {
  Object.assign(device, { state: "opening", percent: 0 });
  order({ do: "open" });
  show();
}
const begin = () => {
  Object.assign(device, { state: "getting", past: [], why: "" });
  order({ do: "get" });
  show();
};

const megabytes = (n) => (n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(2)} GB`);
function pace() {
  const past = device.past ?? [];
  const [first, last] = [past[0], past.at(-1)];
  const speed = past.length > 1 ? 1000 * (last[1] - first[1]) / (last[0] - first[0]) : 0;
  if (!(speed > 1000)) return ["", ""];
  const left = (device.size - device.got) / speed;
  return [`${(speed / 1e6).toFixed(speed < 1e7 ? 1 : 0)} MB/s`, left < 60 ? `${Math.ceil(left)} s left` : `${Math.ceil(left / 60)} min left`];
}

let card; // the parts of the download card that change
function makeCard() {
  const c = { got: el("span"), pace: el("span"), number: el("span"), title: el("h2"), words: el("p"), acts: el("div", { className: "acts" }) };
  c.pane = el("div", { className: "pane", ariaHidden: "true" }, el("div", { className: "far" }), el("div", { className: "far ribs" }),
    el("div", { className: "near" }), el("div", { className: "edge" }), el("div", { className: "shine" }), el("b", {}, c.number, el("small", { textContent: "%" })));
  c.fill = el("i");
  c.bar = el("div", { className: "bar", role: "progressbar", ariaLabel: "Download", ariaValueMin: 0, ariaValueMax: 100 }, c.fill);
  c.facts = el("div", { className: "facts" }, c.got, c.pace);
  c.steps = ["Download", "Load the model", "Ready"].map((s) => el("li", {}, icon("check"), s));
  c.list = el("ol", { className: "steps" }, ...c.steps);
  c.all = el("section", { className: "get", ariaLabel: "The model on this device" }, c.pane,
    el("div", { className: "in" }, c.title, c.words, c.bar, c.facts, c.list, c.acts));
  return c;
}

const TITLES = {
  new: "Looking at this device", seen: "Put an AI on this device", getting: "Downloading Qwen3 1.7B", paused: "The download is paused",
  opening: "Loading the model", ready: "Ready", wrong: "That did not work", never: "Not possible on this device",
};
function drawCard() {
  const { state, got, size, why } = device;
  const part = state === "opening" ? device.percent / 100 : size ? got / size : 0;
  const percent = state === "ready" ? 100 : Math.floor(100 * part);
  for (const e of [card.pane, card.bar]) e.style.setProperty("--at", `${100 * part}%`);
  card.pane.classList.toggle("still", !["new", "getting", "opening"].includes(state));
  card.number.textContent = percent;
  card.number.parentNode.hidden = ["new", "never"].includes(state) || (state === "seen" && !got);
  card.bar.ariaValueNow = percent;
  card.bar.hidden = card.facts.hidden = ["new", "never"].includes(state) || (state === "seen" && !got);
  card.list.hidden = ["new", "never", "seen"].includes(state);
  card.title.textContent = TITLES[state];
  card.words.textContent = {
    new: "Is there a graphics card, and enough space?",
    seen: `One download of ${megabytes(size)}. After that it answers on your graphics card, and nothing you write leaves this device. It is much weaker than the model on the server, and best in English.`,
    getting: "You can go on chatting with the server model meanwhile. Keep this page open.",
    paused: "What arrived is kept, also when you close this page.",
    opening: "The model moves to your graphics card. This takes some seconds.",
    ready: "", wrong: why, never: `${why} The server model works here.`,
  }[state];
  const [speed, left] = state === "getting" ? pace() : ["", ""];
  card.got.textContent = state === "opening" ? "" : `${megabytes(got)} of ${megabytes(size)}`;
  card.pace.textContent = [speed, left].filter(Boolean).join(" · ");
  const now = { getting: 0, paused: 0, opening: 1, ready: 2 }[state] ?? -1;
  card.steps.forEach((s, i) => { s.className = i < now ? "done" : i === now ? "now" : ""; });
  if (card.state === state) return;
  card.state = state;
  const server = button("Use the server model", () => choose("server"));
  card.acts.replaceChildren(...{
    new: [], seen: [button(got ? "Continue the download" : "Download", begin, "main"), server],
    getting: [button("Pause", () => order({ do: "pause" })), server], paused: [button("Continue", begin, "main"), server],
    opening: [server], ready: [], never: [button("Use the server model", () => choose("server"), "main")],
    wrong: [button("Try again", () => { device.state = "new"; order({ do: "look" }); show(); }, "main"), server],
  }[state]);
}

// ---- answers as text with lists and code. Only text nodes, never HTML.

function inline(text) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s) =>
    s.length > 2 && s[0] === "`" && s.at(-1) === "`" ? el("code", { textContent: s.slice(1, -1) })
      : s.length > 4 && s.startsWith("**") && s.endsWith("**") ? el("strong", { textContent: s.slice(2, -2) }) : s);
}
function rich(text) {
  const out = [];
  let list, lines = [];
  const end = () => {
    if (lines.length) out.push(el("p", {}, ...inline(lines.join("\n"))));
    lines = [];
  };
  text.split(/```/).forEach((piece, i) => {
    if (i % 2) {
      end();
      list = null;
      out.push(el("pre", { tabIndex: 0 }, el("code", { textContent: piece.replace(/^[\w+#-]*\n/, "").trimEnd() })));
      return;
    }
    for (const line of piece.split("\n")) {
      const head = /^#{1,6}\s+(.+)/.exec(line);
      const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.+)/.exec(line);
      if (item) {
        end();
        const tag = item[1] ? "OL" : "UL";
        if (list?.tagName !== tag) out.push(list = el(tag, item[1] ? { start: Number(item[1]) } : {}));
        list.append(el("li", {}, ...inline(item[2])));
        continue;
      }
      if (line.trim()) list = null;
      if (head) { end(); out.push(el("h3", {}, ...inline(head[1].replace(/\*\*/g, "")))); }
      else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line) || !line.trim()) end();
      else lines.push(line);
    }
    end();
  });
  return out;
}

// ---- the conversation

const near = () => $("scroll").scrollHeight - $("scroll").scrollTop - $("scroll").clientHeight < 90;
const down = () => { $("scroll").scrollTop = $("scroll").scrollHeight; };

function reply(where) {
  const words = el("div", { className: "words" });
  const article = el("article", { className: "reply", ariaLabel: "Answer" }, words);
  return {
    article,
    write: (text) => words.replaceChildren(...rich(text)),
    finish(turn, last) {
      article.classList.remove("live");
      const copy = button("Copy", async () => {
        await navigator.clipboard.writeText(turn[1]).then(() => { copy.textContent = "Copied"; }, () => { copy.textContent = "Could not copy"; });
        setTimeout(() => { copy.textContent = "Copy"; }, 1500);
      });
      const again = button("Try again", () => {
        if (running || chat.turns.at(-1) !== turn) return;
        chat.turns.pop();
        draw();
        ask(turn[0]);
      });
      again.className = "again";
      again.hidden = !last;
      article.append(el("div", { className: "tools" }, copy, again, el("span", { textContent: `${PLACES[where].name} · ${PLACES[where].place}` })));
    },
  };
}
const mine = (text) => el("div", { className: "me" }, el("div", { dir: "auto", textContent: text }));

function hello() {
  const [title, words] = place === "device"
    ? ["Your AI, on your device.", "It answers on your graphics card. Nothing you write leaves this device. While this page is open, it also works without internet."]
    : ["Ask anything.", "An open AI model answers from our server. Or put a smaller one on this device: choose it at the top."];
  return el("div", { className: "hello" }, el("h1", { textContent: title }), el("p", { textContent: words }),
    ...IDEAS.map((idea) => button(idea, () => ask(idea))));
}

const loaded = () => device.state === "ready";
function draw() {
  const turns = chat?.turns ?? [];
  const nodes = turns.flatMap((turn, i) => {
    const r = reply(turn[2]);
    r.write(turn[1]);
    r.finish(turn, i === turns.length - 1);
    return [mine(turn[0]), r.article];
  });
  card = null;
  if (place === "device" && !loaded()) {
    card = makeCard();
    nodes.push(card.all);
  } else if (!nodes.length) nodes.push(hello());
  $("talk").replaceChildren(...nodes);
  show();
}

// Everything around the conversation.
function show() {
  const p = PLACES[place];
  const waiting = place === "device" && !loaded();
  if (Boolean(card) !== waiting && !running) return draw();
  if (card) drawCard();
  $("who-name").textContent = p.name;
  $("who-place").textContent = p.place;
  $("place").replaceChildren(icon(p.icon), p.place[0].toUpperCase() + p.place.slice(1));
  $("foot").textContent = p.foot;
  for (const b of $("models").querySelectorAll("button")) b.ariaPressed = b.dataset.place === place;
  const busy = ["getting", "opening", "paused"].includes(device.state);
  $("mini").hidden = !busy || place === "device";
  if (busy) {
    const part = device.state === "opening" ? device.percent / 100 : device.got / device.size;
    $("mini").firstChild.style.setProperty("--turn", `${part || 0}turn`);
    $("mini").lastChild.textContent = device.state === "opening" ? "Loading" : `${device.state === "paused" ? "Paused " : ""}${Math.floor(100 * part || 0)}%`;
  }
  $("send").replaceChildren(icon(running ? "stop" : "send"));
  $("send").ariaLabel = running ? "Stop" : "Send";
  $("send").disabled = !running && (waiting || !$("text").value.trim());
  $("text").placeholder = waiting ? "First the model is needed" : "Ask anything";
  $("chats").replaceChildren(...chats.length ? chats.map(row) : [el("p", { textContent: "Your chats are kept in this browser only." })]);
}
const row = (c) => el("div", { className: `chat${c === chat ? " on" : ""}` },
  el("button", { type: "button", className: "open", textContent: c.title, ariaCurrent: c === chat ? "true" : null, onclick: () => { open(c); drawer(false); } }),
  el("button", { type: "button", className: "drop", textContent: "Delete", ariaLabel: `Delete: ${c.title}`, onclick: (e) => {
    const b = e.currentTarget;
    if (b.textContent === "Delete") { b.textContent = "Sure?"; b.onblur = show; return; }
    b.onblur = null;
    chats = chats.filter((x) => x !== c);
    keep("langrad-chats", chats);
    if (c === chat) open(null); else show();
  } }));

function open(c) {
  running?.stop();
  chat = c;
  draw();
  down();
}

function choose(where) {
  running?.stop();
  place = where;
  keep("langrad-place", place);
  menu(false);
  if (place === "device" && device.state === "new") order({ do: "look" });
  draw();
  down();
  $("text").focus();
}

async function fromServer(question, turns, signal, more) {
  const reply = await fetch("../api/ask", {
    method: "POST", headers: { "content-type": "application/json" }, signal,
    body: JSON.stringify({ question, turns: turns.slice(-6).map(([q, a]) => [q, a]) }),
  }).catch((e) => { throw e.name === "AbortError" ? e : new Error("No connection to the server. Try again."); });
  if (!reply.ok) throw new Error((await reply.text()).slice(0, 300));
  for (const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    more(value);
  }
}

const fromDevice = (question, turns, signal, more) => new Promise((ok, no) => {
  answering = { text: more, done: ok, fail: (why) => no(new Error(why)) };
  signal.onabort = () => order({ do: "stop" });
  // About 2,000 word pieces fit, answer included: only the newest turns go in.
  const before = [];
  let room = 2400 - question.length;
  for (const [q, a] of turns.slice(-6).reverse()) {
    if ((room -= q.length + a.length) < 0) break;
    before.unshift([q, a]);
  }
  order({ do: "ask", question: { about: ABOUT, turns: before, question, most: 700, seed: Math.floor(Math.random() * 2 ** 32) } });
}).finally(() => { answering = undefined; });

async function ask(question) {
  // Chosen now: a question for this device never goes to the server.
  const where = place;
  if (running || !question || (where === "device" && !loaded())) return;
  if (!chat?.turns.length) $("talk").replaceChildren();
  chat ??= { id: Date.now(), title: question.replace(/\s+/g, " ").slice(0, 60), turns: [] };
  const talk = chat;
  for (const b of document.querySelectorAll(".again")) b.hidden = true;
  const r = reply(where);
  r.article.classList.add("live");
  $("talk").append(mine(question), r.article);
  down();
  const stop = new AbortController();
  running = { stop: () => stop.abort() };
  show();
  let text = "";
  let drawn = false;
  const more = (piece) => {
    text += piece;
    if (drawn) return;
    drawn = true;
    requestAnimationFrame(() => {
      drawn = false;
      const follow = near();
      r.write(text);
      if (follow) down();
    });
  };
  let wrong = "";
  try {
    await (where === "server" ? fromServer : fromDevice)(question, talk.turns, stop.signal, more);
  } catch (e) {
    if (e.name !== "AbortError") wrong = e.message;
  }
  running = null;
  text = text.trim();
  r.write(text);
  if (text) {
    const turn = [question, text, where];
    talk.turns.push(turn);
    chat = chat === talk ? talk : chat;
    if (chat === talk) save(); else keep("langrad-chats", chats);
    r.finish(turn, true);
    say("The answer is complete.");
  }
  if (wrong || !text) {
    r.article.classList.remove("live");
    r.article.append(el("p", { className: "wrong", role: "alert", textContent: wrong || "Stopped before an answer came." }));
    if (!text && chat === talk && !talk.turns.length) chat = null;
    if (!text && wrong) $("text").value ||= question;
  }
  show();
  if (near()) down();
}

// ---- keys and buttons

function menu(on) {
  $("models").hidden = !on;
  $("who").ariaExpanded = on;
}
function drawer(on) {
  $("side").classList.toggle("show", on);
  $("menu").ariaExpanded = on;
}
$("who").onclick = () => menu($("models").hidden);
$("menu").onclick = (e) => { e.stopPropagation(); drawer(true); };
document.addEventListener("click", (e) => {
  if (!e.target.closest("#who, #models")) menu(false);
  if (!e.target.closest("#side")) drawer(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("models").hidden) { menu(false); $("who").focus(); }
  drawer(false);
});
for (const b of $("models").querySelectorAll("button")) b.onclick = () => choose(b.dataset.place);
$("mini").onclick = () => choose("device");
$("new").onclick = () => { open(null); drawer(false); $("text").focus(); };
$("skip").onclick = () => $("scroll").focus();
document.querySelector(".box").onclick = (e) => { if (!e.target.closest("button")) $("text").focus(); };
$("text").oninput = () => { $("send").disabled = !running && ((place === "device" && !loaded()) || !$("text").value.trim()); };
$("text").onkeydown = (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  if (!running) $("ask").requestSubmit();
};
$("ask").onsubmit = (e) => {
  e.preventDefault();
  if (running) return running.stop();
  const question = $("text").value.trim();
  if (!question || (place === "device" && !loaded())) return;
  $("text").value = "";
  ask(question);
};

draw();
if (place === "device") order({ do: "look" });
if (matchMedia("(hover: hover)").matches) $("text").focus();
