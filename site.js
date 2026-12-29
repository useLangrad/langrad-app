"use strict";
// Where the files are. The names stay the same in every release.
const files = "https://github.com/useLangrad/langrad-app/releases/latest/download/";
for (const a of document.querySelectorAll("[data-file]")) a.href = files + a.dataset.file;

// Mark the visitor's own system. The others stay a click away.
const about = navigator.userAgent;
const phone = /Android|iPhone|iPad|iPod/.test(about) || (/Macintosh/.test(about) && navigator.maxTouchPoints > 1);
const mine = phone ? "" : /Windows/.test(about) ? "windows" : /Macintosh/.test(about) ? "mac" : /Linux|X11/.test(about) ? "linux" : "";
document.getElementById("phone").hidden = !phone;
if (mine) {
  const card = document.getElementById(mine);
  card.classList.add("mine");
  card.querySelector("h3").append(Object.assign(document.createElement("small"), { textContent: "Your system" }));
  document.getElementById("help-" + mine).open = true;
}
