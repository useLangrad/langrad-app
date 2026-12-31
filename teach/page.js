const $ = (id) => document.getElementById(id);
const worker = new Worker("worker.js");
const lessons = new Map();
let busy = false;
let question = "";
let into; // where the answer that is being written goes
let losses = [];
// Where lessons are learned: the graphics card if the browser gives one to pages.
let where = "on one core of this device";
const STAYS = "They stay in this browser, on this device, until you press Forget everything.";
let found = []; // lessons read from a file
let after; // what to do once the engine is free

const state = (text, wrong) => { $("state").textContent = text; $("state").classList.toggle("wrong", !!wrong); };
const working = (on) => {
  busy = on;
  for (const b of document.querySelectorAll("form button, #known button, #learn, input[type=file]")) b.disabled = on;
};
const send = (m, then) => { working(true); after = then; worker.postMessage(m); };

function draw() {
  const top = Math.max(...losses, 0.1);
  const most = Math.max(losses.length - 1, 10);
  $("curve").firstElementChild.setAttribute("points", losses.map((l, i) => `${600 * i / most},${116 - 110 * l / top}`).join(" "));
}

function show() {
  $("known").hidden = !lessons.size;
  $("lessons").replaceChildren(...[...lessons].map(([q, a]) => {
    const li = document.createElement("li");
    li.textContent = `${q} → ${a}`;
    return li;
  }));
}

worker.onerror = () => state("This browser cannot run the model", true);
worker.onmessage = ({ data: m }) => {
  if (m.percent !== undefined) state(`${m.kept ? "Opening" : "Loading"} the model: ${m.percent}% of ${Math.round(m.bytes / 1e6)} MB`);
  if (m.ready) {
    for (const l of m.lessons) lessons.set(l.question, l.answer);
    if (lessons.size) $("stays").textContent = STAYS;
    show();
    where = m.card ? `on the graphics card of this device${m.name ? ` (${m.name})` : ""}` : "on one core of this device";
    state(m.card ? `Ready, ${where}` : "Ready, on this device");
    $("begin").hidden = true;
    $("work").hidden = false;
    working(false);
    $("question").focus();
  }
  if (m.piece) into.textContent += m.piece;
  if (m.study?.ready) {
    $("step").textContent = `Reading ordinary conversations, ${m.study.ready} of ${m.study.of}`;
    $("bar").value = m.study.ready / m.study.of;
  }
  if (m.study?.read) {
    $("step").textContent = `Reading your lessons, ${m.study.read} of ${m.study.of}`;
    $("bar").value = m.study.read / m.study.of;
  }
  if (m.found) {
    const { lessons: all, left_out: out, more } = m.found;
    found = all;
    const left = out.incomplete + out.too_long + out.not_offered + more;
    $("found").hidden = $("learn").hidden = false;
    $("found").textContent = `${all.length} lessons found${left ? `, ${left} left out: too long, incomplete, or over 100` : ""}. The first: ${all[0].question} → ${all[0].answer}`;
  }
  if (m.file) save("langrad-taught.gguf", m.file);
  if (m.study?.update) {
    losses.push(m.study.loss);
    $("step").textContent = `Update ${m.study.update}`;
    $("bar").removeAttribute("value");
    draw();
  }
  if (m.taught) {
    const t = m.taught;
    $("learning").hidden = true;
    $("stays").textContent = t.kept ? STAYS : "This browser does not let the page keep them, so they last until you close it.";
    $("facts").textContent = t.stopped
      ? "You stopped it, so it may know only part of your answer."
      : `${t.known ? "Learned" : "Not fully learned"} after ${t.updates} updates in ${t.seconds.toFixed(0)} seconds, ${t.card ? where : "on one core of this device"}.`;
  }
  if (m.done) {
    state(where.startsWith("on the graphics card") ? `Ready, ${where}` : "Ready, on this device");
    working(false);
    const go = after;
    after = undefined;
    go?.();
  }
  if (m.error) {
    state(m.error, true);
    $("learning").hidden = true;
    after = undefined;
    if ($("work").hidden) for (const b of document.querySelectorAll("#begin button, #begin input")) b.disabled = false;
    working(false);
  }
};

const begin = (from) => {
  for (const b of document.querySelectorAll("#begin button, #begin input")) b.disabled = true;
  state("Loading the model");
  worker.postMessage({ start: from });
};
$("start").onclick = () => begin({ ours: true });
$("hub").onsubmit = (e) => { e.preventDefault(); if ($("repo").value.trim()) begin({ hub: $("repo").value }); };
$("files").onchange = () => { if ($("files").files.length) begin({ files: [...$("files").files] }); };

function save(name, content) {
  const url = URL.createObjectURL(new Blob([content]));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
$("model").onclick = () => { if (!busy) { state("Making the file"); send({ export: true }); } };
$("pairs").onclick = () => save("lessons.jsonl", [...lessons].map(([question, answer]) => JSON.stringify({ question, answer }) + "\n").join(""));

$("file").onchange = async () => {
  const f = $("file").files[0];
  if (busy || !f) return;
  $("found").hidden = $("learn").hidden = true;
  if (f.size > 20e6) return state("This file is larger than 20 MB", true);
  state("Reading the file");
  send({ read: [f.name, await f.text()] });
};
$("learn").onclick = () => {
  if (busy || !found.length) return;
  const all = found;
  $("answers").hidden = $("result").hidden = $("learn").hidden = true;
  $("learning").hidden = false;
  losses = [];
  draw();
  state("Learning");
  send({ teach: all }, () => {
    for (const l of all) { lessons.delete(l.question); lessons.set(l.question, l.answer); }
    show();
    $("found").textContent = `${$("facts").textContent} Now ask it one of them.`;
    $("question").value = all[0].question;
    $("question").focus();
  });
};

$("ask").onsubmit = (e) => {
  e.preventDefault();
  question = $("question").value.trim();
  if (busy || !question) return;
  $("answers").hidden = false;
  $("result").hidden = true;
  into = $("now");
  into.textContent = "";
  state("Answering");
  send({ ask: question }, () => $("right").focus());
};

$("teach").onsubmit = (e) => {
  e.preventDefault();
  const right = $("right").value.trim();
  if (busy || !right) return $("right").focus();
  $("before").textContent = $("now").textContent;
  $("answers").hidden = true;
  $("learning").hidden = false;
  $("result").hidden = true;
  losses = [];
  draw();
  state("Learning");
  send({ teach: [{ question, answer: right }] }, () => {
    lessons.delete(question);
    lessons.set(question, right);
    show();
    $("result").hidden = false;
    $("right").value = "";
    into = $("after");
    into.textContent = "";
    state("Answering again");
    send({ ask: question });
  });
};

$("stop").onclick = () => worker.postMessage({ stop: true });
$("forget").onclick = () => {
  if (busy) return;
  send({ forget: true }, () => {
    lessons.clear();
    show();
    for (const id of ["answers", "result"]) $(id).hidden = true;
  });
};
