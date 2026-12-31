// The tabs Teach and My AI.
import * as ai from "./teacher.js";
import { save } from "./save.js";

const $ = (id) => document.getElementById(id);
const DATES = "langrad-app-taught"; // question -> when, only for this app
const dates = () => { try { return JSON.parse(localStorage.getItem(DATES)) ?? {}; } catch { return {}; } };
const date = (all) => { try { localStorage.setItem(DATES, JSON.stringify(all)); } catch { /* private window: no dates */ } };

export function lessons({ go, now, phone, installed, works }) {
  const share = phone === "iphone" && installed;
  let taught = []; // { question, answer }
  let question = "";
  let where = "";
  let stays = true;

  // One of: begin, load, ask. Beside "ask": answer, learn, result.
  const part = (name) => { for (const id of ["begin", "load", "work"]) $(id).hidden = id !== name; };
  const step = (name) => { for (const id of ["answer", "learn", "result", "found"]) $(id).hidden = id !== name; $("file").hidden = name === "learn"; };
  const wrong = (text) => { $("wrong").textContent = text; $("wrong").hidden = !text; if (text) $("wrong").scrollIntoView({ block: "nearest" }); };
  const buttons = () => { for (const b of document.querySelectorAll("#work form button, #choose, #found-teach, #mine button")) b.disabled = ai.working(); };

  // ---- My AI

  function list() {
    const when = dates();
    $("none").hidden = !!taught.length;
    $("known").hidden = !taught.length;
    $("count").textContent = count(taught.length);
    $("stays").textContent = stays ? "They stay on this phone until you forget them." : "This browser does not let the app keep them, so they last until you close it.";
    $("list").replaceChildren(...taught.toReversed().map(({ question: q, answer }) => {
      const li = document.createElement("li");
      for (const [tag, text] of [["h3", q], ["p", answer], ["small", when[q] ? new Date(when[q]).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" }) : ""]])
        if (text) li.append(Object.assign(document.createElement(tag), { textContent: text }));
      return li;
    }));
    if ($("moves")) $("moves").hidden = installed || phone !== "iphone" || !taught.length;
  }
  const read = async () => { if (!ai.running()) { taught = await ai.lessons(); list(); } };

  const told = (text) => { $("told").textContent = text; };
  let waiting; // a file that needs one more tap
  async function hand(file, at = told) {
    const how = await save(file, share);
    waiting = how === "tap" ? file : undefined;
    $("take").hidden = !waiting;
    at({
      saved: share ? "" : "Sent to your downloads.",
      closed: "", tap: `${file.name} is ready, ${(file.size / 1e6).toFixed(1)} MB.`,
      no: "This phone does not let the installed app save a file.",
    }[how]);
  }
  $("take").onclick = () => waiting && hand(waiting);
  const pairs = () => new File(taught.map((l) => JSON.stringify(l) + "\n"), "lessons.jsonl", { type: "text/plain" });
  $("pairs").onclick = () => hand(pairs());
  $("first").onclick = () => hand(pairs(), (text) => { $("first-told").textContent = text; });

  $("model").onclick = async () => {
    try {
      told("Opening your AI");
      await open();
      told("Making the file");
      const made = ai.make();
      buttons();
      const { file } = await made;
      await hand(new File([file], "langrad-taught.gguf", { type: "application/octet-stream" }));
    } catch (e) { told(e.message); }
    buttons();
  };
  $("forget").onclick = () => { if (!ai.working()) go({ ...now(), sheet: "sure" }); };
  $("yes").addEventListener("click", () => forget()); // the sheet closes itself, as with every data-close
  async function forget() {
    try {
      if (ai.running()) await ai.wipe();
      await ai.erase(); // says if it did not work
      taught = [];
      date({});
      told("");
      waiting = undefined;
      $("take").hidden = true;
      step("");
      wrong("");
    } catch { told("That did not work. Your lessons are still here. Try again."); }
    list();
    buttons();
  }

  // ---- Teach

  /// Opens the model, once.
  async function open(hear) {
    if (!ai.able()) throw new Error("This phone cannot run the model. A newer version of its system may help.");
    const { lessons: old, card, name } = await ai.open(hear);
    if (!where) {
      taught = old;
      where = card ? `on the graphics card of this phone${name ? ` (${name})` : ""}` : "on the processor of this phone";
      list();
      works("teach");
    }
  }
  let opening;
  async function begin(kept) {
    if (opening) return;
    opening = true;
    wrong("");
    part("load");
    $("loading").textContent = kept ? "Opening the model" : "Downloading the model";
    $("loaded").removeAttribute("value");
    $("percent").textContent = "";
    try {
      // First the helper that keeps the engine for use without internet.
      if (navigator.serviceWorker) await Promise.race([navigator.serviceWorker.ready, new Promise((go) => setTimeout(go, 4000))]);
      await open(({ percent, bytes, kept: old }) => {
        if (percent === undefined) return;
        $("loading").textContent = old ? "Opening the model" : "Downloading the model";
        $("loaded").value = percent / 100;
        $("percent").textContent = `${Math.round(bytes * percent / 1e8)} of ${Math.round(bytes / 1e6)} MB`;
      });
      part("work");
    } catch (e) {
      part("begin");
      wrong(!navigator.onLine ? "This needs the internet once. Connect and try again."
        : /fetch|load failed|network/i.test(e.message) ? "The download did not work. Check your connection and try again." : e.message);
    }
    opening = false;
  }
  $("get").onclick = () => begin(false);

  $("ask").onsubmit = async (e) => {
    e.preventDefault();
    const text = $("question").value.trim();
    if (!text) return $("question").focus();
    if (ai.working()) return;
    question = text;
    $("question").blur(); // the keyboard makes room for the answer
    wrong("");
    step("answer");
    $("right").value = "";
    await answer($("says"));
    $("answer").scrollIntoView({ block: "nearest" });
  };
  async function answer(into) {
    into.textContent = "";
    into.classList.add("waits");
    try {
      const said = ai.ask(question, ({ piece }) => { if (piece) into.textContent += piece; });
      buttons();
      await said;
      if (!into.textContent.trim()) into.textContent = "It gave no answer.";
    } catch (e) { wrong(e.message); }
    into.classList.remove("waits");
    buttons();
    if (!ai.running()) { where = ""; part("begin"); }
  }

  $("teach-it").onsubmit = async (e) => {
    e.preventDefault();
    const right = $("right").value.trim();
    if (!right) return $("right").focus();
    if (ai.working()) return;
    $("right").blur();
    wrong("");
    $("before").textContent = $("says").textContent;
    try {
      $("facts").textContent = await study([{ question, answer: right }]);
      step("result");
      await answer($("after"));
      $("result").scrollIntoView({ block: "nearest" });
    } catch (e) { failed(e, "answer"); }
  };
  function failed(e, back) {
    step(back);
    wrong(/can hold/.test(e.message) ? `Your AI is full: it holds ${MOST} lessons.` : e.message);
    buttons();
    if (!ai.running()) { where = ""; part("begin"); }
  }

  /// Teaches these lessons, and says in one sentence how it went.
  async function study(all) {
    $("step").textContent = "Reading ordinary conversations";
    $("learned").value = 0;
    step("learn");
    const learnt = ai.teach(all, ({ study: now }) => {
      if (now?.ready) { $("step").textContent = "Reading ordinary conversations"; $("learned").value = now.ready / now.of; }
      if (now?.read) { $("step").textContent = all.length > 1 ? "Reading your lessons" : "Reading your answer"; $("learned").value = now.read / now.of; }
      if (now?.update) { $("step").textContent = `Learning, update ${now.update}`; $("learned").removeAttribute("value"); }
    });
    buttons();
    const { taught: t } = await learnt;
    if (!t) throw new Error("Nothing was learned. Try again.");
    const first = !taught.length;
    const questions = new Set(all.map((l) => l.question));
    taught = [...taught.filter((l) => !questions.has(l.question)), ...all];
    const today = Date.now();
    date({ ...dates(), ...Object.fromEntries([...questions].map((q) => [q, today])) });
    stays = t.kept;
    list();
    buttons();
    // Asks the phone not to throw the lessons away when space gets short.
    if (first) navigator.storage?.persist?.().catch(() => {});
    return t.stopped ? `You stopped it, so it may know only part of ${all.length > 1 ? "them" : "your answer"}.`
      : `${t.known ? "Learned" : "Not fully learned"} in ${t.seconds < 10 ? t.seconds.toFixed(1) : Math.round(t.seconds)} seconds, ${where}.`;
  }

  const MOST = 100; // lessons the engine holds, as in apps/teach/src/lib.rs
  const count = (n) => `${n} ${n === 1 ? "lesson" : "lessons"}`;
  async function fromFile(file) {
    const wrongFile = new Error("This file has no lessons in it. Choose the lessons.jsonl you downloaded here, or a .csv file with questions and answers. Nothing was changed.");
    if (file.size > 20e6) throw new Error("This file is larger than 20 MB, so it is not a file with lessons. Nothing was changed.");
    const text = await file.text();
    if (!text.trim()) throw new Error("This file is empty. Nothing was changed.");
    // Some phones save lessons.jsonl under another ending.
    const name = /\.(jsonl|json|csv|tsv)$/i.test(file.name) ? file.name : text.trimStart()[0] === "{" ? "lessons.jsonl" : "";
    if (!name) throw wrongFile;
    try {
      const reading = ai.read(name, text);
      buttons();
      const { lessons: all, left_out: out, more } = (await reading).found;
      return { lessons: all, left: out.incomplete + out.too_long + out.not_offered, more };
    } catch (e) {
      const line = /^line (\d+)/.exec(e.message)?.[1];
      throw line ? new Error(`Line ${line} of this file is damaged. Nothing was changed.`) : ai.running() ? wrongFile : e;
    }
  }

  // Lessons from a file: those of "Download the lessons", or a table.
  let found = [];
  $("choose").onclick = () => $("chosen").click();
  $("chosen").onchange = async () => {
    const [file] = $("chosen").files;
    if (!file || ai.working()) return;
    wrong("");
    try {
      const all = await fromFile(file);
      const known = new Set(taught.map((l) => l.question));
      const others = all.lessons.filter((l) => !known.has(l.question));
      found = others.slice(0, Math.max(0, MOST - taught.length));
      const had = all.lessons.length - others.length; // what is taught already stays as it is
      const many = others.length - found.length + all.more;
      $("found-what").textContent = [
        `${count(found.length)} to add.`,
        had && `${count(had)} you already taught ${had === 1 ? "stays as it is" : "stay as they are"}.`,
        all.left && `${count(all.left)} left out: too long or incomplete.`,
        many && `${count(many)} left out: your AI holds ${MOST}.`,
        found.length && `\nThe first: ${found[0].question} → ${found[0].answer}`,
      ].filter(Boolean).join(" ");
      $("found-teach").hidden = !found.length;
      $("found-not").textContent = found.length ? "Not now" : "Close";
      step("found");
    } catch (e) { failed(e, ""); }
    $("chosen").value = ""; // the same file can be chosen again
    buttons();
  };
  $("found-teach").onclick = async () => {
    if (ai.working()) return;
    const all = found;
    try {
      $("found-what").textContent = `${await study(all)} Now ask it one of them.`;
      $("question").value = all[0].question;
      $("found-teach").hidden = true;
      $("found-not").textContent = "Close";
      step("found");
    } catch (e) { failed(e, "found"); }
  };
  $("found-not").onclick = () => step("");
  $("stop").onclick = () => ai.stop();
  $("more").onclick = () => { step(""); $("question").value = ""; $("question").focus(); };

  // iPhone keeps the browser and the installed app apart.
  $("apart").hidden = installed || phone !== "iphone";
  $("add-first").onclick = () => go({ ...now(), sheet: "steps-iphone" });

  /// Called whenever a tab comes up.
  let looked = false;
  async function shown(room) {
    if (room === "mine" || !room) return read();
    if (room !== "teach" || looked || opening || where) return;
    looked = true;
    if (!ai.able()) { $("get").hidden = $("size").hidden = true; return wrong("This phone cannot run the model. A newer version of its system may help."); }
    if (await ai.here()) begin(true);
    looked = false;
  }
  step("");
  part("begin");
  return { shown, busy: ai.working };
}
