// Small models sometimes fall into a loop at the end of an answer: the same
// words, or picture characters without end.
const PICTURES = /(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f]\s*){16,}$/u;
const AGAIN = /(.{2,80}?)\1{5,}$/su;

/// The answer without the loop at its end, or null when there is none.
export function unlooped(text) {
  const from = Math.max(0, text.length - 600);
  const tail = text.slice(from);
  const pictures = PICTURES.exec(tail);
  if (pictures) return (text.slice(0, from + pictures.index) + [...pictures[0]].slice(0, 2).join("")).trimEnd();
  const again = AGAIN.exec(tail);
  if (again && again[0].length >= (/\p{L}/u.test(again[1]) ? 60 : 120)) return text.slice(0, from + again.index + again[1].length).trimEnd();
  return null;
}
