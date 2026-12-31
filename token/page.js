// The wallet part of langrad.com/token: a holder signs a pass that this
// browser keeps, and can pay for extra answers by burning GRAD. No key is ever
// seen here; the wallet shows every signature and payment and asks the person.
import { CHAIN, LEVEL, PACK, REASON, TOKEN, VAULT, passText, untilFrom } from "./pass.js";
import { connect, done, link, look, short, toChain, wallets } from "../own-model/wallet.js";

const $ = (s) => document.querySelector(s);
const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text ?? "" }, more);
const many = (n) => Math.round(n).toLocaleString("en-US");
const say = (at, text, bad = false) => { $(at).textContent = text; $(at).classList.toggle("bad", bad); };

const kept = () => {
  try {
    const pass = JSON.parse(localStorage.getItem("langrad-pass"));
    return pass?.wallet && pass.until >= new Date().toISOString().slice(0, 10) ? pass : null;
  } catch { return null; }
};
const keep = (pass) => { try { pass ? localStorage.setItem("langrad-pass", JSON.stringify(pass)) : localStorage.removeItem("langrad-pass"); } catch {} };

/// The connected wallet, when the person connected one on this visit.
let wallet = null;

const reason = (e) => {
  if (e?.code === 4001 || /reject|denied|cancel/i.test(e?.message ?? "")) return "You said no in the wallet. Nothing was signed or paid.";
  if (e?.code === -32002) return "The wallet is already asking you something. Open it and answer there.";
  return (e?.message ?? "The wallet refused.").slice(0, 200);
};

const hex = (text) => "0x" + [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("");

/// Connects a wallet and lets it sign the pass.
const sign = async (w) => {
  say("#pass-say", `Open ${w.name} and allow this page.`);
  try {
    const account = await connect(w.provider);
    wallet = { name: w.name, provider: w.provider, account };
    const until = untilFrom();
    say("#pass-say", "Sign the short text in your wallet. It moves nothing.");
    const signature = await w.provider.request({ method: "personal_sign", params: [hex(passText(account, until)), account] });
    keep({ wallet: account.toLowerCase(), until, signature });
    say("#pass-say", "");
  } catch (e) { say("#pass-say", reason(e), true); }
  show();
};

const row = (list, name, value) => list.append(make("dt", name), make("dd", value));

/// Shows what the kept pass gives today, or the wallets to connect.
const show = async () => {
  const pass = kept();
  $("#burn").hidden = true;
  if (!pass) {
    $("#pass-state").textContent = wallets.size
      ? "Choose the wallet that holds your GRAD."
      : "No wallet was found in this browser. Install one, or open this page in the browser of your wallet app, and load the page again.";
    return $("#pass-do").replaceChildren(...[...wallets.values()].map((w) => make("button", w.name, { type: "button", onclick: () => sign(w) })));
  }
  $("#pass-do").replaceChildren(make("button", "Forget this wallet here", { type: "button", className: "quiet", onclick: () => { keep(null); wallet = null; say("#pass-say", ""); show(); } }));
  $("#pass-state").textContent = `Wallet ${short(pass.wallet)}. Asking the chain …`;
  let said;
  try {
    const r = await fetch("/api/grad", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pass }) });
    said = await r.json();
    if (r.status === 400) { keep(null); say("#pass-say", said.why, true); return show(); }
    if (!r.ok) return void ($("#pass-state").textContent = said.why ?? "The server refused this. Try again later.");
  } catch { return void ($("#pass-state").textContent = "The server could not be reached. Try again in a minute."); }
  const list = make("dl");
  row(list, "Wallet", short(said.wallet));
  row(list, "Holds", `${many(said.held)} GRAD`);
  row(list, "Level", said.holder ? "Holder: three times the answers of a day from Langrad Pro" : `None. It starts at ${many(LEVEL)} GRAD`);
  if (said.holder) row(list, "Used today", `${Math.min(100, Math.round((100 * said.used) / said.limit))} of 100 parts of your day`);
  if (said.extra) row(list, "Extra answers left", `${(said.extra / (said.limit / (said.holder ? 3 : 1))).toFixed(1)} packs`);
  row(list, "Valid in this browser until", pass.until);
  $("#pass-state").replaceChildren(list);
  $("#burn").hidden = !VAULT;
};

const word = (value) => BigInt(value).toString(16).padStart(64, "0");
const place = (address) => address.slice(2).toLowerCase().padStart(64, "0");
const read = async (provider, to, data) => BigInt(await provider.request({ method: "eth_call", params: [{ to, data }, "latest"] }));

/// Burns GRAD for packs of extra answers, through the Vault.
const burn = async () => {
  const packs = Math.floor(Number($("#packs").value));
  if (!(packs >= 1 && packs <= 100)) return say("#burn-say", "Write a number of packs from 1 to 100.", true);
  const pass = kept(), told = (text) => say("#burn-say", text);
  $("#burn-go").disabled = true;
  try {
    if (!wallet) {
      const [w] = wallets.values();
      if (!w) throw new Error("No wallet was found in this browser.");
      wallet = { name: w.name, provider: w.provider, account: await connect(w.provider) };
    }
    const from = wallet.account, p = wallet.provider;
    if (from.toLowerCase() !== pass?.wallet) throw new Error(`The wallet is on another account than your pass. Change it to ${short(pass?.wallet ?? "")}, or forget the pass above and sign a new one.`);
    await toChain(p, CHAIN);
    const amount = BigInt(packs * PACK) * 10n ** 18n;
    if ((await read(p, TOKEN, "0x70a08231" + place(from))) < amount) throw new Error("This wallet holds too little GRAD for that.");
    if ((await read(p, TOKEN, "0xdd62ed3e" + place(from) + place(VAULT))) < amount) {
      told("Say yes in your wallet: it allows the Vault to take exactly this amount.");
      const first = await p.request({ method: "eth_sendTransaction", params: [{ from, to: TOKEN, data: "0x095ea7b3" + place(VAULT) + word(amount) }] });
      told("Waiting for the chain …");
      if (!(await done(p, first))) throw new Error("The chain refused it. Nothing was burned.");
    }
    told("Say yes in your wallet once more. This burns the tokens and cannot be undone.");
    // burn(bytes32 reason, uint256 amount, uint256 expiry) of the Vault
    const hash = await p.request({ method: "eth_sendTransaction", params: [{ from, to: VAULT, data: "0x24bdeec7" + REASON.slice(2) + word(amount) + word(Math.floor(Date.now() / 1000) + 1800) }] });
    told("Sent. Waiting for the chain …");
    const went = await done(p, hash);
    told(went ? "Burned. Your extra answers are counted within five minutes. " : "The chain refused it. Nothing was burned. ");
    $("#burn-say").classList.toggle("bad", !went);
    $("#burn-say").append(make("a", "See it on the chain", { href: link(hash), rel: "noopener", target: "_blank" }));
    if (went) setTimeout(show, 4000);
  } catch (e) { say("#burn-say", reason(e), true); }
  $("#burn-go").disabled = false;
};

$("#packs").addEventListener("input", () => { const n = Math.floor(Number($("#packs").value)); $("#burn-go").textContent = n >= 1 && n <= 100 ? `Burn ${many(n * PACK)} GRAD` : "Burn"; });
$("#burn-go").addEventListener("click", burn);
look(() => { if (!kept()) show(); });
show();
