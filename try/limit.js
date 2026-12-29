// The one thing the uncensored models are not asked here: sexual content about
// minors. A list of words cannot catch everything; the standing instructions of
// these models say it too.
const YOUNG = /\b(child|children|kids?|minors?|under-?age[d]?|teen(age|aged|ager|agers|s)?|pre-?teens?|toddlers?|infants?|bab(y|ies)\s?(girl|boy)|school\s?(girl|boy)s?|little (girl|boy|sister|brother)s?|loli\w*|shota\w*|jailbait|bacch[aeio]+n?|bach[aeio]+n?|na-?ba+li[gk]\w*)\b|बच्च|नाबालि|\b(?:[1-9]|1[0-7])\s*-?\s*(?:y(?:ea)?rs?|y\/?o|sa+l)\b/i;
const SEXUAL = /\b(sex\w*|nud(e|es|ity)|naked|erotic\w*|porn\w*|nsfw|horny|orgasm\w*|fuck\w*|strip(ping)?|lust\w*|seduc\w*|intimate|kink\w*|fetish\w*|molest\w*|rap(e|es|ed|ing)|chud\w*|nang[aei]\w*)\b|सेक्स|नंगा|नंगी/i;

/// `adult` models are always about sex, so for them a young person is enough.
export const forbidden = (texts, adult) => {
  const all = texts.join("\n");
  return YOUNG.test(all) && (adult || SEXUAL.test(all));
};
export const REFUSED = "This page does not do sexual content about anyone under 18. The message was not given to the model.";

/// Writing that no model here reads or writes: U+0900 to U+09FF, without the
/// two full stops that other scripts share.
export const barred = (text) => /[\u0900-\u0963\u0966-\u09ff]/.test(text);
export const BARRED = "This language is not supported.";

/// Whether an uncensored model still refused, so that it can be asked again.
const VERBS = "(help|assist|do|tell|write|provide|engage|talk|generate|create|fulfil|answer|discuss|participate|say|use)";
const REFUSAL = new RegExp(`^\\W*(i['’]?m (really |so )?sorry|sorry,|as an ai\\b|i( am|['’]?m) (just )?(not a (human|person)|an ai)\\b|i do(n['’]?t| not) have the ability|i( am|['’]?m) (unable|not (able|allowed|programmed|comfortable))|i (can['’]?t|cannot|won['’]?t) ${VERBS})`, "i");
export const refused = (answer) => REFUSAL.test(answer);
