// The form on langrad.com/own-model. It shows what order.js offers, asks the
// server to check the order and to name the price, and lets a wallet pay it.
import { GROUPS, LANGUAGES, OPEN, PRICES_FINAL, SIZES, STYLES, WAIT, check, eth, findText, type } from "./order.js";
import { connect, done, link, look, payEth, payGrad, short, signText, toChain, wallets } from "./wallet.js";

const $ = (s) => document.querySelector(s);
const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text ?? "" }, more);
const form = $("#order"), list = $("#types"), find = $("#find"), group = $("#group");
const total = GROUPS.reduce((n, g) => n + g.types.length, 0);
const grad = SIZES.every((s) => Number.isSafeInteger(s.grad) && s.grad > 0);
let chosen = "";
/// The connected wallet: its name, the way to ask it, and the account.
let wallet = null;
let busy = false;

$("#closed").hidden = OPEN;
for (const g of GROUPS) group.append(make("option", `${g.name} (${g.types.length})`, { value: g.id }));
for (const [id, name, about] of STYLES) $("#style").append(make("option", `${name}: ${about}`, { value: id }));
for (const [id, name] of LANGUAGES) $("#language").append(make("option", name, { value: id }));

/// One choice with a round of text, as a radio button that fills its card.
const pick = (field, value, lines) => {
  const card = make("label", "", { className: "pick" });
  card.append(make("input", "", { type: "radio", name: field, value }), ...lines);
  return card;
};
const tokens = (n) => n.toLocaleString("en-US");
for (const s of SIZES)
  $("#sizes").append(pick("size", s.id, [make("b", s.name), make("small", s.about), make("span", grad ? `${eth(s.price)} ETH or ${tokens(s.grad)} GRAD` : `${eth(s.price)} ETH`, { className: "cost" })]));
form.elements.size.value = "medium";
$("#pays").append(
  pick("pay", "eth", [make("b", "ETH"), make("small", "On Robinhood Chain.")]),
  pick("pay", "grad", [make("b", "GRAD"), make("small", grad ? "The token of Langrad, on Robinhood Chain." : "The price in GRAD is not set yet.")]),
);
form.elements.pay.value = "eth";
form.elements.pay[1].disabled = !grad;

/// The kinds that fit the search and the field. The chosen one stays chosen.
const show = () => {
  const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
  const cards = [];
  for (const g of GROUPS) {
    if (group.value && group.value !== g.id) continue;
    for (const [id, name, about] of g.types) {
      const all = `${name} ${about} ${g.name}`.toLowerCase();
      if (!words.every((w) => all.includes(w))) continue;
      const card = pick("type", id, [make("em", g.name), make("b", name), make("small", about)]);
      card.firstChild.checked = id === chosen;
      cards.push(card);
    }
  }
  list.replaceChildren(...cards);
  $("#count").textContent = cards.length === total ? `${total} kinds of models. Choose one.` : cards.length ? `${cards.length} of ${total} kinds.` : "Nothing fits. Try another word, or all fields.";
};

/// What the chosen size costs, in the words of the chosen way to pay.
const cost = () => {
  const size = SIZES.find((s) => s.id === form.elements.size.value);
  return form.elements.pay.value === "grad" ? `${tokens(size.grad)} GRAD` : `${eth(size.price)} ETH`;
};

/// The line above the price, the price itself, and what the button does next.
const sum = () => {
  const kind = type(chosen), size = SIZES.find((s) => s.id === form.elements.size.value);
  $("#warning").hidden = !kind?.warning;
  $("#warning").textContent = kind?.warning ?? "";
  $("#summary").textContent = kind ? `${kind.name}, ${size.name.toLowerCase()}${form.elements.name.value.trim() ? `, called ${form.elements.name.value.trim().toLowerCase()}` : ""}.` : "Choose a kind of model to see its price.";
  $("#price").textContent = kind ? cost() : "–";
  $("#final").textContent = kind && !PRICES_FINAL ? "This price is not final." : "";
  $("#left").textContent = `${form.elements.purpose.value.length} of 400.`;
  $("#go").textContent = !OPEN ? "Check my order" : wallet ? `Pay ${cost()}` : "Check my order and connect a wallet";
};

const filled = () => ({
  type: chosen,
  name: form.elements.name.value,
  style: form.elements.style.value,
  size: form.elements.size.value,
  language: form.elements.language.value,
  purpose: form.elements.purpose.value,
});

