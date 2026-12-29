const $ = (id) => document.getElementById(id);
const turns = [];
let busy = false;
let now; // the question being answered, and where its answer goes

const line = (look, text) => {
  const p = document.createElement("p");
  p.className = look;
  p.textContent = text;
  $("talk").append(p);
  $("scroll").scrollTop = $("scroll").scrollHeight;
  return p;
};

const working = (on) => {
  busy = on;
  $("go").textContent = on ? "Stop" : "Send";
};

const worker = new Worker("worker.js");
worker.onerror = (e) => { $("state").textContent = "This browser cannot run the model"; line("wrong", e.message || "The engine did not start."); };
worker.onmessage = ({ data: m }) => {
  if (m.percent !== undefined) $("state").textContent = `Loading the model: ${m.percent}% of ${Math.round(m.bytes / 1e6)} MB`;
  if (m.ready) {
    $("state").textContent = "Ready, on this device";
    for (const b of document.querySelectorAll("button")) b.disabled = false;
    $("question").focus();
  }
  if (m.text) {
    now.p.textContent += m.text;
    $("scroll").scrollTop = $("scroll").scrollHeight;
  }
  if (m.done) {
    turns.push([now.question, now.p.textContent]);
    $("state").textContent = `Ready · ${m.speed.toFixed(0)} word pieces a second`;
    working(false);
  }
  if (m.error) {
    line("wrong", m.error);
    working(false);
  }
};

$("form").onsubmit = (e) => {
  e.preventDefault();
  if (busy) return worker.postMessage({ stop: true });
  const question = $("question").value.trim();
  if (!question || $("go").disabled) return;
  $("question").value = "";
  $("begin").hidden = true;
  line("you", question);
  now = { question, p: line("it", "") };
  $("state").textContent = "Reading the question";
  working(true);
  worker.postMessage({ about: "", turns, question, most: 512, seed: Math.floor(Math.random() * 2 ** 32) });
};
$("question").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!busy) $("form").requestSubmit();
  }
};
for (const idea of $("ideas").children) idea.onclick = () => {
  $("question").value = idea.textContent;
  $("form").requestSubmit();
};
