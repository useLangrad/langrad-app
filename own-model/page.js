// The form on langrad.com/own-model. It shows what order.js offers, and asks
// the server to check the order and to name the price.
import { GROUPS, LANGUAGES, OPEN, PRICES_FINAL, SIZES, STYLES, check, eth, type } from "./order.js";

const $ = (s) => document.querySelector(s);
const make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text ?? "" }, more);
const form = $("#order"), list = $("#types"), find = $("#find"), group = $("#group");
const total = GROUPS.reduce((n, g) => n + g.types.length, 0);
let chosen = "";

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
for (const s of SIZES)
  $("#sizes").append(pick("size", s.id, [make("b", s.name), make("small", s.about), make("span", `${eth(s.price)} ETH`, { className: "cost" })]));
form.elements.size.value = "medium";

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

/// The line above the price, and the price itself.
const sum = () => {
  const kind = type(chosen), size = SIZES.find((s) => s.id === form.elements.size.value);
  $("#warning").hidden = !kind?.warning;
  $("#warning").textContent = kind?.warning ?? "";
  $("#summary").textContent = kind ? `${kind.name}, ${size.name.toLowerCase()}${form.elements.name.value.trim() ? `, called ${form.elements.name.value.trim().toLowerCase()}` : ""}.` : "Choose a kind of model to see its price.";
  $("#price").textContent = kind ? `${eth(size.price)} ETH` : "–";
  $("#final").textContent = kind && !PRICES_FINAL ? "This price is not final." : "";
  $("#left").textContent = `${form.elements.purpose.value.length} of 400.`;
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

find.addEventListener("input", show);
group.addEventListener("change", show);
list.addEventListener("change", (e) => { chosen = e.target.value; complain(); sum(); });
form.addEventListener("input", () => { tell(""); sum(); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const mine = check(filled());
  complain(mine.wrong, mine.why);
  if (mine.wrong) return tell("");
  $("#go").disabled = true;
  tell("Checking …");
  try {
    const r = await fetch("/api/own-model/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(mine.order) });
    const said = await r.json();
    if (said.wrong) { complain(said.wrong, said.why); tell(""); }
    else if (!r.ok) tell(said.why ?? "The server refused this. Try again later.", true);
    else {
      const cost = `${said.price.eth} ETH${said.price.final ? "" : " (not final)"}`;
      tell(said.open
        ? `Your order is valid and costs ${cost}.`
        : `Your order is valid and would cost ${cost}. Orders are not open yet, so nothing was ordered, saved or paid.`);
    }
  } catch {
    tell("The server could not be reached. Nothing was sent. Try again in a minute.", true);
  }
  $("#go").disabled = false;
});

show();
sum();
