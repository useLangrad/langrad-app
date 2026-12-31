// The owner's list of orders. The builder's wallet signs a short text to read
// it, and says in the contract that an order was delivered or is paid back.
import { BUILDER, CHAIN, ORDERS, WAIT, builderText } from "../order.js";
import { connect, deliver, done, link, look, refund, short, signText, toChain, wallets, withdraw } from "../wallet.js";

const $ = (s) => document.querySelector(s);
const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text ?? "" }, more);
const tell = (text, bad = false) => { $("#result").textContent = text; $("#result").classList.toggle("bad", bad); };
const reason = (e) => (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message ?? "") ? "You said no in the wallet. Nothing was sent." : (e?.message ?? "The wallet refused.").slice(0, 200));
/// Where the contract sends what was earned; it is fixed in the contract.
const TREASURY = "0x89C2a012392F09dBAF9cf03Eda5d17994D4214f9";
let wallet = null, pass = null, busy = false;

const send = async (what, go) => {
  if (busy) return;
  busy = true;
  try {
    await toChain(wallet.provider, CHAIN);
    tell(`${what}: say yes in your wallet.`);
    const hash = await go();
    tell("Waiting for the chain …");
    const went = await done(wallet.provider, hash);
    tell(went ? `${what}: done. ` : `${what}: the chain refused it. `, !went);
    $("#result").append(make("a", "See it on the chain", { href: link(hash), rel: "noopener", target: "_blank" }));
    await list();
  } catch (e) { tell(reason(e), true); }
  busy = false;
};

const card = (o) => {
  const at = make("div", "", { className: "card" }), { provider, account } = wallet, grad = o.pay === "grad";
  const head = make("p");
  // A rental of a graphics card (langrad.com/gpu) is handed over when its minutes are over.
  const lent = o.kind === "gpu";
  head.append(make("b", o.name), ` · ${lent ? `graphics card, ${o.model}, ${o.minutes} minutes` : `${o.type}, ${o.size}`}, paid in ${grad ? "GRAD" : "ETH"} by ${short(o.wallet)}`);
  at.append(head, make("p", `Work: ${o.work.step}${o.work.why ? ` (${o.work.why})` : ""}. On the chain: ${o.state}.${o.state === "paid" ? ` Hand it over before ${new Date((o.paidAt + WAIT) * 1000).toLocaleString("en-GB")}.` : ""}`, { className: "note" }));
  const button = (text, go) => at.append(make("button", text, { type: "button", onclick: () => send(text, go) }), " ");
  if (lent && o.work.short) at.append(make("p", "This rental ended before its time. Consider paying it back.", { className: "note" }));
  if (o.state === "paid" && o.work.step === "ready") button("Delivered", () => deliver(provider, account, ORDERS, o));
  if (o.state === "paid" && lent && o.work.step === "over" && o.work.proof) button("Delivered", () => deliver(provider, account, ORDERS, { ...o, work: { file: { sha256: o.work.proof } } }));
  if (o.state === "paid") button("Pay back", () => refund(provider, account, ORDERS, o));
  if (o.state === "refunded") button("Send the money to the customer", () => withdraw(provider, account, ORDERS, o.wallet, grad));
  at.append(make("small", `Order ${o.id}`));
  return at;
};

const list = async () => {
  const r = await fetch("/api/own-model/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pass }) });
  const said = await r.json();
  if (!r.ok) return tell(said.why ?? "The server refused this.", true);
  $("#orders").replaceChildren(...said.orders.map(card));
  for (const [name, grad] of [["ETH", false], ["GRAD", true]])
    if (said.orders.some((o) => o.state === "delivered" && (o.pay === "grad") === grad))
      $("#orders").append(make("button", `Send the earned ${name} to the treasury`, { type: "button", onclick: () => send(`Earned ${name}`, () => withdraw(wallet.provider, wallet.account, ORDERS, TREASURY, grad)) }));
  if (!said.orders.length) $("#orders").append(make("p", "No paid orders.", { className: "note" }));
};

const open = async (w) => {
  try {
    const account = await connect(w.provider);
    if (account.toLowerCase() !== BUILDER.toLowerCase()) return tell(`This is ${short(account)}. Choose the account ${short(BUILDER)} in your wallet.`, true);
    const until = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    tell("Sign the short text in your wallet. It moves nothing.");
    pass = { wallet: account.toLowerCase(), until, signature: await signText(w.provider, account, builderText(account, until)) };
    wallet = { provider: w.provider, account };
    $("#wallets").replaceChildren();
    tell("");
    await list();
  } catch (e) { tell(reason(e), true); }
};

look(() => $("#wallets").replaceChildren(...[...wallets.values()].map((w) => make("button", w.name, { type: "button", onclick: () => open(w) }))));
