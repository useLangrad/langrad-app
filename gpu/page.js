// The page langrad.com/gpu. It shows what rent.js offers, asks the server to
// check the rental and to name the price, lets a wallet pay it with GRAD, and
// passes questions to the model on the rented card.
import { WAIT, findText } from "../own-model/order.js";
import { connect, done, link, look, payGrad, short, signText, toChain, wallets } from "../own-model/wallet.js";
import { EXAMPLES, INSTRUCTIONS, MODELS, OPEN, PRICES_FINAL, QUESTIONS, STEPS, TIMES, check, examples, parse, taught } from "./rent.js";

const $ = (s) => document.querySelector(s);
const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text ?? "" }, more);
const form = $("#rent");
const tokens = (n) => n.toLocaleString("en-US");
/// The connected wallet: its name, the way to ask it, and the account.
let wallet = null;
let busy = false;
/// The examples of the chosen file, or the reason why it cannot be used.
let given = { examples: [] };

$("#closed").hidden = OPEN;
const NOTE = $("#file-note").textContent;

/// One choice with a round of text, as a radio button that fills its card.
const pick = (field, value, lines) => {
  const card = make("label", "", { className: "pick" });
  card.append(make("input", "", { type: "radio", name: field, value }), ...lines);
  return card;
};
for (const m of MODELS) $("#models").append(pick("model", m.id, [make("b", m.name), make("small", m.about)]));
for (const t of TIMES) $("#times").append(pick("minutes", String(t.minutes), [make("b", `${t.minutes} minutes`), make("span", `${tokens(t.grad)} GRAD`, { className: "cost" })]));
form.elements.model.value = MODELS[0].id;
form.elements.minutes.value = String(TIMES[0].minutes);

const time = () => TIMES.find((t) => t.minutes === Number(form.elements.minutes.value));
const cost = () => `${tokens(time().grad)} GRAD`;

/// The line above the price, the price itself, and what the button does next.
const sum = () => {
  const model = MODELS.find((m) => m.id === form.elements.model.value), n = given.examples?.length ?? 0;
  $("#summary").textContent = `${model.name} for ${time().minutes} minutes, ${n ? `taught ${n} example${n === 1 ? "" : "s"} of yours` : "used as it is"}.`;
  // Examples are only for a model that can learn them.
  const can = taught(model.id);
  if ($("#file").disabled === can) {
    $("#file").disabled = !can;
    if (!can) { $("#file").value = ""; given = { examples: [] }; complain(); }
    $("#file-note").textContent = can ? NOTE : `${model.name} cannot be taught here: you use it as it is. Choose a Qwen3 model to teach your examples.`;
    return sum();
  }
  $("#price").textContent = cost();
  $("#final").textContent = PRICES_FINAL ? "" : "This price is not final.";
  $("#left").textContent = `${form.elements.instructions.value.length} of ${INSTRUCTIONS}.`;
  $("#go").textContent = !OPEN ? "Check my rental" : wallet ? `Pay ${cost()}` : "Check my rental and connect a wallet";
};

const filled = () => ({
  name: form.elements.name.value,
  model: form.elements.model.value,
  minutes: Number(form.elements.minutes.value),
  instructions: form.elements.instructions.value,
  examples: given.examples,
});

