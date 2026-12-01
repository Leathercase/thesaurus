/** Longest context sent with a query, in characters. Enough for a sentence and the one before it. */
export const SENTENCE_MAX = 400;

const LINE_MARKERS = /^\s*(?:>\s*)*(?:[-*+]\s+(?:\[.\]\s+)?|\d+[.)]\s+|#{1,6}\s+)?/;
const SENTENCE_END = /[.!?…]+["'”’»)\]]*\s+/g;

/**
 * The sentence a query sits in, and the one before it, for a model to fit
 * its suggestions to: the span [from, to) of the paragraph (the typed
 * command, or the word picked) is replaced by the query marked ⟦like this⟧,
 * Markdown line markers are dropped, and an overlong sentence is cut around
 * the query.
 */
export function sentenceAround(paragraph: string, from: number, to: number, query: string): string {
  const marked = `⟦${query}⟧`;
  const full = paragraph.slice(0, from) + marked + paragraph.slice(to);
  const lead = Math.min(full.match(LINE_MARKERS)?.[0].length ?? 0, from);
  const text = full.slice(lead);
  const at = from - lead;

  const ends = [...text.matchAll(SENTENCE_END)].map((m) => m.index! + m[0].length).filter((e) => e <= at || e > at + marked.length);
  const before = ends.filter((e) => e <= at);
  const start = before.length >= 2 ? before[before.length - 2]! : 0;
  const end = ends.find((e) => e > at + marked.length) ?? text.length;
  return clip(text.slice(start, end).trim(), marked);
}

function clip(sentence: string, marked: string): string {
  if (sentence.length <= SENTENCE_MAX) return sentence;
  const at = sentence.indexOf(marked);
  const room = Math.max(0, SENTENCE_MAX - marked.length);
  const from = Math.max(0, Math.min(at - Math.floor(room / 2), sentence.length - SENTENCE_MAX));
  const to = from + SENTENCE_MAX;
  return `${from > 0 ? "…" : ""}${sentence.slice(from, to).trim()}${to < sentence.length ? "…" : ""}`;
}
