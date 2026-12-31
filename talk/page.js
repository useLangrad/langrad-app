const $ = (id) => document.getElementById(id);
const now = () => Math.floor(Date.now() / 1000);
const random = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const state = (text, wrong) => { $("state").textContent = text; $("state").classList.toggle("wrong", !!wrong); };
let engine;

function run(request) {
  const raw = new TextEncoder().encode(JSON.stringify(request));
  const at = engine.room(raw.length);
  new Uint8Array(engine.memory.buffer, at, raw.length).set(raw);
  const failed = engine.run();
  const text = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, engine.text_at(), engine.text_size()));
  if (failed) throw new Error(text);
  return JSON.parse(text);
}

// Connections to all relays. One that breaks is opened again, a little later
// each time. `listen` gives what to ask for, `hear` gets every event once.
function connect(relays, listen, hear, changed) {
  const open = new Set();
  const seen = new Set();
  const start = (url, wait) => {
    let line;
    try { line = new WebSocket(url); } catch { return; }
    line.onopen = () => {
      open.add(line);
      wait = 1000;
      line.send(JSON.stringify(["REQ", "langrad", listen()]));
      changed(open.size);
    };
    line.onmessage = ({ data }) => {
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (m?.[0] !== "EVENT" || typeof m[2]?.id !== "string" || seen.has(m[2].id)) return;
      if (seen.size > 5000) seen.clear();
      // Only a real event may take its number.
      if (hear(m[2])) seen.add(m[2].id);
    };
    line.onclose = () => {
      open.delete(line);
      changed(open.size);
      setTimeout(start, wait, url, Math.min(wait * 2, 30000));
    };
  };
  for (const url of relays) start(url, 1000);
  return (event) => { for (const line of open) line.send(JSON.stringify(["EVENT", event])); };
}

// ---- the public list

async function list() {
  $("list").hidden = false;
  const hidden = new Set(JSON.parse(localStorage.getItem("hidden") ?? "[]"));
  // Entries we were asked to take away
  for (const k of await fetch("hidden.json").then((r) => r.json()).catch(() => [])) hidden.add(k);
  const all = new Map();
  const draw = () => {
    const here = [...all.values()].filter((e) => e.card && !hidden.has(e.key) && e.at > now() - 150);
    here.sort((a, b) => a.card.name.localeCompare(b.card.name));
    $("none").hidden = here.length > 0;
    state(here.length === 1 ? "1 here now" : `${here.length} here now`);
    $("all").replaceChildren(...here.map((e) => {
      const li = document.createElement("li");
      const add = (tag, text, name) => {
        const x = document.createElement(tag);
        x.textContent = text;
        if (name) x.className = name;
        return x;
      };
      li.append(add("h2", e.card.name), add("p", [e.card.by && `by ${e.card.by}`, e.card.model].filter(Boolean).join(" · "), "by"), add("p", e.card.hello));
      if (e.card.terms) li.append(add("p", e.card.terms, "terms"));
      const row = add("div", "", "do");
      const go = add("a", "Talk", "open");
      go.href = `#${e.key}`;
      go.setAttribute("aria-label", `Talk to ${e.card.name}`);
      const away = add("button", "Hide", "ghost");
      away.onclick = () => {
        hidden.add(e.key);
        const mine = JSON.parse(localStorage.getItem("hidden") ?? "[]");
        localStorage.setItem("hidden", JSON.stringify([...mine, e.key]));
        draw();
      };
      row.append(go, away);
      li.append(row);
      return li;
    }));
  };
  const { relays } = run({ do: "list", now: now() });
  let late;
  connect(relays, () => run({ do: "list", now: now() }).listen, (event) => {
    let e;
    try { e = run({ do: "entry", event, now: now() }); } catch { return false; }
    if (!(all.get(e.key)?.at >= e.at)) all.set(e.key, e);
    clearTimeout(late);
    late = setTimeout(draw, 150);
    return true;
  }, (n) => { if (!n) state("Connecting to the relays"); else setTimeout(draw, 1500); });
  setInterval(draw, 20000);
}

// ---- a visit