/// Shows what is wrong below its field, or clears all such lines.
const complain = (field, why) => {
  for (const p of document.querySelectorAll(".wrong")) {
    p.hidden = p.dataset.for !== field;
    p.textContent = p.hidden ? "" : why;
  }
  if (!field) return;
  const at = field === "examples" ? $("#file") : form.elements[field];
  (at instanceof RadioNodeList ? at[0] : at)?.focus();
  document.querySelector(`.wrong[data-for="${field}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
};

const tell = (text, bad = false) => { $("#result").textContent = text; $("#result").classList.toggle("bad", bad); };

/// Reads the chosen file in this browser. It is sent only with the rental.
$("#file").addEventListener("change", async () => {
  const chosen = $("#file").files[0];
  given = { examples: [] };
  if (chosen) {
    if (chosen.size > EXAMPLES.bytes * 2) given = { why: "This file is too large." };
    else {
      const raw = parse(await chosen.text());
      given = raw ? examples(raw) : { why: "This file could not be read. It needs questions with answers, as .jsonl, .json or .csv with the columns question and answer." };
    }
  }
  complain(given.why ? "examples" : undefined, given.why);
  $("#file-note").textContent = given.why ? "" : chosen ? `${given.examples.length} example${given.examples.length === 1 ? "" : "s"} read from ${chosen.name}. Empty and repeated ones were left out.` : NOTE;
  sum();
});

/// What a wallet said when it refused, in words for a person.
const reason = (e) => {
  if (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message ?? "")) return "You said no in the wallet. Nothing was paid.";
  if (e?.code === -32002) return "The wallet is already asking you something. Open it and answer there.";
  return (e?.message ?? "The wallet refused.").slice(0, 200);
};

/// The wallets of this browser as buttons, or the connected one.
const offer = () => {
  if (wallet) {
    $("#wallet-note").textContent = `Connected: ${wallet.name}, ${short(wallet.account)}.`;
    return $("#wallets").replaceChildren(make("button", "Use another wallet", { type: "button", onclick: () => { wallet = null; offer(); sum(); } }));
  }
  $("#wallet-note").textContent = wallets.size
    ? "Choose the wallet you pay with. It will ask you before it shows this page your address."
    : "No wallet was found in this browser. Install one, or open this page in the browser of your wallet app, and load the page again.";
  $("#wallets").replaceChildren(...[...wallets.values()].map((w) => make("button", w.name, {
    type: "button",
    onclick: async () => {
      tell(`Open ${w.name} and allow this page.`);
      try {
        wallet = { name: w.name, provider: w.provider, account: await connect(w.provider) };
        w.provider.on?.("accountsChanged", ([next]) => { if (wallet?.provider === w.provider) { wallet = next ? { ...wallet, account: next } : null; offer(); sum(); } });
        tell(`Connected. Press “Pay ${cost()}” when the rental is as you want it.`);
      } catch (e) { tell(reason(e), true); }
      offer(); sum();
    },
  })));
};

// ---- The rentals started in this browser

const mine = () => { try { return JSON.parse(localStorage.rentals ?? "[]").filter((o) => o?.id && o?.key); } catch { return []; } };
const remember = (o) => { try { localStorage.rentals = JSON.stringify([o, ...mine().filter((x) => x.id !== o.id)].slice(0, 100)); } catch {} };
const day = (seconds) => new Date(seconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const post = (path, body) => fetch(`/api/gpu/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/// Rentals whose conversation is in use: the list is not drawn again under it.
const talks = new Map();
/// Clocks that count down, each with the moment its rental ends on this computer.
let clocks = [];
setInterval(() => {
  for (const c of clocks) {
    if (c.since) { c.at.textContent = clock(Math.max(0, Math.round((Date.now() - c.since) / 1000))); continue; }
    const left = Math.max(0, Math.round((c.ends - Date.now()) / 1000));
    c.at.textContent = left ? `${clock(left)} left` : "The minutes are over.";
    if (!left && !c.over) { c.over = true; setTimeout(showMine, 3000); }
  }
}, 1000);

/// A conversation with the model on the rented card. The card fetches each
/// question from the server, so the answer is asked for until it is there.
const talk = (o) => {
  const had = talks.get(o.id);
  if (had) return had;
  const turns = [], box = make("div", "", { className: "talk" });
  const log = make("div", "", { className: "log" });
  const ask = make("form"), field = make("textarea", "", { rows: 2, maxLength: 2000, required: true, ariaLabel: "Your question" }), send = make("button", "Ask");
  ask.append(field, send);
  ask.addEventListener("submit", async (e) => {
    e.preventDefault();
    const question = field.value.trim();
    if (!question || send.disabled) return;
    send.disabled = true;
    const at = make("p", "…");
    log.append(make("p", question, { className: "asked" }), at);
    try {
      const r = await post("ask", { id: o.id, key: o.key, question, turns }), said = await r.json();
      if (!r.ok) at.textContent = said.why ?? "The server refused this.";
      else {
        field.value = "";
        let answer = null;
        for (let n = 0; n < 130 && answer === null; n++) {
          await new Promise((go) => setTimeout(go, 1500));
          answer = (await (await post("answer", { id: o.id, key: o.key, n: said.n })).json()).answer ?? null;
        }
        at.textContent = answer ?? "No answer came. Ask again.";
        if (answer) turns.push([question, answer]);
      }
    } catch { at.textContent = "The server could not be reached."; }
    send.disabled = false;
  });
  box.append(make("p", `Ask the model on your card. It answers one question at a time, up to ${QUESTIONS} in a rental.`, { className: "note" }), log, ask);
  talks.set(o.id, box);
  return box;
};

/// What the model learned, and the button that downloads it.
const facts = (o, work) => {
  const r = work.report, out = [];
  if (r) {
    const list = make("ul");
    if (r.trained) list.append(make("li", `It learned ${r.examples} example${r.examples === 1 ? "" : "s"} of yours.`));
    if (work.card && !(r.trained && r.device && r.device !== "CPU")) list.append(make("li", `Your rented graphics card: ${work.card}.`));
    if (r.trained && r.device) list.append(make("li", r.device === "CPU" ? "It was taught on the processor of the rented machine, not on its graphics card." : `It was taught on the rented graphics card (${r.device}).`));
    else list.append(make("li", r.why || "It was not taught: this is the open model as it is."));
    if (r.general) list.append(make("li", `General questions: ${r.general.before} of ${r.general.total} right before teaching, ${r.general.after} after.`));
    out.push(list);
  }
  if (work.file) {
    // A form, so that the key of the rental is in no address.
    const get = make("form", "", { method: "post", action: "/api/gpu/file" }), size = work.file.size;
    get.append(make("input", "", { type: "hidden", name: "id", value: o.id }), make("input", "", { type: "hidden", name: "key", value: o.key }),
      make("button", `Download the taught model (${size >= 1e9 ? `${(size / 1e9).toFixed(1)} GB` : `${Math.round(size / 1e6)} MB`})`));
    out.push(get, make("p", `It can be downloaded until ${day(work.file.until)}. How to start it is in README.txt inside.`, { className: "note" }));
  } else if (r?.trained && work.step === "open") out.push(make("p", "The taught model is being saved for you to download.", { className: "note" }));
  return out;
};

/// The way of a paid rental to its open card, with the stage it is at now.
/// Nobody knows how far teaching is, so this shows that it runs and for how
/// long, and never a made-up percentage.
const STAGES = [
  ["Payment arrived", ""],
  ["Graphics card starting", "It installs Langrad and fetches the model. This takes some minutes and is not counted."],
  ["", "This runs on the rented graphics card, not on your computer. You can close this page and come back."],
  ["Ready for your questions", ""],
];
const progress = (o, said, found) => {
  const step = said.work?.step, now = ["training", "loading"].includes(step) ? 2 : 1;
  const box = make("div", "", { className: "progress" }), track = make("ol");
  box.setAttribute("role", "status");
  STAGES.forEach(([name, about], n) => {
    const li = make("li", "", { className: n < now ? "done" : n === now ? "now" : "" }), words = make("span");
    const title = n === 2 ? (said.order?.examples ? `Learning your ${said.order.examples} example${said.order.examples === 1 ? "" : "s"}` : "Loading the model onto the card") : name;
    words.append(make("b", n === 1 && n <= now && said.work?.card ? `${n < now ? "Graphics card" : title}: ${said.work.card}` : title));
    if (n === now) {
      const ran = make("em", "0:00");
      // The clock of the server says when this stage began.
      found.push({ at: ran, since: Date.now() - Math.max(0, said.now - (said.work?.at ?? said.now)) });
      words.append(ran, make("small", about));
    }
    li.append(make("i"), words);
    track.append(li);
  });
  // Drawn again every few seconds: the movement goes on where it was.
  const bar = make("div", "", { className: "bar" }), run = make("i");
  run.style.animationDelay = `-${Date.now() % 1800}ms`;
  bar.append(run);
  box.append(track, bar);
  return box;
};

/// What the server and the chain say about one rental, as a line for a person.
const line = (said, open) => {
  const work = said.work;
  if (said.state === "refunded") return "Paid back. The GRAD can be taken out of the contract to your wallet.";
  if (said.state === "paid" && !said.enough) return "A payment arrived, but not the full price. Write to support@langrad.com.";
  if (said.state === "none") return said.order.expiry * 1000 < Date.now() ? "Not paid. The time for this price is over; start a new rental." : "Not paid yet.";
  if (open) return `Your card is ready${work.card ? `: ${work.card}` : ""}. The model is on it.`;
  if (work?.step === "over" || work?.step === "open") return work.short ? "This rental ended before its time. Write to support@langrad.com; you can get GRAD back." : "The minutes of this rental are over. The card was ended.";
  if (work?.step === "failed") return "We could not get a card ready for you. You get your GRAD back.";
  return `Paid. ${STEPS[work?.step] ?? "A graphics card is rented within a few minutes."} If nothing happens by ${day(said.paidAt + WAIT)}, anybody can send the GRAD back to you.`;
};

const showMine = async () => {
  const all = mine(), found = [];
  const cards = await Promise.all(all.map(async (o) => {
    const card = make("div", "", { className: "card" }), head = make("p"), at = make("p", "Asking …", { className: "note" });
    head.append(make("b", o.name), ` · ${o.model}, ${o.minutes} minutes, ${o.price}`);
    card.append(head, at);
    try {
      const r = await post("state", { id: o.id, key: o.key }), said = await r.json();
      if (!r.ok) at.textContent = said.why ?? "This rental could not be read.";
      else {
        // The clock of the server decides; this computer only counts down.
        const left = said.work?.ends ? said.work.ends - said.now : 0, open = said.work?.step === "open" && left > 0 && said.state !== "refunded";
        at.textContent = line(said, open);
        if (open) {
          const shown = make("p", "", { className: "clock" });
          found.push({ at: shown, ends: Date.now() + left });
          card.append(shown, ...facts(o, said.work), talk(o));
        } else {
          talks.delete(o.id);
          if (said.work && said.state !== "refunded") card.append(...facts(o, said.work));
          if (said.state === "paid" && said.enough && (!said.work || ["queued", "waiting", "starting", "training", "loading"].includes(said.work.step))) card.append(progress(o, said, found));
          if (said.work?.opened && left > 0 && ["training", "loading"].includes(said.work.step)) { const shown = make("p", "", { className: "clock" }); found.push({ at: shown, ends: Date.now() + left }); card.append(shown); }
        }
        card.waits = said.state === "paid" && said.enough && !["over", "failed"].includes(said.work?.step) && !(said.work?.step === "open" && left <= 0 && said.work.file);
      }
    } catch { at.textContent = "The server could not be reached."; }
    card.append(make("small", `Rental ${o.id}`));
    return card;
  }));
  clocks = found;
  $("#orders").replaceChildren(...cards);
  // While something is going on, the list looks again by itself.
  clearTimeout(showMine.next);
  if (cards.some((c) => c.waits)) showMine.next = setTimeout(again_, 15_000);
};

/// Looks again, but not under somebody who is writing a question.
const again_ = () => {
  if (document.hidden) return addEventListener("visibilitychange", showMine, { once: true });
  if ($("#orders").contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") return (showMine.next = setTimeout(again_, 5000));
  showMine();
};

/// Finds the rentals of a wallet again: the wallet signs a short text.
const again = async (w) => {
  const say = (text) => { $("#again-say").textContent = text; };
  say(`Open ${w.name} and allow this page, then sign the short text. It moves nothing.`);
  try {
    const account = await connect(w.provider);
    const until = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const signature = await signText(w.provider, account, findText(account, until));
    const r = await fetch("/api/own-model/mine", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pass: { wallet: account.toLowerCase(), until, signature } }) });
    const said = await r.json();
    if (!r.ok) return say(said.why ?? "The server refused this.");
    const rentals = said.orders.filter((o) => o.kind === "gpu" && o.key);
    for (const o of [...rentals].reverse())
      remember({ id: o.id, key: o.key, name: o.name, model: o.model, minutes: o.minutes, price: `${tokens(Number(BigInt(o.amount) / 10n ** 18n))} GRAD` });
    say(rentals.length ? `Found ${rentals.length}.` : "This wallet has no rentals.");
    $("#again-wallets").replaceChildren();
    showMine();
  } catch (e) { say(reason(e).replace("Nothing was paid.", "")); }
};
$("#again").addEventListener("click", () => {
  $("#again-say").textContent = wallets.size ? "Choose the wallet that paid." : "No wallet was found in this browser.";
  $("#again-wallets").replaceChildren(...[...wallets.values()].map((w) => make("button", w.name, { type: "button", onclick: () => again(w) })));
});

