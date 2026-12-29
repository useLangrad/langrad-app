const $ = (id) => document.getElementById(id);
const worker = new Worker("worker.js");
const lessons = new Map();
let busy = false;
let question = "";
let into; // where the answer that is being written goes
let losses = [];
let after; // what to do once the engine is free

const state = (text, wrong) => { $("state").textContent = text; $("state").classList.toggle("wrong", !!wrong); };
const working = (on) => {
  busy = on;
  for (const b of document.querySelectorAll("form button, #forget")) b.disabled = on;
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
    state("Ready, on this device");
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
  if (m.study?.update) {
    losses.push(m.study.loss);
    $("step").textContent = `Update ${m.study.update}`;
    $("bar").removeAttribute("value");
    draw();
  }
  if (m.taught) {
    const t = m.taught;
    $("learning").hidden = true;
    $("facts").textContent = t.stopped
      ? "You stopped it, so it may know only part of your answer."
      : `${t.known ? "Learned" : "Not fully learned"} after ${t.updates} updates in ${t.seconds.toFixed(0)} seconds, on one core of this device.`;
  }
  if (m.done) {
    state("Ready, on this device");
    working(false);
    const go = after;
    after = undefined;
    go?.();
  }
  if (m.error) {
    state(m.error, true);
    $("learning").hidden = true;
    after = undefined;
    $("start").disabled = false;
    working(false);
  }
};

$("start").onclick = () => { $("start").disabled = true; state("Loading the model"); worker.postMessage({ start: true }); };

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
  send({ teach: { question, answer: right } }, () => {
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
