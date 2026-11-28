/**
 * Enforces structure, not wording — Fish's bracket tags are free-form natural language (see
 * docs/adr/0009-expand-expression-tags-with-structural-validation.md), so there's no fixed list to check
 * Claude's tags against. This only strips what would actually read wrong to Fish's TTS: more than 3 bracket
 * cues in one sentence, a cue long enough to stop reading as a cue, and any stray unmatched `[`/`]`.
 */

const MAX_TAGS_PER_SENTENCE = 3;
const MAX_TAG_LENGTH = 40;

// Markers a kept tag is wrapped in so the final "strip stray brackets" pass
// (which must run after kept tags are chosen) can't also strip the brackets
// it just decided to keep.
const KEPT_TAG_START = "\u0001";
const KEPT_TAG_END = "\u0002";

function sanitizeSentence(sentence: string): string {
  let tagCount = 0;
  const withExcessTagsMarked = sentence.replace(/\[([^[\]]{1,200})\]/g, (match, inner: string) => {
    if (inner.length > MAX_TAG_LENGTH || tagCount >= MAX_TAGS_PER_SENTENCE) {
      return "";
    }
    tagCount += 1;
    return `${KEPT_TAG_START}${inner}${KEPT_TAG_END}`;
  });

  // Anything left is an unmatched bracket — drop the character, not the text around it.
  return withExcessTagsMarked
    .replace(/[[\]]/g, "")
    .replace(new RegExp(KEPT_TAG_START, "g"), "[")
    .replace(new RegExp(KEPT_TAG_END, "g"), "]")
    .replace(/ {2,}/g, " ")
    .trim();
}

export function sanitizeExpressionTags(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .map(sanitizeSentence)
    .join(" ")
    .trim();
}
