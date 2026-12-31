"use strict";
const $ = (what, from = document) => from.querySelector(what), all = (what, from = document) => [...from.querySelectorAll(what)];
const root = document.documentElement.classList;
if (!window.trailerOver) root.remove("trailer");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Where the files are. The names stay the same in every release.
const files = "https://github.com/useLangrad/langrad-app/releases/latest/download/";
for (const a of all("[data-file]")) a.href = files + a.dataset.file;

// Mark the visitor's own system. The others stay a click away.
const about = navigator.userAgent;
const phone = /Android|iPhone|iPad|iPod/.test(about) || (/Macintosh/.test(about) && navigator.maxTouchPoints > 1);
const mine = phone ? "" : /Windows/.test(about) ? "windows" : /Macintosh/.test(about) ? "mac" : /Linux|X11/.test(about) ? "linux" : "";
$("#phone").hidden = !phone; root.toggle("phone", phone);
// The downloads do not work on a phone, so there the card of the phone app comes first.
if (phone) { const card = $("#handheld"); card.classList.add("mine"); card.parentNode.prepend(card); }
if (mine) {
  const card = $("#" + mine), get = $(".get", card);
  card.classList.add("mine");
  $("#first").textContent = "Download for " + $("h3", card).textContent;
  $("#first").href = get.href;
  $("h3", card).append(Object.assign(document.createElement("small"), { textContent: "Your system" }));
  $("#help-" + mine).open = true;
}

// Menu on small screens
const burger = $("#burger"), menu = $("#menu");
const show = open => { root.toggle("menu", open); menu.classList.toggle("open", open); burger.setAttribute("aria-expanded", open); };
burger.onclick = () => show(!menu.classList.contains("open"));
menu.onclick = e => { if (e.target.closest("a")) show(false); };
addEventListener("keydown", e => { if (e.key === "Escape" && menu.classList.contains("open")) { show(false); burger.focus(); } });
all("#menu a").forEach((a, i) => a.style.setProperty("--i", i));
matchMedia("(max-width: 900px)").addEventListener("change", () => show(false));
const line = () => $("header").classList.toggle("down", scrollY > 20);
addEventListener("scroll", line, { passive: true }); line();

// Headings: one span for each word
for (const h of all("h2")) {
  const words = h.textContent.split(" ").map((w, i) => {
    const e = Object.assign(document.createElement("span"), { className: "word", textContent: w });
    e.style.setProperty("--i", i);
    return e;
  });
  h.replaceChildren(...words.flatMap((e, i) => i ? [" ", e] : [e]));
}
all("#log li, .stack article").forEach(e => e.style.setProperty("--i", [...e.parentNode.children].indexOf(e)));
all(".bento .rise, .systems .rise").forEach(e => e.style.setProperty("--i", [...e.parentNode.children].indexOf(e) % (e.closest(".systems") ? 2 : 3)));

// The wheel moves the page with some weight. Fingers and keys keep the way of
// their own system, and so does everyone who wants no motion.
if (!still) {
  let goal = 0, now = 0, before = 0, moving = 0;
  const step = time => {
    const passed = Math.min(.05, (time - before) / 1000); before = time;
    now += (goal - now) * (1 - Math.exp(-passed * 9));
    if (Math.abs(goal - now) < .4) { now = goal; moving = 0; } else moving = requestAnimationFrame(step);
    scrollTo({ top: now, behavior: "instant" });
  };
  const stop = () => { cancelAnimationFrame(moving); moving = 0; };
  const go = to => {
    goal = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, to));
    if (!moving) { now = scrollY; before = performance.now(); moving = requestAnimationFrame(step); }
  };
  addEventListener("wheel", e => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || root.contains("menu") || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    go((moving ? goal : scrollY) + e.deltaY * (e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? innerHeight : 1));
  }, { passive: false });
  for (const kind of ["pointerdown", "keydown", "touchstart"]) addEventListener(kind, stop, { passive: true });

  // Large buttons lean towards the pointer, cards are lit where it is
  if (matchMedia("(hover: hover)").matches) {
    for (const b of all(".big")) {
      b.addEventListener("pointermove", e => { const r = b.getBoundingClientRect(); b.style.translate = `${(e.clientX - r.left - r.width / 2) * .16}px ${(e.clientY - r.top - r.height / 2) * .28}px`; });
      b.addEventListener("pointerleave", () => { b.style.translate = ""; });
    }
    for (const c of all(".bento article, .systems li")) c.addEventListener("pointermove", e => { const r = c.getBoundingClientRect(); c.style.setProperty("--mx", e.clientX - r.left + "px"); c.style.setProperty("--my", e.clientY - r.top + "px"); });
  }
}

