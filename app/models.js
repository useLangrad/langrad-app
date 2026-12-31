// The models the chat of the app offers, and the one that runs on this phone.
import { MODELS } from "../try/models.js";

/// Not here: the uncensored and the adult ones, and Langrad Tiny. That one is
/// in Teach, where the phone already keeps it; it would be stored twice.
export const OFFERED = Object.fromEntries(Object.entries(MODELS).filter(([id, m]) => !m.free && !m.adult && id !== "langrad-tiny"));
export const megabytes = (n) => (n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);

const start = (id) => new Worker(`device.js?${encodeURIComponent(id)}`, { type: "module" });

/// Asks the engine itself whether this phone can run a model:
/// { why }, { got, size } with how much is here already, or { failed }.
const look = (id) => new Promise((ok) => {
  const worker = start(id);
  const over = (value) => { worker.terminate(); clearTimeout(late); ok(value); };
  const late = setTimeout(() => over({ failed: true }), 10000);
  worker.onmessage = ({ data }) => over(data.is === "seen" ? data : { failed: true });
  worker.onerror = () => over({ failed: true });
  worker.postMessage({ do: "look" });
});
export async function able() {
  const can = [];
  can.failed = false; // something could not be asked, so there may be more
  for (const id of Object.keys(OFFERED)) if (OFFERED[id].folder) {
    const seen = await look(id);
    if (seen.failed) can.failed = true; else if (!seen.why) can.push({ id, ...seen });
  }
  return can;
}

/// One model at a time. `state`: none, look, seen, never, getting, paused,
/// opening, ready, wrong. `changed` is called after each step.
export function device(changed) {
  let worker;
  let answering;
  const at = { id: "", state: "none", got: 0, size: 0, percent: 0, why: "" };
  const set = (state, more = {}) => { Object.assign(at, { state, why: "" }, more); changed(); };
  const order = (message) => worker?.postMessage(message);
  const load = () => { set("opening", { percent: 0 }); order({ do: "open" }); };

  function heard(m) {
    if (m.is === "text") return answering?.text(m.text);
    if (m.is === "done") { const a = answering; answering = undefined; return a?.ok(); }
    if (m.is === "wrong") {
      const a = answering;
      answering = undefined;
      if (m.of === "ask") return a?.no(new Error(m.why));
      a?.no(new Error(m.why));
      return set("wrong", { why: m.why });
    }
    if (m.is === "seen") {
      if (m.why) return set("never", { why: m.why });
      Object.assign(at, { got: m.got, size: m.size });
      return m.got === m.size ? load() : set("seen");
    }
    if (m.is === "got") return at.state === "opening" || at.state === "ready" ? undefined : set("getting", { got: m.got, size: m.size });
    if (m.is === "paused") return set("paused", { got: m.got });
    if (m.is === "whole") return load();
    if (m.is === "opening") return set("opening", { percent: m.percent });
    if (m.is === "open") return set("ready");
  }
  const close = () => {
    worker?.terminate(); // frees the memory; what was downloaded stays
    worker = undefined;
    answering?.no(new Error("The model was closed."));
    answering = undefined;
    Object.assign(at, { id: "", state: "none", got: 0, size: 0, percent: 0, why: "" });
  };
  const open = (id) => {
    if (at.id === id && at.state !== "wrong") return;
    close();
    at.id = id;
    const mine = worker = start(id);
    worker.onmessage = ({ data }) => { if (mine === worker) heard(data); };
    worker.onerror = (e) => { e.preventDefault?.(); if (mine === worker) heard({ is: "wrong", why: navigator.onLine ? "The engine did not start." : "This model needs the internet once." }); };
    set("look");
    order({ do: "look" });
  };
  return {
    at, open, close,
    get: () => { set("getting"); order({ do: "get" }); },
    pause: () => order({ do: "pause" }),
    remove: async (id) => {
      if (at.id === id) close();
      const root = await navigator.storage.getDirectory();
      for (let tries = 0; ; tries++) { // an ended worker lets go of its files a moment later
        try { return await root.removeEntry(OFFERED[id].folder, { recursive: true }); } catch (e) {
          if (e.name === "NotFoundError") return;
          if (tries === 10) throw e;
          await new Promise((go) => setTimeout(go, 200));
        }
      }
    },
    ask(question, turns, signal, text) {
      const { about, room: all = 2400, most = 700, temperature } = OFFERED[at.id];
      const before = [];
      let room = all - question.length;
      for (const [q, a] of turns.slice(-6).reverse()) { // only the newest turns fit
        if ((room -= q.length + a.length) < 0) break;
        before.unshift([q, a]);
      }
      signal.onabort = () => order({ do: "stop" });
      return new Promise((ok, no) => {
        answering = { text, ok, no };
        order({ do: "ask", question: { about, turns: before, question, most, temperature, seed: Math.floor(Math.random() * 2 ** 32) } });
      });
    },
  };
}
