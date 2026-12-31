// What can be rented on langrad.com/gpu: minutes on a graphics card, paid
// with GRAD, to teach an open model your own examples and to use it there.
// The page and the server (apps/answers) both read this file, so that they
// never disagree about a price or a rule.
import { NAME } from "../own-model/order.js";
import { barred } from "../try/limit.js";

/// While this is false, the server checks a rental and names its price, and
/// keeps nothing. Opened on 30 December 2026.
export const OPEN = true;

/// The open models that run there. DeepSeek R1 comes from Ollama and is used
/// as it is: Langrad writes a conversation the way Qwen does, which R1 does
/// not understand, so it cannot be taught here. The Qwen3 models can be
/// taught; `bits` are those of each weight in the file to download. R1 is
/// under the MIT licence, Qwen3 under Apache 2.0.
export const MODELS = [
  { id: "deepseek-r1-1.5b", name: "DeepSeek R1 1.5B", ollama: "deepseek-r1:1.5b", about: "DeepSeek's small open model. It thinks before it answers. Used as it is." },
  { id: "deepseek-r1-7b", name: "DeepSeek R1 7B", ollama: "deepseek-r1:7b", about: "The larger one: better answers, slower. Used as it is." },
  { id: "qwen3-0.6b", name: "Qwen3 0.6B", bits: 8, about: "Can learn your examples. Small and fast to teach; it makes more mistakes. About 0.6 GB to download." },
  { id: "qwen3-1.7b", name: "Qwen3 1.7B", bits: 4, about: "Can learn your examples. Better answers; teaching takes longer. About 1.1 GB to download." },
];
/// Whether a model can learn examples here.
export const taught = (id) => !MODELS.find((m) => m.id === id)?.ollama;

/// The minutes that can be bought, each with its price in whole GRAD. Set on
/// 30 December 2026, when a GRAD was worth about $0.0000117 and a card cost
/// at most $0.60 an hour: about $1, $1.90 and $3.40. A price in GRAD stays the
/// same when GRAD is worth more or less, so look at these again when it moves far.
export const TIMES = [
  { minutes: 30, grad: 90_000 },
  { minutes: 60, grad: 160_000 },
  { minutes: 120, grad: 290_000 },
];
export const PRICES_FINAL = true;
/// Minutes a machine may need before the paid minutes begin: it installs
/// Langrad and fetches the model. They are not counted.
export const SETUP = 20;
export const EXAMPLES = { most: 300, longest: 1500, bytes: 400_000 };
export const INSTRUCTIONS = 400;
/// Questions in one rental, and characters in one.
export const QUESTIONS = 600;
export const LONGEST = 2000;

/// The price of these minutes in the smallest unit of GRAD, as a whole number
/// in text, or "" when they are not sold.
export const amount = (minutes) => {
  const t = TIMES.find((x) => x.minutes === minutes);
  return t ? (BigInt(t.grad) * 10n ** 18n).toString() : "";
};

/// The rows of a CSV text, with quoted fields.
const csv = (text) => {
  const rows = [[""]];
  let quoted = false;
  for (let n = 0; n < text.length; n++) {
    const c = text[n], row = rows.at(-1);
    if (quoted) {
      if (c === '"' && text[n + 1] === '"') { row[row.length - 1] += '"'; n++; }
      else if (c === '"') quoted = false;
      else row[row.length - 1] += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
};

/// The examples in a file as it was written: .jsonl, .json or .csv with the
/// columns question and answer. Returns the raw list, or nothing.
export const parse = (text) => {
  const t = text.trim();
  if (!t) return [];
  if (t.startsWith("[")) { try { const all = JSON.parse(t); return Array.isArray(all) ? all : undefined; } catch { return; } }
  if (t.startsWith("{")) {
    const out = [];
    for (const line of t.split("\n")) if (line.trim()) { try { out.push(JSON.parse(line)); } catch { return; } }
    return out;
  }
  const [head, ...rows] = csv(t), q = head.findIndex((h) => /^(question|q|prompt|input)$/i.test(h.trim())), a = head.findIndex((h) => /^(answer|a|response|output)$/i.test(h.trim()));
  if (q < 0 || a < 0) return;
  return rows.map((r) => ({ question: r[q], answer: r[a] }));
};

/// Checks examples. Returns `{ examples }` without empty and repeated ones,
/// or `{ why }`.
export const examples = (raw) => {
  if (raw === undefined || raw === null) return { examples: [] };
  if (!Array.isArray(raw)) return { why: "The examples are a list of questions with answers." };
  const text = (v) => (typeof v === "string" ? v.trim() : ""), seen = new Set(), out = [];
  for (const x of raw) {
    const question = text(x?.question ?? x?.q ?? x?.prompt ?? x?.input), answer = text(x?.answer ?? x?.a ?? x?.response ?? x?.output);
    if (!question || !answer || seen.has(question)) continue;
    if (question.length > EXAMPLES.longest || answer.length > EXAMPLES.longest) return { why: `One example is longer than ${EXAMPLES.longest} characters: “${question.slice(0, 40)}…”` };
    if (barred(question) || barred(answer)) return { why: "Hindi and Bengali writing is not supported yet." };
    seen.add(question);
    out.push({ question, answer });
  }
  if (out.length > EXAMPLES.most) return { why: `That is ${out.length} examples. At most ${EXAMPLES.most} fit into one rental.` };
  if (JSON.stringify(out).length > EXAMPLES.bytes) return { why: "The examples are too large together. Shorten them or leave some out." };
  if (raw.length && !out.length) return { why: "No example has both a question and an answer." };
  return { examples: out };
};

/// Checks a rental as it came from the form. Returns `{ order, price }`, or
/// `{ wrong: field, why }` for the first thing that is not valid.
export const check = (raw) => {
  const text = (v) => (typeof v === "string" ? v.trim() : "");
  const wrong = (field, why) => ({ wrong: field, why });
  const name = text(raw?.name).toLowerCase();
  if (!NAME.test(name) || name.includes("--")) return wrong("name", "The name has 3 to 30 small letters, digits or single hyphens, and starts and ends with a letter or a digit.");
  if (name.startsWith("langrad")) return wrong("name", "Names that start with langrad are ours. Choose another one.");
  const model = MODELS.find((m) => m.id === text(raw.model));
  if (!model) return wrong("model", "Choose a model.");
  const time = TIMES.find((t) => t.minutes === Number(raw.minutes));
  if (!time) return wrong("minutes", "Choose how long.");
  const instructions = text(raw.instructions).replace(/\s+/g, " ");
  if (instructions.length > INSTRUCTIONS) return wrong("instructions", `Keep this to ${INSTRUCTIONS} characters.`);
  if (barred(instructions)) return wrong("instructions", "Hindi and Bengali writing is not supported yet. Write this in English.");
  const given = examples(raw.examples);
  if (given.why) return wrong("examples", given.why);
  if (given.examples.length && model.ollama) return wrong("examples", `${model.name} cannot be taught here. Choose a Qwen3 model for your examples, or leave them out.`);
  return {
    order: { kind: "gpu", name, model: model.id, minutes: time.minutes, instructions, examples: given.examples },
    price: { grad: time.grad, final: PRICES_FINAL },
  };
};

/// The steps of a rental in words for its customer.
export const STEPS = {
  queued: "Waiting for a graphics card.",
  waiting: "Waiting for a graphics card.",
  starting: "A graphics card is starting. It installs Langrad and fetches the model; this takes some minutes and is not counted.",
  training: "The model is learning your examples.",
  loading: "The model is being loaded onto the card.",
};