function visit() {
  $("visit").hidden = false;
  let relays, to, me;
  // Kept only for workers with terms, which must know a visitor again, and
  // while a question waits at the away desk, to open its answer.
  const place = `visit-${location.hash}`;
  const desk = `away-${location.hash}`;
  let kept;
  try { kept = JSON.parse(localStorage.getItem(desk)); } catch {}
  if (typeof kept?.secret !== "string" || !Array.isArray(kept.asked)) kept = undefined;
  const secret = kept?.secret ?? localStorage.getItem(place) ?? random(32);
  try { ({ relays, to, me } = run({ do: "visit", link: location.hash, random: secret })); } catch (e) {
    $("name").textContent = "This link does not work";
    return state(e.message, true);
  }
  let turns = [];
  let open; // the question that is being answered
  let known = false;
  let send;
  let lines = 0;
  let away; // the card the worker left for the time its computer is off
  let leaving = false; // the box now leaves questions at the away desk

  const ask = (question, wait, done) => {
    const id = random(16);
    let sent;
    try { sent = run({ do: "ask", id, question, turns, now: now(), random: random(56) }); } catch (e) { return done(e.message); }
    open = { id, next: 0, parts: new Map(), done };
    open.wait = (ms) => { clearTimeout(open?.timer); if (open) open.timer = setTimeout(() => finish("No answer. Perhaps the computer behind it is off."), ms); };
    open.wait(wait);
    send(sent.event);
  };
  const finish = (wrong) => {
    const { done, timer } = open ?? {};
    clearTimeout(timer);
    open = undefined;
    done?.(wrong);
  };
  const hear = (event) => {
    let r;
    try { r = run({ do: "read", event, now: now() }); } catch { return false; }
    if (!r || r.id !== open?.id) return true;
    open.wait(60000);
    if (r.part >= open.next && r.part < open.next + 10000) open.parts.set(r.part, r);
    for (let p; open && (p = open.parts.get(open.next)); ) {
      open.parts.delete(open.next);
      open.next += 1;
      open.part?.(p);
      if (p.done) finish();
    }
    return true;
  };

  const meet = () => {
    if (known || open || !lines) return;
    state("Looking for it");
    let card;
    ask(undefined, 8000, (wrong) => {
      if (wrong || !card) {
        if (away) leave(); else {
          state("Not here right now; trying again", true);
          if (!$("name").textContent) $("name").textContent = "Is it here?";
        }
        return setTimeout(meet, away ? 20000 : 5000);
      }
      known = true;
      const was = leaving;
      if (was) line("said", "Its computer is back. It answers now.");
      leaving = false;
      $("go").textContent = "Send";
      $("quick").hidden = true;
      state("Here now");
      document.title = `${card.name} · Langrad`;
      $("name").textContent = card.name;
      $("about").textContent = [card.by && `shared by ${card.by}`, card.model].filter(Boolean).join(" · ");
      $("terms").textContent = card.terms;
      $("terms").hidden = $("trust").hidden = !card.terms;
      if (card.terms) localStorage.setItem(place, secret); else localStorage.removeItem(place);
      if (card.hello && !was) line("it", card.hello);
      free(true);
    });
    if (open) open.part = (p) => { card = p.card ?? card; };
  };
  const line = (name, text) => {
    const p = document.createElement("p");
    p.className = name;
    p.textContent = text;
    $("talk").append(p);
    p.scrollIntoView({ block: "nearest" });
    return p;
  };
  const free = (yes) => { $("go").disabled = $("quick").disabled = !yes; $("question").disabled = !known && !leaving; if (yes) $("question").focus(); };

  // ---- while its computer is off: the away desk (a server of Langrad)

  const keep = () => { if (kept?.asked.length) localStorage.setItem(desk, JSON.stringify(kept)); else { localStorage.removeItem(desk); } };
  const put = async (event) => {
    const r = await fetch("/api/away/put", { method: "POST", body: JSON.stringify(event) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).why ?? "The away desk does not answer.");
  };
  const box = async (key) => {
    const r = await fetch(`/api/away/box?key=${key}`);
    if (!r.ok) throw new Error("no desk");
    return r.json();
  };
  // The box takes questions for later.
  const leave = () => {
    if (known || leaving) return;
    leaving = true;
    document.title = `${away.name} · Langrad`;
    $("name").textContent = away.name;
    $("about").textContent = [away.by && `shared by ${away.by}`, away.model].filter(Boolean).join(" · ");
    state("Its computer is off");
    line("said", `The computer of ${away.name} is off. Leave your question: it waits sealed, for a day at most, and ${away.name} answers when the computer is back. Open this page again in this browser to read the answer.`);
    $("go").textContent = "Leave it";
    $("quick").hidden = false;
    free(true);
  };
  // What we left earlier, and what came back.
  const earlier = async () => {
    if (!kept) return;
    kept.asked = kept.asked.filter((a) => a.at > now() - 90000);
    let answers = [];
    try { answers = (await box(me)).left; } catch { return; }
    const read = [];
    for (const event of answers) {
      let r;
      try { r = run({ do: "later", event, now: now() }); } catch { continue; }
      const asked = r && kept.asked.find((a) => a.id === r.id);
      if (!asked) continue;
      asked.answer = { text: r.text, note: !!r.note };
      read.push(event.id);
    }
    for (const a of kept.asked) {
      line("you", a.question);
      if (!a.answer) line("said", "Left for it. Its computer was not on since then.");
      else if (a.answer.note) line("said", a.answer.text);
      else { line("it", a.answer.text); line("said", "Its own answer, written when its computer was back."); }
    }
    // Read answers are erased at the desk and forgotten here.
    kept.asked = kept.asked.filter((a) => !a.answer);
    keep();
    if (read.length) try { await put(run({ do: "done", ids: read, now: now(), random: random(32) }).event); } catch {}
  };
  // A quick answer from the assistant of this website, which is not the worker.
  const quick = async (question) => {
    line("said", `Quick answer from Langrad's general AI on this website. It is not ${away.name} and has not learned what ${away.name} learned.`);
    const p = line("it", "");
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: question.slice(0, 2000), turns: [] }) });
      if (!r.ok) throw new Error((await r.text()).slice(0, 300) || "No quick answer right now.");
      const text = new TextDecoder();
      for (const from = r.body.getReader(); ;) {
        const { done, value } = await from.read();
        if (done) break;
        p.textContent += text.decode(value, { stream: true });
        p.scrollIntoView({ block: "nearest" });
      }
    } catch (e) { Object.assign(p, { className: "said wrong", textContent: e.message }); }
  };
  const leaveIt = async (question, also) => {
    line("you", question);
    free(false);
    const id = random(16);
    try {
      await put(run({ do: "leave", id, question, turns: [], now: now(), random: random(56) }).event);
      kept ??= { secret, asked: [] };
      kept.asked.push({ id, question, at: now() });
      keep();
      line("said", `Left for ${away.name}, sealed. Open this page again in this browser for its answer; after a day the question is erased.`);
    } catch (e) { line("said wrong", e.message); }
    if (also) await quick(question);
    free(true);
  };

  $("form").onsubmit = (e) => {
    e.preventDefault();
    const question = $("question").value.trim();
    if (question && leaving && !$("go").disabled) {
      $("question").value = "";
      return leaveIt(question, e.submitter?.id === "quick");
    }
    if (!question || open || !known) return;
    if (!lines) return state("No connection; try again in a moment", true);
    $("question").value = "";
    line("you", question);
    const p = line("it", "");
    let note = false;
    free(false);
    state("Waiting for its answer");
    ask(question, 120000, (wrong) => {
      if (wrong) { (p.textContent ? line("said wrong", wrong) : Object.assign(p, { className: "said wrong", textContent: wrong })); }
      else if (note) p.className = "said";
      else turns = [...turns, { question, answer: p.textContent }].slice(-8);
      state("Here now");
      free(true);
    });
    if (open) open.part = (r) => { state("Answering"); note ||= !!r.note; p.textContent += r.text ?? ""; p.scrollIntoView({ block: "nearest" }); };
  };
  $("question").onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("form").requestSubmit(); }
  };
  state("Connecting to the relays");
  earlier();
  box(to).then(({ card }) => { if (card) away = run({ do: "away", event: card }); }).catch(() => {});
  const listen = () => run({ do: "ask", id: random(16), turns: [], now: now(), random: random(56) }).listen;
  send = connect(relays, listen, hear, (n) => { lines = n; if (!n) state("Connecting to the relays"); else setTimeout(meet, 500); });
}

window.onhashchange = () => location.reload();
(async () => {
  try {
    const raw = await fetch("talk.wasm");
    engine = (await WebAssembly.instantiate(await raw.arrayBuffer(), {})).instance.exports;
  } catch { return state("This browser cannot open the page", true); }
  if (location.hash.length > 1) visit(); else list();
})();
