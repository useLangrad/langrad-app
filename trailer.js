"use strict";
// The trailer that plays while the page loads: three pictures behind ribbed
// glass, then the logo, then the ribs open and the page is there. The pictures
// are ones the page needs anyway. A click, a key or scrolling skips it.
(function () {
  const root = document.documentElement, box = document.getElementById("trailer");
  if (!root.classList.contains("trailer")) return;
  box.classList.add("plays");
  try { sessionStorage.trailer = 1; } catch {}

  // In seconds
  const CUTS = [.15, 1.05, 1.95], MARK = 2.85, OPEN = 4.1, WIPE = .65, OPENING = 1.15, PATIENCE = 2.5;
  const BLACK = -1, PAGE = -2;
  const lines = [...box.querySelectorAll(".t-lines p")], brand = box.querySelector(".t-brand"), number = box.querySelector(".t-end b"), bar = box.querySelector(".t-end i");
  for (const p of lines) p.innerHTML = p.textContent.split(" ").map((w, i) => `<span style="--i:${i}">${w}</span>`).join(" ");
  brand.firstElementChild.innerHTML = document.querySelector("#logo path").getAttribute("d").split(/(?=M)/).map((d, i) => `<path style="--i:${i}" d="${d}"/>`).join("");

  const glass = makeGlass(box.querySelector("canvas"));
  if (glass) box.classList.add("glass");
  const ready = [false, false, false];
  const font = document.fonts ? document.fonts.load("500 1em Geist").catch(() => {}) : null;
  ["hand", "work", "two"].forEach((name, i) => {
    const picture = new Image();
    picture.src = `img/${name}.webp`;
    // Without a picture the line is shown on black
    Promise.all([picture.decode().then(() => glass && glass.load(i, picture), () => {}), font]).then(() => { ready[i] = true; });
  });

  let time = 0, before = 0, waited = 0, shot = -1, from = BLACK, to = BLACK, since = -9, wipe = WIPE, opened = 0, done;
  window.trailerOver = new Promise(resolve => { done = resolve; });

  const cut = (layer, long) => { from = to; to = layer; since = time; wipe = long; };
  const line = n => lines.forEach((p, i) => { p.classList.toggle("off", i < n && p.classList.contains("on")); p.classList.toggle("on", i === n); });
  function open(skipped) {
    if (opened) return;
    opened = time; line(9);
    const target = document.querySelector("header .brand");
    if (skipped) box.classList.add("skipped");
    else {
      // The logo goes to its place in the bar at the top
      const a = brand.getBoundingClientRect(), b = target.getBoundingClientRect(), small = parseFloat(getComputedStyle(target).fontSize) / parseFloat(getComputedStyle(brand).fontSize);
      target.classList.add("flies");
      brand.animate({ transform: ["none", `translate(${b.left - a.left}px, ${b.top + b.height / 2 - a.top - a.height * small / 2}px) scale(${small})`] }, { duration: OPENING * 1000 - 100, easing: "cubic-bezier(.7, 0, .15, 1)", fill: "forwards" });
    }
    root.classList.add("opening");
    cut(PAGE, skipped ? .7 : OPENING);
    done();
  }
  function end() {
    const target = document.querySelector("header .brand");
    target.classList.remove("flies"); root.classList.remove("trailer"); box.remove();
    if (glass) glass.free();
    for (const kind of skips) removeEventListener(kind, skip);
    setTimeout(() => root.classList.remove("opening"), 1200);
  }
  const skips = ["pointerdown", "keydown", "wheel", "touchmove"], skip = () => open(true);
  for (const kind of skips) addEventListener(kind, skip, { passive: true });
  document.getElementById("skip").onclick = skip;

  function step(now) {
    const passed = Math.min(.1, (now - (before || now)) / 1000);
    before = now;
    const coming = shot + 1;
    if (!opened && coming < 3 && time + passed >= CUTS[coming] && !ready[coming]) {
      waited += passed;                                   // the picture is still on its way
      if (waited > PATIENCE) { shot = 3; time = MARK; }   // too slow: go on to the logo
    } else time += passed;
    if (!opened) {
      if (coming < 3 && shot < 3 && ready[coming] && time >= CUTS[coming]) { shot = coming; cut(shot, WIPE); line(shot); }
      if (time >= MARK && !box.classList.contains("mark")) { shot = 3; cut(BLACK, WIPE); line(9); box.classList.add("mark"); }
      if (time >= OPEN) open(false);
    }
    const share = Math.min(1, time / (OPEN - .5));
    number.textContent = String(Math.round(share * 100)).padStart(3, "0"); bar.style.setProperty("--done", share);
    if (glass) glass.draw(from, to, Math.min(1, (time - since) / wipe), time, box.querySelector(".t-top").offsetHeight);
    if (opened && time - opened >= wipe) return end();
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);

  function makeGlass(canvas) {
    const gl = canvas.getContext("webgl", { antialias: false });
    if (!gl) return null;
    const shader = (kind, text) => { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}"));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
precision highp float;
uniform sampler2D a, b; uniform vec2 size, kind; uniform float part, time, ratio, bar;
float hash(float n){ return fract(sin(n*91.7)*4375.5); }
// One picture like "cover", slowly coming closer, dark towards the bottom
float shot(sampler2D pic, vec2 px, vec2 whole){
  bool tall=whole.y>whole.x;                                            // on a phone the picture hangs from the upper bar
  float wide=max(whole.x/4.,whole.y/3.)*(1.04+.035*time)*(tall?.86:1.); vec2 full=vec2(4,3)*wide, middle=vec2(.5,tall?(whole.y*.5-bar)/full.y:.5-.43*(1.-whole.y/full.y));   // the heads stay in sight
  float c=texture2D(pic,clamp((px-whole*.5)/full+middle,.002,.998)).r, y=px.y/whole.y;
  c*=.82*(1.-.75*smoothstep(.45,1.,y));
  return c*(1.-.35*smoothstep(.3,.75,length(px/whole-.5)));
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/ratio, whole=size/ratio;
  float ribs=floor(clamp(whole.x/34.,12.,46.)), x=px.x/whole.x*ribs, rib=floor(x), u=fract(x);
  float page=step(kind.y,-1.5), middle=abs(rib+.5-ribs*.5)/(ribs*.5);
  float late=mix(rib/ribs,middle,page)*.55+hash(rib+3.)*.12;            // each rib has its moment
  float t=clamp((part-late)/.33,0.,1.); t=t*t*(3.-2.*t);
  float turning=sin(t*3.14159), bent=(u-.5)*turning*whole.x/ribs*3.2;    // a turning rib bends the light
  vec2 seen=px+vec2(bent,0.);
  float inside=step(bar,px.y)*step(px.y,whole.y-bar);
  float old=kind.x<0.?0.:shot(a,seen,whole)*inside, new=kind.y<0.?0.:shot(b,seen,whole)*inside;
  float shown=smoothstep(-.08,.08,t*1.16-.08-abs(u-.5)*2.);             // it opens from its middle
  float c=mix(old,new,shown), edge=turning*pow(abs(u-.5)*2.,3.);
  c+=edge*(.10+.5*c)*mix(inside,1.,page);
  c+=(fract(sin(dot(px+fract(time)*61.,vec2(12.99,78.23)))*43758.5)-.5)*.045*inside*(.2+c);
  float solid=1.-shown*page;
  gl_FragColor=vec4(vec3(clamp(c,0.,1.))*solid,solid);
}`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
    const at = {}, pictures = [];
    for (const name of ["a", "b", "size", "kind", "part", "time", "ratio", "bar"]) at[name] = gl.getUniformLocation(program, name);
    gl.uniform1i(at.a, 0); gl.uniform1i(at.b, 1);
    const show = (place, layer) => { gl.activeTexture(place); gl.bindTexture(gl.TEXTURE_2D, pictures[layer] || null); return pictures[layer] || layer === PAGE ? layer : BLACK; };
    return {
      load(i, picture) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pictures[i] = gl.createTexture());
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
      },
      draw(from, to, part, time, bar) {
        const ratio = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
        gl.uniform2f(at.kind, show(gl.TEXTURE0, from), show(gl.TEXTURE1, to));
        gl.uniform2f(at.size, w, h); gl.uniform1f(at.part, part); gl.uniform1f(at.time, time); gl.uniform1f(at.ratio, ratio); gl.uniform1f(at.bar, bar);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      free() { const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); },
    };
  }
})();
