// Models for roleplay write what they do between stars: *smiles*. A chat shows
// only what is said. The app has the same rules in `apps/cli/src/adult.rs`.

/// The answer without actions and stars. Until it is `done`, an action that
/// has begun is held back.
export function spoken(text, done) {
  let out = text
    .replace(/^[ \t]*\*[ \t]+/gm, "- ") // a list
    .replace(/\*\*([^*\n]+)\*\*/g, "$1") // bold
    .replace(/\*[^\s*](?:[^*\n]*[^\s*])?\*/g, " ");
  if (!done) {
    const line = out.lastIndexOf("\n") + 1;
    const open = out.indexOf("*", line);
    if (open >= 0) out = out.slice(0, open);
  }
  out = tidy(out);
  // Nothing was said: then better the action than no answer.
  return done && !/\p{L}/u.test(out) ? tidy(text) : out;
}
const tidy = (text) => text
  .replace(/\*/g, "")
  .replace(/[ \t]{2,}/g, " ")
  .replace(/ +([.,!?;:])/g, "$1")
  .replace(/^[ \t]+|[ \t]+$/gm, "")
  .replace(/\n{3,}/g, "\n\n")
  .trim();
