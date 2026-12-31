// An answer as text with lists and code, as on the page /try/. Only text nodes,
// never HTML.
export const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

function inline(text) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s) =>
    s.length > 2 && s[0] === "`" && s.at(-1) === "`" ? el("code", { textContent: s.slice(1, -1) })
      : s.length > 4 && s.startsWith("**") && s.endsWith("**") ? el("strong", { textContent: s.slice(2, -2) }) : s);
}

export function rich(text) {
  const out = [];
  let list, lines = [];
  const end = () => {
    if (lines.length) out.push(el("p", {}, ...inline(lines.join("\n"))));
    lines = [];
  };
  text.split(/```/).forEach((piece, i) => {
    if (i % 2) {
      end();
      list = null;
      out.push(el("pre", { tabIndex: 0 }, el("code", { textContent: piece.replace(/^[\w+#-]*\n/, "").trimEnd() })));
      return;
    }
    for (const line of piece.split("\n")) {
      const head = /^#{1,6}\s+(.+)/.exec(line);
      const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.+)/.exec(line);
      if (item) {
        end();
        const tag = item[1] ? "OL" : "UL";
        if (list?.tagName !== tag) out.push(list = el(tag, item[1] ? { start: Number(item[1]) } : {}));
        list.append(el("li", {}, ...inline(item[2])));
        continue;
      }
      if (line.trim()) list = null;
      if (head) { end(); out.push(el("h3", {}, ...inline(head[1].replace(/\*\*/g, "")))); }
      else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line) || !line.trim()) end();
      else lines.push(line);
    }
    end();
  });
  return out;
}
