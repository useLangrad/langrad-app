import { chat } from "./chat.js";
import { lessons } from "./lessons.js";
import { where } from "./where.js";

const $ = (id) => document.getElementById(id);
const all = (what) => document.querySelectorAll(what);
const { phone, inside } = where(navigator.userAgent, navigator.maxTouchPoints);
// Opened from the icon, not in a browser.
const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

// ---- what is on the screen

// It is all in the history: { room, sheet }, without a room the install
// screen. So "back" closes a sheet first and then returns to the last tab.
const now = () => history.state ?? (installed ? { room: "chat" } : {});
const go = (next) => { history.pushState(next, ""); show(); };

function show() {
  const { room, sheet } = now();
  $("door").hidden = !!room;
  $("app").hidden = !room;
  for (const s of all("#rooms > section")) s.hidden = s.id !== room;
  for (const b of all("[data-room]")) b.ariaCurrent = b.dataset.room === room ? "page" : null;
  if (room) $("title").textContent = $(room).dataset.name;
  for (const d of all("dialog")) {
    if (d.id === sheet && !d.open) d.showModal();
    if (d.id !== sheet && d.open) d.close();
  }
  if (sheet === "settings") settings();
  tabs.shown(room);
  talk.shown(room);
}
const version = document.querySelector("meta[name=version]").content;
/// Tells the helper that the new "page", "teach" or "chat" runs, so that the old copy can go.
const works = (what) => navigator.serviceWorker?.controller?.postMessage({ works: what, version });
const tabs = lessons({ go, now, phone, installed, works });
const talk = chat({ go, now, works });
$("to-teach").onclick = () => go({ room: "teach" });
addEventListener("popstate", () => { leaving = false; show(); });
for (const b of all("[data-room]")) b.onclick = () => { if (now().room !== b.dataset.room) go({ room: b.dataset.room }); };
for (const b of all("[data-here]")) b.onclick = () => go({ room: "chat" });
// A sheet is closed by going back, so that the two never disagree.
let leaving = false;
function close() {
  if (!now().sheet || leaving) return;
  leaving = true;
  history.back();
}
for (const d of all("dialog")) {
  d.onclick = (e) => { if (e.target === d || e.target.closest("[data-close]")) close(); };
  d.oncancel = (e) => { e.preventDefault(); close(); };
  d.onclose = () => { if (now().sheet === d.id) close(); }; // the browser closed it on its own
}

// ---- on the phone

for (const part of all("[data-for]")) part.hidden = part.dataset.for !== (!phone ? "computer" : inside ? "inside" : "phone");
$("open-in").textContent = `Open this page in ${phone === "android" ? "Chrome" : "Safari"} to add Langrad to your home screen.`;

let offer; // the browser's own install window, where there is one
addEventListener("beforeinstallprompt", (e) => {
  if (!phone) return;
  e.preventDefault();
  offer = e;
});
addEventListener("appinstalled", () => {
  $("add").hidden = true;
  $("added").textContent = "Langrad is on your home screen.";
});
$("add").onclick = async () => {
  if (!offer) return go({ ...now(), sheet: `steps-${phone}` });
  const mine = offer;
  offer = undefined; // each one opens once; after a "no" the browser may send another
  await mine.prompt();
};

for (const b of all("[data-copy]")) b.onclick = async () => {
  b.textContent = await navigator.clipboard.writeText("https://langrad.com/app/").then(() => "Copied", () => "Could not copy");
  setTimeout(() => { b.textContent = "Copy link"; }, 1500);
};

// ---- the keyboard

// On an iPhone it covers the page instead of making it smaller.
const seen = window.visualViewport;
if (phone === "iphone" && seen) {
  const fit = () => {
    const covered = innerHeight - seen.height > 120 && seen.scale === 1;
    document.body.style.height = covered ? `${seen.height}px` : "";
    document.body.classList.toggle("typing", covered);
    if (covered) { scrollTo(0, 0); document.activeElement?.scrollIntoView?.({ block: "nearest" }); }
  };
  seen.addEventListener("resize", fit);
}

// ---- settings

async function settings() {
  $("version").textContent = version;
  const { usage } = await navigator.storage?.estimate?.().catch(() => ({})) ?? {};
  $("used").textContent = usage === undefined ? "This browser does not say" : usage < 1e5 ? "Less than 0.1 MB" : `${(usage / 1e6).toFixed(1)} MB`;
}
$("set").onclick = () => go({ ...now(), sheet: "settings" });

// ---- without internet, and new versions

const news = () => { $("news").firstElementChild.hidden = false; };
async function keep() {
  const worker = navigator.serviceWorker;
  let pressed = false;
  let had = !!worker.controller;
  worker.addEventListener("controllerchange", () => {
    if (pressed) return location.reload();
    if (had) news(); // restarted in another window; this one still shows the old version
    had = true;
  });
  const kept = await worker.register("sw.js", { updateViaCache: "none" });
  const look = (next) => {
    const ready = () => { if (next.state === "installed" && worker.controller) news(); };
    next.addEventListener("statechange", ready);
    ready();
  };
  if (kept.waiting) look(kept.waiting);
  if (kept.installing) look(kept.installing);
  kept.addEventListener("updatefound", () => look(kept.installing));
  $("restart").onclick = () => {
    if (tabs.busy() || talk.busy()) { $("news-more").textContent = "Your AI is busy. Press Restart when it has finished."; return; }
    pressed = true;
    if (kept.waiting) kept.waiting.postMessage("restart"); else location.reload();
  };
  // An app on the home screen can stay open for days.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kept.update().catch(() => {}); });
}
if (navigator.serviceWorker) keep().catch((e) => console.warn("The app will not open without internet:", e.message));

show();
works("page");
