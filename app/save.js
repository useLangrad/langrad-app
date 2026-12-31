// Hands a file to the person. The installed app on an iPhone has no downloads,
// so there the share window of the phone takes it ("Save to Files").
const link = (file) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

/// "saved", "closed" if the person changed their mind, "tap" if the phone wants
/// one more tap first, or "no" if the phone does not allow it.
export async function save(file, share) {
  if (!share) { link(file); return "saved"; }
  if (!navigator.canShare?.({ files: [file] })) return "no";
  try { await navigator.share({ files: [file] }); return "saved"; } catch (e) {
    return e.name === "AbortError" ? "closed" : e.name === "NotAllowedError" ? "tap" : "no";
  }
}