function count(e) {
  const to = +e.dataset.count, start = performance.now();
  const step = now => { const t = Math.min(1, (now - start) / 1600); e.textContent = Math.round(to * (1 - (1 - t) ** 4)); if (t < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const seen = new IntersectionObserver(list => {
  for (const { isIntersecting, target } of list) if (isIntersecting) {
    seen.unobserve(target); target.classList.add("in");
    if (target.dataset.count && !still) count(target);
  }
}, { rootMargin: "0px 0px -12% 0px" });
// Nothing on the page starts to move while the trailer still covers it
(window.trailerOver || Promise.resolve()).then(() => all("h2, .rise, [data-count]").forEach(e => seen.observe(e)));

// The repair and the approval can be tried
const answer = (state, text) => { $("#runstate").textContent = state; $("#ask").textContent = text; };
$("#use").onclick = () => answer("Change used", "Done. In the app you can undo it at any time.");
$("#refuse").onclick = () => answer("Refused", "Nothing was changed.");
for (const b of all("[data-say]")) b.onclick = () => { $(".said").textContent = b.dataset.say; };

// The field of dots
const hot = [7, 20, 21, 34, 45, 58, 63, 76];
for (let i = 0; i < 84; i++) {
  const dot = document.createElement("i");
  if (hot.includes(i)) { dot.className = "hot"; dot.style.setProperty("--d", -(i % 7) * .5 + "s"); }
  $("#dots").append(dot);
}

// Models: sizes in MB as downloaded, with 8 bits, with 4 bits. Those for speech
// and pictures have no smaller copies, and the Llama ones already are such. The last word is shown beside the name.
const models = [
  ["qwen3-1.7b", "The best answers here", 4100, 1800, 1100],
  ["qwen3-0.6b", "Faster, simpler answers", 1500, 645, 424],
  ["qwen3-1.7b-uncensored", "Refuses far less. For adults", 3453, 1800, 1100, "18+"],
  ["llama-3.2-1b-roleplay", "Adult roleplay and flirting. Built with Llama", 1123, 0, 0, "18+"],
  ["llama-3.2-1b-dominatrix", "Adult chat, stricter tone. Built with Llama", 1123, 0, 0, "18+"],
  ["qwen2.5-coder-0.5b", "Questions about programming", 988, 532, 353],
  ["smollm2-360m", "Older computers", 724, 386, 229],
  ["smollm2-135m", "Trying it out", 269, 145, 92],
  ["whisper-small", "Turns speech into text", 968, 0, 0, "Speech"],
  ["sdxs-512", "Makes pictures from a description", 1767, 0, 0, "Pictures"],
];
$("#which").innerHTML = models.map(([name, , , , , kind], i) => `<label><input type="radio" name="model" value="${i}"${i ? "" : " checked"}><span>${name}${kind ? `<small>${kind}</small>` : ""}</span></label>`).join("");
const written = mb => mb >= 1000 ? (mb / 1000).toFixed(1) + " GB" : Math.round(mb) + " MB";
let shown = 0, run = 0;
function choose() {
  const model = models[$("[name=model]:checked").value], bits = model[3] ? +$("[name=bits]:checked").value : 0, to = model[2 + bits], from = shown || to, start = performance.now(), me = ++run;
  $("#good").textContent = model[1];
  $(".switch").style.visibility = model[3] ? "" : "hidden";
  $("#sizenote").textContent = bits ? `on your disk, made from a download of ${written(model[2])}` : "to download, once";
  $("#meter").style.width = Math.max(2, to / 41) + "%";
  shown = to;
  const step = now => { if (me !== run) return; const t = still ? 1 : Math.min(1, Math.max(0, now - start) / 500); $("#size").textContent = written(from + (to - from) * (1 - (1 - t) ** 3)); if (t < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
$("#models").addEventListener("change", choose); choose();

// The picture at the top, seen through ribbed glass. The glass bends where the
// pointer is. Without WebGL the finished picture behind it stays.
(function () {
  const canvas = $("#glass"), gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl) return;
  const shader = (kind, text) => { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
precision highp float;
uniform sampler2D pic; uniform vec2 size, mouse; uniform float time, force, ratio;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y)*2.-1.; }
void main(){
  vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/ratio, whole=size/ratio, at=px/whole;
  float near=exp(-dot(px-mouse,px-mouse)/42000.)*force, bend=pow(at.x,2.2);
  float warp=noise(px*vec2(.031,.0045))*.45+noise(px*vec2(.0073,.0083)+time*.05)*(.25+1.4*bend)
    +sin(px.y/19.+px.x/160.+noise(px*.004)*3.+time*.35)*(.06+.34*bend+near*.5);
  float rib=px.x/13.+warp, u=fract(rib)*2.-1.;
  bool tall=whole.y>whole.x; if(tall) px.y+=whole.y*.02;                       // on a phone the head is above the words
  vec2 to=px+vec2((u*15.+u*u*u*14.)*(1.+near*2.2)+noise(px*.05)*4.,noise(px*.06)*5.)*(tall?.5:1.);
  to.x+=sin(time*.22)*10.+(mouse.x-whole.x*.5)*.018*force;
  float wide=max(whole.x/16.,whole.y/9.)*(tall?.76:1.); vec2 full=vec2(16,9)*wide;           // like "cover"
  vec2 uv=clamp((to-vec2((whole.x-full.x)*.62,0.))/full,.002,.998);
  float c=texture2D(pic,uv).r, ridge=cos(rib*6.28318);
  c*=1.+.14*ridge+near*.35;
  c=pow(clamp((c-.03)*1.08,0.,1.),1.05)*.86;
  c+=(hash(px+fract(time)*61.)-.5)*.05*(.35+c);
  gl_FragColor=vec4(vec3(c),1);
}`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
  const at = name => gl.getUniformLocation(program, name), places = { size: at("size"), mouse: at("mouse"), time: at("time"), force: at("force"), ratio: at("ratio") };
  let ratio = 1, visible = true, ready = false, waiting = 0, x = 0, y = 0, tx = 0, ty = 0, force = 0, wanted = 0;
  function draw(now) {
    waiting = 0;
    if (!ready || !visible) return;
    if (root.contains("trailer") && !root.contains("opening")) return next();
    x += (tx - x) * .07; y += (ty - y) * .07; force += (wanted - force) * .05;
    gl.uniform2f(places.size, canvas.width, canvas.height); gl.uniform2f(places.mouse, x, y);
    gl.uniform1f(places.time, still ? 0 : now / 1000 % 3600); gl.uniform1f(places.force, force); gl.uniform1f(places.ratio, ratio);
    gl.drawArrays(gl.TRIANGLES, 0, 3); canvas.classList.add("on");
    if (!still) next();
  }
  const next = () => { waiting ||= requestAnimationFrame(draw); };
  function fit() {
    ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(canvas.clientWidth * ratio); canvas.height = Math.round(canvas.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height); next();
  }
  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) next(); }).observe(canvas);
  canvas.addEventListener("webglcontextlost", () => { ready = false; canvas.classList.remove("on"); });
  if (!still) {
    canvas.parentNode.addEventListener("pointermove", e => { const r = canvas.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; if (!wanted && force < .05) { x = tx; y = ty; } wanted = 1; });
    canvas.parentNode.addEventListener("pointerleave", () => { wanted = 0; });
  }
  const picture = new Image();
  picture.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
    ready = true; next();
  };
  picture.src = "img/person-smooth.webp";
})();

// Copy the contract address of the token
for (const button of document.querySelectorAll("button[data-copy]")) {
  const at = document.getElementById(button.dataset.copy);
  if (!at) continue;
  button.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(at.textContent.trim()); button.textContent = "Copied"; }
    catch { getSelection().selectAllChildren(at); button.textContent = "Selected: copy it now"; }
    setTimeout(() => { button.textContent = "Copy"; }, 2500);
  });
}