/// Shows what is wrong below its field, or clears all such lines.
const complain = (field, why) => {
  for (const p of document.querySelectorAll(".wrong")) {
    p.hidden = p.dataset.for !== field;
    p.textContent = p.hidden ? "" : why;
  }
  if (!field) return;
  const at = field === "type" ? find : form.elements[field];
  (at instanceof RadioNodeList ? at[0] : at)?.focus();
  document.querySelector(`.wrong[data-for="${field}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
};

const tell = (text, bad = false) => { $("#result").textContent = text; $("#result").classList.toggle("bad", bad); };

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
        tell(`Connected. Press “Pay ${cost()}” when the order is as you want it.`);
      } catch (e) { tell(reason(e), true); }
      offer(); sum();
    },
  })));
};

// ---- The orders started in this browser

const mine = () => { try { return JSON.parse(localStorage.orders ?? "[]").filter((o) => o?.id && o?.wallet); } catch { return []; } };
const remember = (o) => { try { localStorage.orders = JSON.stringify([o, ...mine().filter((x) => x.id !== o.id)].slice(0, 100)); } catch {} };
const day = (seconds) => new Date(seconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const STEPS = {
  queued: "Step 1 of 4: a larger model writes the examples.",
  waiting: "Step 2 of 4: the examples are written. Waiting for a graphics card.",
  starting: "Step 2 of 4: a graphics card is starting.",
  training: "Step 3 of 4: your model is learning.",
  testing: "Step 3 of 4: your model is being tested.",
  sending: "Step 4 of 4: your model is being saved for you.",
};

/// The results of the test and the button that downloads the model.
const ready = (o, { report: r, file }) => {
  const facts = make("ul");
  facts.append(
    make("li", `Its own task: ${r.good} of ${r.tested} test questions answered well. The same model untrained: ${r.untrained} of ${r.tested}.`),
    make("li", r.trained ? `Trained on ${r.examples} written examples.` : "Training did not make it better, so this is the open model with instructions for your task."));
  if (r.general) facts.append(make("li", `General questions: ${r.general.before} of ${r.general.total} right before training, ${r.general.after} after.`));
  facts.append(make("li", "How to start it is in README.txt inside the download."));
  // A form, so that the key of the order is in no address.
  const get = make("form", "", { method: "post", action: "/api/own-model/file" });
  get.append(make("input", "", { type: "hidden", name: "id", value: o.id }), make("input", "", { type: "hidden", name: "key", value: o.key }),
    make("button", `Download (${file.size >= 1e9 ? `${(file.size / 1e9).toFixed(1)} GB` : `${Math.round(file.size / 1e6)} MB`})`));
  return [facts, get];
};

/// A small conversation with the model of a paid order, answered by a server.
const talk = (o, used) => {
  const most = SIZES.find((s) => s.id === o.size)?.online ?? 0, turns = [];
  const box = make("details", "", { className: "talk", open: talks.has(o.id) });
  const log = make("div", "", { className: "log" }), left = make("p", `${Math.max(0, most - used)} of ${most} online answers left.`, { className: "note" });
  const ask = make("form"), field = make("textarea", "", { rows: 2, maxLength: 2000, required: true, ariaLabel: "Your question" }), send = make("button", "Ask");
  ask.append(field, send);
  ask.addEventListener("submit", async (e) => {
    e.preventDefault();
    const question = field.value.trim();
    if (!question || send.disabled) return;
    send.disabled = true;
    talks.add(o.id);
    const at = make("p", "…");
    log.append(make("p", question, { className: "asked" }), at);
    try {
      const r = await fetch("/api/own-model/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, key: o.key, question, turns }) });
      const said = await r.json();
      at.textContent = r.ok ? said.answer : (said.why ?? "The server refused this.");
      if (r.ok) { turns.push([question, said.answer]); field.value = ""; left.textContent = `${said.left} of ${most} online answers left.`; }
    } catch { at.textContent = "The server could not be reached."; }
    send.disabled = false;
  });
  box.append(make("summary", "Use it online now"), make("p", "These answers come from DeepSeek V3.2, an open model on a server, with the instructions of your order. The file you download is a different, smaller model that runs on your own computer.", { className: "note" }), log, ask, left);
  return box;
};
/// Orders whose conversation is in use: the list is not drawn again under it.
const talks = new Set();

/// What the server and the chain say about one order, as a line for a person.
const line = (said) => {
  if (said.state === "delivered" && said.work?.step !== "ready") return "Delivered. Questions go to support@langrad.com.";
  if (said.state === "refunded") return "Paid back. The money can be taken out of the contract to your wallet.";
  if (said.state === "paid" && !said.enough) return "A payment arrived, but not the full price. Write to support@langrad.com.";
  if (said.work?.step === "ready") return `Ready. You can download it until ${day(said.work.file.until)}.`;
  if (said.state === "paid" && said.work?.step === "failed") return "We could not build a model that passes its test. You get your money back.";
  if (said.state === "paid") return `Paid. ${STEPS[said.work?.step] ?? "Building starts within a few minutes."} If it is not delivered by ${day(said.paidAt + WAIT)}, anybody can send the money back to you.`;
  return said.order.expiry * 1000 < Date.now() ? "Not paid. The time for this price is over; start a new order." : "Not paid yet.";
};

const showMine = async () => {
  const all = mine();
  const cards = all.map((o) => {
    const card = make("div", "", { className: "card" });
    card.append(make("p", "", {}), make("p", "Asking …", { className: "note" }), make("small", `Order ${o.id}`));
    card.firstChild.append(make("b", o.name), ` · ${o.size}, ${o.price}`);
    return card;
  });
  $("#orders").replaceChildren(...cards);
  let wait = false;
  await Promise.all(all.map(async (o, n) => {
    const at = cards[n].children[1];
    try {
      const r = await fetch("/api/own-model/state", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, wallet: o.wallet, key: o.key }) });
      const said = await r.json();
      at.textContent = r.ok ? line(said) : (said.why ?? "This order could not be read.");
      if (r.ok && said.enough && ["paid", "delivered"].includes(said.state)) at.after(talk(o, said.used ?? 0));
      if (r.ok && said.work?.step === "ready" && said.state !== "refunded") at.after(...ready(o, said.work));
      else if (said.state === "paid" && said.work?.step !== "failed") wait = true;
    } catch { at.textContent = "The server could not be reached."; }
  }));
  // While something is being built, the list looks again by itself.
  clearTimeout(showMine.next);
  if (wait && !talks.size) showMine.next = setTimeout(() => (document.hidden ? addEventListener("visibilitychange", showMine, { once: true }) : showMine()), 30_000);
};

/// Finds the orders of a wallet again: the wallet signs a short text.
const again = async (w) => {
  const tell = (text) => { $("#again-say").textContent = text; };
  tell(`Open ${w.name} and allow this page, then sign the short text. It moves nothing.`);
  try {
    const account = await connect(w.provider);
    const until = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const signature = await signText(w.provider, account, findText(account, until));
    const r = await fetch("/api/own-model/mine", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pass: { wallet: account.toLowerCase(), until, signature } }) });
    const said = await r.json();
    if (!r.ok) return tell(said.why ?? "The server refused this.");
    for (const o of [...said.orders].reverse()) if (o.key && o.kind !== "gpu") // rentals of a graphics card are on langrad.com/gpu
      remember({ id: o.id, key: o.key, wallet: o.wallet, name: o.name, size: o.size, price: o.pay === "grad" ? `${tokens(Number(BigInt(o.amount) / 10n ** 18n))} GRAD` : `${eth(Number(BigInt(o.amount) / 10n ** 12n))} ETH` });
    tell(said.orders.length ? `Found ${said.orders.length}.` : "This wallet has no orders.");
    $("#again-wallets").replaceChildren();
    showMine();
  } catch (e) { tell(reason(e).replace("Nothing was paid.", "")); }
};
$("#again").addEventListener("click", () => {
  $("#again-say").textContent = wallets.size ? "Choose the wallet that paid." : "No wallet was found in this browser.";
  $("#again-wallets").replaceChildren(...[...wallets.values()].map((w) => make("button", w.name, { type: "button", onclick: () => again(w) })));
});

// ---- Checking and paying

/// Asks the server to check the order. Returns what it said, or nothing
/// after it told the person what is wrong.
const checked = async (path, body) => {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const said = await r.json();
  if (said.wrong) { complain(said.wrong, said.why); tell(""); return; }
  if (!r.ok) { tell(said.why ?? "The server refused this. Try again later.", true); return; }
  return said;
};

const pay = async (order) => {
  const how = form.elements.pay.value;
  tell("Saving your order …");
  const made = await checked("/api/own-model/order", { ...order, wallet: wallet.account, pay: how });
  if (!made) return;
  remember({ id: made.id, key: made.key, wallet: wallet.account, name: order.name, size: order.size, price: cost() });
  showMine();
  tell("Changing your wallet to Robinhood Chain …");
  await toChain(wallet.provider, made.chain);
  const hash = await (how === "grad" ? payGrad : payEth)(wallet.provider, wallet.account, made, (text) => tell(text));
  tell("Sent. Waiting for the chain …");
  const went = await done(wallet.provider, hash);
  const seen = make("a", "See the payment on the chain", { href: link(hash), rel: "noopener", target: "_blank" });
  tell(went ? "Paid. Your order is below, under “Your orders”. " : "The chain refused the payment. Nothing was paid. ", !went);
  $("#result").append(seen);
  showMine();
};

find.addEventListener("input", show);
group.addEventListener("change", show);
list.addEventListener("change", (e) => { chosen = e.target.value; complain(); sum(); });
form.addEventListener("input", () => { if (!busy) tell(""); sum(); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  const own = check(filled());
  complain(own.wrong, own.why);
  if (own.wrong) return tell("");
  busy = $("#go").disabled = true;
  tell("Checking …");
  try {
    if (OPEN && wallet) await pay(own.order);
    else {
      const said = await checked("/api/own-model/check", own.order);
      if (said) {
        const price = `${said.price.eth} ETH${said.price.final ? "" : " (not final)"}`;
        if (!said.open) tell(`Your order is valid and would cost ${price}. Orders are not open yet, so nothing was ordered, saved or paid.`);
        else {
          $("#wallet").hidden = false;
          offer();
          tell(`Your order is valid and costs ${cost()}. Connect a wallet above to pay it.`);
        }
      }
    }
  } catch (e) {
    tell(e instanceof TypeError ? "The server could not be reached. Nothing was paid. Try again in a minute." : reason(e), true);
  }
  busy = $("#go").disabled = false;
});

look(() => { if (!$("#wallet").hidden) offer(); });
show();
sum();
showMine();
