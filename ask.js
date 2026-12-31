// The question box of the home page. It answers nothing itself: the text goes
// to the page Try it, in sessionStorage and never in the address, which would
// end up in the history and in logs.
import { KEY, PHRASE, addressIn, phraseIn } from "./try/address.js";

const form = document.getElementById("ask"), text = document.getElementById("question");
const send = document.getElementById("ask-send"), wrong = document.getElementById("ask-wrong");

const tell = (words) => { wrong.textContent = words; wrong.hidden = !words; };
const ready = () => { send.disabled = !text.value.trim(); };

text.oninput = () => { tell(""); ready(); };
text.onkeydown = (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  form.requestSubmit();
};
form.querySelector(".ask-box").onclick = (e) => { if (!e.target.closest("button")) text.focus(); };
for (const idea of form.querySelectorAll(".ask-ideas button")) idea.onclick = () => {
  text.value = idea.dataset.fill ?? idea.textContent;
  tell("");
  ready();
  text.focus();
};

// Not handed on and not kept: a secret leaves the field too.
const refuse = (words) => {
  text.value = "";
  ready();
  tell(words);
  text.focus();
};
let checking = false;
form.onsubmit = async (e) => {
  e.preventDefault();
  const question = text.value.trim();
  if (!question || checking) return;
  if (addressIn(question)?.secret) return refuse(KEY);
  if (navigator.onLine === false) return tell("You are offline, so the question was not sent. It is still in the field: send it again when the internet is back.");
  checking = true;
  try {
    if (await phraseIn(question)) return refuse(PHRASE);
  } catch (e) {
    return tell(e.message); // the list of words did not load: nothing is sent unchecked
  } finally {
    checking = false;
  }
  try {
    sessionStorage.setItem("langrad-ask", question);
  } catch {
    tell("This browser does not let the page hand your question on. Open Try it in the menu and ask there.");
    return;
  }
  location.href = "try/";
};
// Coming back to this page, the field still holds the text and the button must match it.
addEventListener("pageshow", ready);
ready();
