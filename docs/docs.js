"use strict";
const $ = (what, from = document) => from.querySelector(what), all = (what, from = document) => [...from.querySelectorAll(what)];
document.documentElement.classList.add("js");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let playing = !still;

// ---- the moving pictures

// Each picture is a list of steps with their times. An element with
// data-from="2" is there from step 2 on, one with data-only="0 1" in these steps.
// data-type writes its text letter by letter.
const letters = "0123456789abcdef";
const scrambled = (text) => [...text].map((c) => (c === " " ? " " : letters[Math.floor(Math.random() * 16)])).join("");

class Picture {
  constructor(root) {
    this.root = root;
    this.times = root.dataset.times.split(" ").map(Number);
    this.last = this.times.length - 1;
    this.texts = new Map(all("[data-type], [data-scramble]", root).map((e) => [e, e.textContent]));
    this.step = -1;
    this.turn = 0;
    this.seen = this.held = false;
    this.jobs = new Set();
    if (root.classList.contains("picture")) this.canvas = $("canvas", root);
    this.show(this.last);
    for (const b of all("[data-go]", root)) b.onclick = () => { this.held = true; this.show(+b.dataset.go, playing); };
  }
  stop() {
    clearTimeout(this.timer);
    for (const j of this.jobs) clearInterval(j);
    this.jobs.clear();
  }
  every(ms, work) {
    const job = setInterval(() => { if (work() === false) { clearInterval(job); this.jobs.delete(job); } }, ms);
    this.jobs.add(job);
  }
  show(step, moves = false) {
    this.stop();
    const { root } = this;
    if (step === 0 && this.step === this.last && moves) this.turn += 1;
    this.step = step;
    root.classList.toggle("live", moves);
    root.dataset.step = step;
    root.style.setProperty("--turn", this.turn * this.times.length + step);
    for (const e of all("[data-from]", root)) this.put(e, step >= +e.dataset.from, moves);
    for (const e of all("[data-only]", root)) this.put(e, e.dataset.only.split(" ").includes(String(step)), moves);
    all(".ring li").forEach((e, i) => { if (root.contains(e)) e.classList.toggle("on", i === step); });
    for (const b of all("[data-go]", root)) b.setAttribute("aria-pressed", +b.dataset.go === step);
    for (const [e, text] of this.texts) if ("scramble" in e.dataset) this.close(e, text, step === 1 || step === 2, moves);
    if (this.canvas) this.draw(step, moves);
    if (moves && !this.held) this.timer = setTimeout(() => this.show((step + 1) % this.times.length, true), this.times[step]);
  }
  put(e, on, moves) {
    const was = e.classList.contains("on");
    e.classList.toggle("on", on);
    for (const t of [e, ...all("[data-type]", e)]) if ("type" in t.dataset) {
      const text = this.texts.get(t);
      if (on && moves && !was) this.write(t, text); else if (!on || !moves) t.textContent = text;
      // stopped in the middle of a word by the next step
      else t.textContent = text;
    }
  }
  write(e, text) {
    // The room for the whole text is kept, so that nothing jumps.
    e.style.minHeight = `${e.offsetHeight}px`;
    let n = 0;
    e.textContent = "";
    this.every(28, () => { e.textContent = text.slice(0, ++n); return n < text.length; });
  }
  close(e, text, closed, moves) {
    const goal = closed ? (this.step === 1 ? scrambled(text) : e.textContent) : text;
    if (!moves || this.step === 2 || (this.step === 0)) { e.textContent = goal; return; }
    let n = 0;
    this.every(40, () => { n += 1; e.textContent = goal.slice(0, n) + scrambled(text.slice(n)); return n < text.length; });
  }
  // A moon over the sea that comes out of noise
  draw(step, moves) {
    const pen = this.canvas.getContext("2d"), { width: w, height: h } = this.canvas, image = pen.createImageData(w, h);
    const scene = (x, y) => {
      const sky = h * 0.62, far = Math.hypot(x - w * 0.68, y - h * 0.28);
      if (y > sky) return 14 + 22 * (y - sky) / h + Math.max(0, 1 - Math.abs(x - w * 0.68) / (3 + (y - sky) * 0.55)) * 170 * (0.5 + 0.5 * Math.sin(y * 2.1 + x * 0.35));
      return far < 8.5 ? 238 - far * 3 : 12 + 40 * y / sky + 90 * Math.exp(-(far - 8.5) / 7) + ((x * 37 + y * 91) % 211 === 0 ? 130 : 0);
    };
    const paint = (clear) => {
      for (let i = 0; i < w * h; i++) {
        const c = scene(i % w, Math.floor(i / w)) * clear + Math.random() * 230 * (1 - clear);
        image.data.set([c, c, c, 255], i * 4);
      }
      pen.putImageData(image, 0, 0);
    };
    if (step === 0) paint(0); else if (step === this.last || !moves) paint(1);
    else { let t = 0; this.every(70, () => { t += 0.028; paint(Math.min(1, t * t * (3 - 2 * t))); return t < 1; }); }
  }
  // Runs only while it can be seen
  look() {
    if (this.held) return;
    if (playing && this.seen) this.show(0, true); else if (!playing) this.show(this.last); else this.stop();
  }
}

