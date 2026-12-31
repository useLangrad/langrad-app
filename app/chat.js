// The tab Chat.
import { addressIn } from "../try/chain.js";
import { BARRED, barred } from "../try/limit.js";
import { drop as erase, put, read, watch } from "./chats.js";
import { OFFERED, able, device as makeDevice, megabytes } from "./models.js";
import { el, rich } from "./words.js";

const $ = (id) => document.getElementById(id);
const CHOSEN = "langrad-app-model";
const IDEAS = ["Write a short poem about the sea", "Explain how a phone battery works", "Give me three ideas for dinner"];
const AWAY = "Langrad Pro needs internet. Your own AI in Teach still works.";

const button = (text, onclick, className = "pill") => el("button", { type: "button", textContent: text, onclick, className });
const remembered = () => { try { const id = localStorage.getItem(CHOSEN); return Object.hasOwn(OFFERED, id) ? id : "server"; } catch { return "server"; } };

export function chat({ go, now, works }) {
  let chats = [];
  let open = null; // { id, title, turns: [[question, answer, model, with prices]] }
  let model = remembered();
  let running = null; // { stop } while an answer is written
  let away = false; // the server could not be reached
  let stored = true;

  const local = () => model !== "server";
  const device = makeDevice(() => {
    if (device.at.state !== "ready") return show();
    works("chat");
    draw();
  });
  const ready = () => !local() || (device.at.id === model && device.at.state === "ready");

  // ---- the conversation

  const talk = $("talk");
  const near = () => talk.scrollHeight - talk.scrollTop - talk.clientHeight < 90;
  const down = () => { talk.scrollTop = talk.scrollHeight; };

  const mine = (text) => el("div", { className: "me", dir: "auto", textContent: text });
  function reply() {
    const words = el("div", { className: "words", dir: "auto" });
    const article = el("article", { className: "reply", ariaLabel: "Answer" }, words);
    return {
      article,
      write: (text) => words.replaceChildren(...rich(text)),
      finish([, answer, from, priced]) {
        article.classList.remove("live");
        const copy = button("Copy", async () => {
          copy.textContent = await navigator.clipboard.writeText(answer).then(() => "Copied", () => "Could not copy");
          setTimeout(() => { copy.textContent = "Copy"; }, 1500);
        }, "quiet");
        article.append(el("div", { className: "tools" }, copy, el("small", { textContent: OFFERED[from]?.name ?? "A model" })));
        const link = (text, href) => el("a", { textContent: text, href, target: "_blank", rel: "noopener" });
        if (priced) article.append(el("p", { className: "source" }, "Data provided by ", link("CoinLore", "https://www.coinlore.com/"), ". Fear and Greed index: ", link("alternative.me", "https://alternative.me/crypto/fear-and-greed-index/"), "."));
      },
    };
  }

  function draw() {
    const nodes = (open?.turns ?? []).flatMap((turn) => {
      const r = reply();
      r.write(turn[1]);
      r.finish(turn);
      return [mine(turn[0]), r.article];
    });
    if (!nodes.length && ready()) nodes.push(el("div", { className: "hello" }, el("h2", { textContent: "Ask anything." }),
      ...IDEAS.map((idea) => button(idea, () => { if (!stuck()) ask(idea); }, "pill ghost"))));
    talk.replaceChildren(...nodes);
    show();
  }

  // ---- the model on this phone

  const loader = el("div", { className: "loader card", role: "status" });
  function drawLoader() {
    const { state, got, size, percent, why } = device.at;
    const m = OFFERED[model];
    if (ready() || !local()) return loader.remove();
    if (!loader.isConnected) talk.append(loader);
    const pro = button("Use Langrad Pro", () => choose("server"), "pill ghost");
    const [title, text, ...acts] = {
      none: ["Looking at this phone", ""], look: ["Looking at this phone", ""],
      seen: [`Put ${m.name} on this phone`, `${m.what} One download of ${megabytes(size)} from langrad.com. After that it needs no internet.`, button(got ? "Continue the download" : "Download", device.get), pro],
      getting: [`Downloading ${m.name}`, `${megabytes(got)} of ${megabytes(size)}. Keep the app open.`, button("Pause", device.pause, "pill ghost")],
      paused: ["The download is paused", `${megabytes(got)} of ${megabytes(size)} are kept.`, button("Continue", device.get), pro],
      opening: ["Opening the model", "This takes some seconds."],
      never: ["Not possible on this phone", why, pro],
      wrong: ["That did not work", why, button("Try again", () => device.open(model)), pro],
    }[state];
    // Only what changed, so that a button is not replaced under the finger.
    const form = `${model} ${state}`;
    if (loader.form !== form) {
      loader.form = form;
      loader.replaceChildren(el("h2", { textContent: title }), el("p"), el("progress", { max: 1, ariaLabel: "Download" }), ...acts);
    }
    loader.children[1].textContent = text;
    const bar = loader.children[2];
    bar.hidden = !["getting", "paused", "opening"].includes(state);
    bar.value = state === "opening" ? percent / 100 : size ? got / size : 0;
  }

  // ---- everything around it

  const stuck = () => !local() && (away || !navigator.onLine);
  function show() {
    $("who-name").textContent = OFFERED[model].name;
    $("who-place").textContent = local() ? "On this phone" : "On our server. Needs internet.";
    $("away").hidden = !stuck();
    $("foot").textContent = local() ? "Answered on this phone. What you write stays here. A small model is often wrong."
      : "What you write goes to our server to be answered. We do not keep it. Answers can be wrong.";
    $("send").ariaLabel = running ? "Stop" : "Send";
    $("send").firstElementChild.firstElementChild.setAttribute("href", running ? "#i-stop" : "#i-send");
    // Away may be wrong or over: with a question written, trying again is free.
    $("send").disabled = !running && (!ready() || !$("text").value.trim() || (!local() && !navigator.onLine));
    drawLoader();
    if (now().sheet === "chats") drawChats();
  }
  addEventListener("online", () => { away = false; show(); });
  addEventListener("offline", show);

  function choose(id) {
    running?.stop();
    model = id;
    try { localStorage.setItem(CHOSEN, id); } catch { /* private window */ }
    if (local()) device.open(id); else device.close();
    draw();
    down();
  }

  // ---- the two sheets

  const pick = (name, text, id, close = true) => {
    const b = el("button", { type: "button", className: "pick", onclick: () => choose(id) }, el("b", { textContent: name }), el("small", { textContent: text }));
    if (id === model) b.ariaCurrent = "true";
    if (close) b.dataset.close = "";
    return b;
  };
  let can; // what this phone can run
  async function drawModels() {
    const list = $("model-list");
    const pro = pick(OFFERED.server.name, "On our server. Needs internet. The best answers.", "server");
    list.replaceChildren(pro, el("p", { className: "soft", role: "status", textContent: "Looking at what this phone can run" }));
    can = await able();
    if (now().sheet !== "models") return;
    list.replaceChildren(pro, ...can.flatMap(({ id, got, size }) => {
      const whole = got === size;
      const b = pick(OFFERED[id].name, `On this phone. ${whole ? "Downloaded" : "A download of"} ${whole ? `, ${megabytes(size)}` : `${megabytes(size)}, once`}. ${OFFERED[id].what}`.replace(" ,", ","), id);
      if (!got) return [b];
      const drop = button("Remove from this phone", async () => {
        if (drop.textContent !== "Remove it?") { drop.textContent = "Remove it?"; return; }
        drop.disabled = true;
        await device.remove(id).catch(() => {});
        if (model === id) choose("server");
        drawModels();
      }, "quiet");
      return [b, drop];
    }), el("p", { className: "soft", textContent: can.failed ? "Some models could not be looked up. Open this again with internet, and not in a private window. Langrad Tiny is in Teach." : can.length ? "Langrad Tiny is in Teach." : "This phone can run no other model here. Langrad Tiny is in Teach." }));
  }

  function drawChats() {
    $("chat-list").replaceChildren(...chats.length ? chats.map((c) => {
      const to = el("button", { type: "button", className: "pick", onclick: () => turnTo(c) }, el("b", { textContent: c.title }),
        el("small", { textContent: new Date(c.id).toLocaleDateString("en", { day: "numeric", month: "long" }) }));
      to.dataset.close = "";
      if (c.id === open?.id) to.ariaCurrent = "true";
      const drop = button("Delete", () => {
        if (drop.textContent === "Delete") { drop.textContent = "Sure?"; return; }
        chats = chats.filter((x) => x.id !== c.id);
        erase(c.id);
        if (c.id === open?.id) turnTo(null); else drawChats();
      }, "quiet");
      drop.ariaLabel = `Delete: ${c.title}`;
      return el("div", { className: "line" }, to, drop);
    }) : [el("p", { className: "soft", textContent: "No chats yet." })]);
    $("chat-note").textContent = stored ? "Your chats are kept on this phone only, encrypted." : "This browser does not keep chats. They end when you close it.";
  }
  function turnTo(c) {
    running?.stop();
    open = c;
    draw();
    down();
  }
  $("who").onclick = () => { go({ ...now(), sheet: "models" }); drawModels(); };
  $("old").onclick = () => { drawChats(); go({ ...now(), sheet: "chats" }); };
  for (const b of [$("new"), $("new-too")]) b.addEventListener("click", () => turnTo(null));
  $("own").onclick = () => go({ room: "teach" });

  // ---- asking

  async function server(question, turns, signal, more, priced) {
    let answer;
    try {
      answer = await fetch("../api/ask", {
        method: "POST", headers: { "content-type": "application/json" }, signal,
        body: JSON.stringify({ question, turns: turns.slice(-6).map(([q, a]) => [q, a]) }),
      });
    } catch (e) {
      if (e.name === "AbortError") throw e;
      away = true;
      throw new Error("No connection to the server. Try again.");
    }
    away = false;
    if (answer.status === 429) throw new Error((await answer.text()).startsWith("Today") ? "Today's answers of Langrad Pro are used up. Your own AI in Teach still works." : "You have used your free answers for today. Your own AI in Teach still works.");
    if (!answer.ok || !/^text\/plain/.test(answer.headers.get("content-type") ?? "")) // or a page that is not from our server
      throw new Error(/^text\/plain/.test(answer.headers.get("content-type") ?? "") ? (await answer.text()).slice(0, 300) : "The server did not answer. Try again in a minute.");
    if (answer.headers.get("x-market")) priced();
    try {
      for (const reader = answer.body.pipeThrough(new TextDecoderStream()).getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        more(value);
      }
    } catch (e) { throw e.name === "AbortError" ? e : new Error("The connection was lost before the answer was complete."); }
  }

  async function ask(question) {
    const from = model; // chosen now: a question for this phone never goes to the server
    if (running || !question || !ready()) return;
    if (!open?.turns.length) talk.replaceChildren();
    const here = open ??= { id: Date.now(), title: question.replace(/\s+/g, " ").slice(0, 60), turns: [] };
    talk.querySelector(".wrong")?.remove();
    const asked = mine(question);
    const r = reply();
    r.article.classList.add("live");
    talk.append(asked, r.article);
    down();
    const stop = new AbortController();
    running = { stop: () => stop.abort() };
    show();
    let text = "", wrong = "", priced = false, drawn = false;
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
    try {
      if (addressIn(question)?.secret) throw new Error("This looks like a private key. It was not sent anywhere. Never paste a private key into a website or an app.");
      if (barred(question)) throw new Error(BARRED);
      await (from === "server" ? server(question, here.turns, stop.signal, more, () => { priced = true; }) : device.ask(question, here.turns, stop.signal, more));
    } catch (e) { if (e.name !== "AbortError") wrong = e.message; }
    running = null;
    text = text.trim();
    r.write(text);
    r.article.classList.remove("live");
    if (text) {
      const turn = [question, text, from, priced];
      here.turns.push(turn);
      r.finish(turn);
      $("said").textContent = "The answer is complete.";
      const all = await put(here);
      stored = !!all;
      chats = all ?? [here, ...chats.filter((c) => c.id !== here.id)];
    }
    if (wrong || !text) {
      if (!text) r.article.remove();
      const note = el("p", { className: "wrong", role: "alert", textContent: wrong || "Stopped before an answer came." });
      if (open === here) talk.append(note);
      if (!text) { // nothing is lost: the question goes back into the field
        asked.remove();
        if (open === here && !here.turns.length) open = null;
        $("text").value ||= question;
        grow();
      }
    }
    show();
    if (near() || wrong) down();
  }

  const grow = () => { const t = $("text"); t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight + 2, 140)}px`; };
  $("text").oninput = () => { grow(); show(); };
  $("text").onkeydown = (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (!running) $("write").requestSubmit();
  };
  $("write").onsubmit = (e) => {
    e.preventDefault();
    if (running) return running.stop();
    const question = $("text").value.trim();
    if (!question || $("send").disabled) return;
    $("text").value = "";
    grow();
    ask(question);
  };

  // Also when another window changed them. The open one stays as it is here.
  const load = async () => {
    chats = await read();
    if (now().sheet === "chats") drawChats();
  };
  watch(load);
  load();
  let begun = false;
  draw();
  return {
    busy: () => !!running || device.at.state === "getting",
    shown(room) {
      if (room !== "chat") return;
      if (!begun && local()) device.open(model); // what was chosen last time
      begun = true;
      grow();
      show();
    },
  };
}