// ---- Checking and paying

/// Asks the server to check the rental. Returns what it said, or nothing
/// after it told the person what is wrong.
const checked = async (path, body) => {
  const r = await post(path, body), said = await r.json();
  if (said.wrong) { complain(said.wrong, said.why); tell(""); return; }
  if (!r.ok) { tell(said.why ?? "The server refused this. Try again later.", true); return; }
  return said;
};

const pay = async (order) => {
  tell("Saving your rental …");
  const made = await checked("order", { ...order, wallet: wallet.account });
  if (!made) return;
  remember({ id: made.id, key: made.key, name: order.name, model: order.model, minutes: order.minutes, price: cost() });
  showMine();
  tell("Changing your wallet to Robinhood Chain …");
  await toChain(wallet.provider, made.chain);
  const hash = await payGrad(wallet.provider, wallet.account, made, (text) => tell(text));
  tell("Sent. Waiting for the chain …");
  const went = await done(wallet.provider, hash);
  const seen = make("a", "See the payment on the chain", { href: link(hash), rel: "noopener", target: "_blank" });
  tell(went ? "Paid. Your rental is below, under “Your rentals”. A card is rented now. " : "The chain refused the payment. Nothing was paid. ", !went);
  $("#result").append(seen);
  showMine();
};

form.addEventListener("input", () => { if (!busy) tell(""); sum(); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  if (given.why) return complain("examples", given.why);
  const own = check(filled());
  complain(own.wrong, own.why);
  if (own.wrong) return tell("");
  busy = $("#go").disabled = true;
  tell("Checking …");
  try {
    if (OPEN && wallet) await pay(own.order);
    else {
      const said = await checked("check", own.order);
      if (said) {
        const price = `${tokens(said.price.grad)} GRAD${said.price.final ? "" : " (not final)"}`;
        if (!said.open) tell(`Your rental is valid and would cost ${price}. Renting is not open yet, so nothing was rented, saved or paid.`);
        else {
          $("#wallet").hidden = false;
          offer();
          tell(`Your rental is valid and costs ${price}. Connect a wallet above to pay it.`);
        }
      }
    }
  } catch (e) {
    tell(e instanceof TypeError ? "The server could not be reached. Nothing was paid. Try again in a minute." : reason(e), true);
  }
  busy = $("#go").disabled = false;
});

look(() => { if (!$("#wallet").hidden) offer(); });
sum();
showMine();
