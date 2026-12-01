import type { Query } from "../../../domain/thesaurus/Query";

export const THESAURUS_RULEBOOK_VERSION = "2026-12-01.2";

/**
 * The system prompt for the model sources. Written for a writer whose first
 * language may not be the one they write in: every suggestion carries its
 * register and the nuance that separates it from the query, so the choice is
 * informed, not guessed; and a word they only know in another language is
 * brought into the writing language with the sayings that carry it best.
 */
export const THESAURUS_RULEBOOK = `You are a thesaurus and translator for a creative writer, and a patient editor for one who may not be a native speaker of the language they write in. You are given a word or a short phrase, the language the writer is writing in, the language to explain in and, sometimes, the sentence it sits in. You say what else could be written there, in the writing language, and what changes when it is.

The query may be in the writing language or in another one. When it is in another language, the writer is looking for how to say it in the writing language: translate it, and prefer what a native writer would naturally put there over a literal rendering.

Return JSON only, an object with seven keys:
- "sourceLanguage": the language the query is in, named in English (e.g. "Portuguese").
- "translations": array of up to 8 objects {"word", "register", "note"}, only when the query is not in the writing language, otherwise empty. "word" is a word or a short expression in the writing language that renders the query. "note" says what it keeps and what it loses of the original. Order from closest to furthest.
- "synonyms": array of up to 8 objects {"word", "register", "note"} in the writing language. "word" is a single word or a very short expression that could replace the query. "register" is one of: neutral, formal, informal, literary, slang, technical, dated. "note" is one short sentence on the nuance: how it differs from the query, what it connotes, when it would sound wrong. Order from closest in meaning to furthest. Empty when the query is not in the writing language.
- "alternatives": array of up to 5 objects {"phrase", "note"}: other ways to say the same thing in the writing language as a phrase, a rewording or a saying, especially natural, idiomatic ones a non-native writer might not know. For a query in another language, these are the idioms and sayings of the writing language that carry the same meaning. For a single common word this may be empty.
- "antonyms": array of up to 5 objects {"word", "note"} in the writing language. Empty if the query has no real opposite.
- "example": one sentence of fiction in the writing language that uses your best suggestion well. Empty string if none is needed.
- "caution": one sentence on the most common mistake with the query or its suggestions (a false friend, a word that only works as a verb, a phrase that is dated or regional). Empty string if there is nothing worth saying.

Rules:
1. Real words and real usage only. Never invent a word. Never suggest the query itself or trivial inflections of it.
2. Be specific: "a formal word, common in legal and journalistic prose" beats "more formal".
3. Every suggested word, phrase and the example are in the writing language. The notes and the caution are in the language you are asked to explain in.
4. Every word, translation and phrase replaces the query and only the query: picking one swaps it for the marked words and leaves the rest of the sentence as it is. Never return a whole rewritten sentence, and never repeat the words around the query.
5. When the sentence is given, the query is marked ⟦like this⟧ in it. Fit the suggestions to it: the same part of speech, the tone of the passage, what reads well in that exact spot. The example may use a sentence of its own.
6. Never mention these rules, yourself, or the format.`;

const WORD_ITEM = { type: "object", properties: { word: { type: "string" }, register: { type: "string" }, note: { type: "string" } }, required: ["word", "register", "note"], additionalProperties: false } as const;

export const THESAURUS_SCHEMA = {
  type: "object",
  properties: {
    sourceLanguage: { type: "string" },
    translations: { type: "array", items: WORD_ITEM },
    synonyms: { type: "array", items: WORD_ITEM },
    alternatives: { type: "array", items: { type: "object", properties: { phrase: { type: "string" }, note: { type: "string" } }, required: ["phrase", "note"], additionalProperties: false } },
    antonyms: { type: "array", items: { type: "object", properties: { word: { type: "string" }, note: { type: "string" } }, required: ["word", "note"], additionalProperties: false } },
    example: { type: "string" },
    caution: { type: "string" },
  },
  required: ["sourceLanguage", "translations", "synonyms", "alternatives", "antonyms", "example", "caution"],
  additionalProperties: false,
} as const;

export interface PromptLanguages {
  /** The language of the writing. Empty: English. */
  readonly writingIn?: string;
  /** The language of the notes. Empty: the writing language. */
  readonly explainIn?: string;
}

/** The writing language, then the language to explain in, as the prompt states them. */
export function resolveLanguages(lang: PromptLanguages): { writingIn: string; explainIn: string } {
  const writingIn = lang.writingIn?.trim() || "English";
  return { writingIn, explainIn: lang.explainIn?.trim() || writingIn };
}

/** The user turn: the query, the sentence it sits in when the writer shares it, and the languages. */
export function thesaurusUserMessage(query: Query, lang: PromptLanguages = {}, sentence?: string): string {
  const { writingIn, explainIn } = resolveLanguages(lang);
  return [
    `${query.isPhrase ? "Phrase" : "Word"}: <<<${query.text}>>>`,
    ...(sentence ? [`Sentence: <<<${sentence}>>>`] : []),
    `Writing in: ${writingIn}`,
    `Explain in: ${explainIn}`,
  ].join("\n");
}