for (const wave of all(".wave")) for (let i = 0; i < 44; i++) {
  const bar = document.createElement("i");
  bar.style.setProperty("--h", (0.18 + 0.75 * Math.abs(Math.sin(i * 0.55) * Math.sin(i * 0.21 + 0.6))).toFixed(2));
  bar.style.setProperty("--d", ((i * 0.37) % 1.4).toFixed(2));
  wave.append(bar);
}
const pictures = all("[data-times]").map((e) => new Picture(e));
const eyes = new IntersectionObserver((list) => {
  for (const { target, isIntersecting } of list) {
    const p = pictures.find((q) => q.root === target);
    if (p.seen !== isIntersecting) { p.seen = isIntersecting; p.look(); }
  }
}, { threshold: 0.25 });
for (const p of pictures) eyes.observe(p.root);

const motion = $("#motion");
const named = () => { motion.textContent = playing ? "Pause the pictures" : "Play the pictures"; document.documentElement.classList.toggle("quiet", !playing); };
motion.hidden = still;
motion.onclick = () => { playing = !playing; named(); for (const p of pictures) { p.held = false; p.look(); } };
named();

// ---- where your words go

const WAYS = {
  app: ["The model is here", "Internet", "Not needed", "Only you.", "Nothing for a chat. The internet is used when you download a model or use a crypto feature."],
  device: ["The model is here, in your browser", "Internet", "Not needed for the answer", "Only you.", "The model is downloaded once. If you ask about crypto prices, a public price list is loaded. A wallet or token address you write is looked up at public services."],
  server: ["Your browser", "Our server", "The model is here", "Our server, at Cloudflare, because it has to answer. We do not save your message.", "A wallet or token address you write is looked up at public services."],
  shared: ["Your browser", "Their computer", "The model is here", "You and the person who shares the worker.", "Public relays pass the message on. They see internet addresses and times, but not the words."],
};
const flow = $("#flow");
for (const b of all("button", flow)) b.onclick = () => {
  const way = b.dataset.mode;
  flow.dataset.mode = way;
  for (const other of all("button", flow)) other.setAttribute("aria-pressed", other === b);
  ["home", "far", "note", "read", "else"].forEach((id, i) => { $(`#flow-${id}`).textContent = WAYS[way][i]; });
};

// ---- which model fits. The same choice as in the app.

const FITS = [
  ["2 GB", "smollm2-135m", "The smallest and fastest. Often wrong, so only for a first try. Download: 270 MB."],
  ["4 GB", "smollm2-360m", "Small: for short and simple questions. Download: 730 MB."],
  ["8 GB", "qwen3-0.6b", "Smaller and faster, with simpler answers. Download: 1.5 GB."],
  ["16 GB or more", "qwen3-1.7b", "The best answers here. Download: 4.1 GB."],
];
const memory = $("#memory");
const fit = () => {
  const [size, name, text] = FITS[memory.value];
  memory.setAttribute("aria-valuetext", size);
  $("#memory-now").textContent = size;
  $("#fit-text").textContent = text;
  const e = $("#fit-name");
  if (e.textContent === name) return;
  e.textContent = name;
  e.classList.remove("pop"); void e.offsetWidth; e.classList.add("pop");
};
memory.oninput = fit; fit();

// ---- commands: a button to copy, and quieter notes

for (const pre of all("pre")) {
  const text = pre.textContent, code = $("code", pre);
  code.replaceChildren(...text.split(/(\s{2,}# .*)/).map((part) => /^\s{2,}# /.test(part) ? Object.assign(document.createElement("span"), { className: "c", textContent: part }) : part));
  const box = Object.assign(document.createElement("div"), { className: "code" });
  const copy = Object.assign(document.createElement("button"), { type: "button", className: "copy", textContent: "Copy" });
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = "Copied"; } catch { copy.textContent = "Not copied"; }
    setTimeout(() => { copy.textContent = "Copy"; }, 1600);
  };
  pre.tabIndex = 0;
  pre.replaceWith(box);
  box.append(pre, copy);
}

// ---- contents and search

const links = all("#toc nav a"), sections = links.map((a) => $(a.hash)), contents = $("#contents"), toc = $("#toc");
const open = (yes) => { toc.classList.toggle("open", yes); contents.setAttribute("aria-expanded", yes); };
contents.onclick = () => open(!toc.classList.contains("open"));
for (const a of links) a.addEventListener("click", () => open(false));
addEventListener("keydown", (e) => { if (e.key === "Escape" && toc.classList.contains("open")) { open(false); contents.focus(); } });

let current;
const where = () => {
  let i = sections.findLastIndex((s) => s.getBoundingClientRect().top < innerHeight * 0.3);
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) i = sections.length - 1;
  if (i === current) return;
  current = i;
  links.forEach((a, k) => { if (k === i) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  $("#here").textContent = links[i]?.textContent ?? "";
  const side = $("#side"), a = links[i];
  if (a && side.scrollHeight > side.clientHeight && getComputedStyle(contents).display === "none") {
    const at = a.getBoundingClientRect(), box = side.getBoundingClientRect();
    if (at.top < box.top + 40 || at.bottom > box.bottom - 40) side.scrollTop += at.top - box.top - box.height / 2;
  }
};
addEventListener("scroll", where, { passive: true }); where();

const words = sections.map((s) => s.textContent.toLowerCase()), find = $("#find");
find.oninput = () => {
  const wanted = find.value.toLowerCase().split(/\s+/).filter(Boolean);
  links.forEach((a, i) => { a.parentNode.hidden = !wanted.every((w) => words[i].includes(w)); });
  for (const list of all("#toc ul")) list.hidden = list.previousElementSibling.hidden = all("li", list).every((li) => li.hidden);
  $("#none").hidden = links.some((a) => !a.parentNode.hidden);
};
find.onkeydown = (e) => {
  if (e.key !== "Enter") return;
  const first = links.find((a) => !a.parentNode.hidden);
  if (first) { first.click(); find.blur(); }
};
