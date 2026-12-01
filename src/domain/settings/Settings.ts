export interface DatamuseSettings {
  readonly enabled: boolean;
  /** Datamuse is keyless today; when a key becomes required it is sent as a query parameter. Stored in plaintext in data.json. */
  readonly apiKey: string;
}

/** A local model through Ollama. Nothing leaves the machine. */
export interface OllamaSettings {
  readonly enabled: boolean;
  readonly url: string;
  readonly model: string;
}

/** The Claude Code installed on this computer, run once per lookup with the session it is signed in with. */
export interface ClaudeCodeSettings {
  readonly enabled: boolean;
  /** Path to the `claude` program. Empty: look in the usual install places. */
  readonly executable: string;
  /** A Claude Code model alias (`sonnet`, `opus`, `haiku`) or a full model name. */
  readonly model: string;
  /** Send the sentence the word sits in, so the suggestions fit how it is used. */
  readonly sendSentence: boolean;
  /** Let Claude search the web for real usage before it answers. Slower. */
  readonly webSearch: boolean;
}

export interface LanguageSettings {
  /** The language of the writing: what the suggestions are in, and what a word typed in another language is translated into. */
  readonly writingIn: string;
  /** Language the models write their notes in. Empty = the writing language. For writers who think in another language. */
  readonly explainIn: string;
}

export interface HistorySettings {
  readonly enabled: boolean;
  /** Keep the history as a note in the vault (visible, syncs with the notes) instead of a file in the plugin folder. */
  readonly inVaultNote: boolean;
  /** Vault-relative path of that note. */
  readonly notePath: string;
  readonly maxEntries: number;
}

export type SearchScope = "story" | "vault";

export interface PluginSettings {
  /** Master switch: when off, typing the trigger does nothing. */
  readonly enabled: boolean;
  /** Where "where else does this word appear" looks: the note's story (a Creative Writer project) or the whole vault. */
  readonly searchScope: SearchScope;
  /** What the writer types before the word: `/thesaurus::`, `/th::`… Longest match wins. */
  readonly triggers: readonly string[];
  /** Quiet time after the last keystroke before the lookup runs. */
  readonly idleMs: number;
  /** Suggestions shown per group (synonyms, alternatives, antonyms, related). */
  readonly maxPerGroup: number;
  readonly datamuse: DatamuseSettings;
  readonly ollama: OllamaSettings;
  readonly claudeCode: ClaudeCodeSettings;
  readonly language: LanguageSettings;
  readonly history: HistorySettings;
}

export const DEFAULT_TRIGGERS: readonly string[] = ["/thesaurus::", "/th::"];
export const DEFAULT_DATAMUSE: DatamuseSettings = { enabled: true, apiKey: "" };
export const DEFAULT_OLLAMA: OllamaSettings = { enabled: false, url: "http://localhost:11434", model: "qwen2.5:7b" };
export const DEFAULT_CLAUDE_CODE: ClaudeCodeSettings = { enabled: false, executable: "", model: "sonnet", sendSentence: true, webSearch: true };
export const DEFAULT_LANGUAGE: LanguageSettings = { writingIn: "English", explainIn: "" };
export const DEFAULT_HISTORY: HistorySettings = { enabled: true, inVaultNote: false, notePath: "Leathercase Thesaurus/History.md", maxEntries: 500 };

export const DEFAULT_SETTINGS: PluginSettings = {
  enabled: true,
  searchScope: "story",
  triggers: DEFAULT_TRIGGERS,
  idleMs: 700,
  maxPerGroup: 8,
  datamuse: DEFAULT_DATAMUSE,
  ollama: DEFAULT_OLLAMA,
  claudeCode: DEFAULT_CLAUDE_CODE,
  language: DEFAULT_LANGUAGE,
  history: DEFAULT_HISTORY,
};

export const IDLE_RANGE = [200, 3000, 50] as const;
export const PER_GROUP_RANGE = [3, 20, 1] as const;
export const MAX_ENTRIES_RANGE = [50, 5000, 50] as const;

const clampInt = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(v)));
const num = (v: unknown, range: readonly [number, number, number], fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? clampInt(v, range[0], range[1]) : fallback;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v.trim() : fallback);

/**
 * Turns whatever was persisted (possibly from an older version, possibly
 * hand-edited) into a valid settings object. Unknown keys are dropped,
 * wrong types fall back to defaults, numbers are clamped. A 0.1 file kept
 * the local model under `llm` with a provider dropdown; it is read as a
 * fallback for the keys that replaced it.
 */
export function normalizeSettings(raw: unknown): PluginSettings {
  const r = obj(raw);
  const d = obj(r.datamuse), h = obj(r.history), legacy = obj(r.llm);
  const o = { enabled: legacy.provider === "ollama", url: legacy.ollamaUrl, model: legacy.ollamaModel, ...obj(r.ollama) };
  const c = obj(r.claudeCode);
  const lang: Record<string, unknown> = { explainIn: legacy.explainIn, ...obj(r.language) };
  return {
    enabled: bool(r.enabled, DEFAULT_SETTINGS.enabled),
    searchScope: r.searchScope === "vault" ? "vault" : "story",
    triggers: normalizeTriggers(r.triggers),
    idleMs: num(r.idleMs, IDLE_RANGE, DEFAULT_SETTINGS.idleMs),
    maxPerGroup: num(r.maxPerGroup, PER_GROUP_RANGE, DEFAULT_SETTINGS.maxPerGroup),
    datamuse: { enabled: bool(d.enabled, DEFAULT_DATAMUSE.enabled), apiKey: typeof d.apiKey === "string" ? d.apiKey.trim() : "" },
    ollama: { enabled: bool(o.enabled, DEFAULT_OLLAMA.enabled), url: str(o.url, DEFAULT_OLLAMA.url), model: str(o.model, DEFAULT_OLLAMA.model) },
    claudeCode: {
      enabled: bool(c.enabled, DEFAULT_CLAUDE_CODE.enabled),
      executable: typeof c.executable === "string" ? c.executable.trim() : DEFAULT_CLAUDE_CODE.executable,
      model: str(c.model, DEFAULT_CLAUDE_CODE.model),
      sendSentence: bool(c.sendSentence, DEFAULT_CLAUDE_CODE.sendSentence),
      webSearch: bool(c.webSearch, DEFAULT_CLAUDE_CODE.webSearch),
    },
    language: { writingIn: str(lang.writingIn, DEFAULT_LANGUAGE.writingIn), explainIn: typeof lang.explainIn === "string" ? lang.explainIn.trim() : "" },
    history: {
      enabled: bool(h.enabled, DEFAULT_HISTORY.enabled),
      inVaultNote: bool(h.inVaultNote, DEFAULT_HISTORY.inVaultNote),
      notePath: normalizeNotePath(h.notePath) ?? DEFAULT_HISTORY.notePath,
      maxEntries: num(h.maxEntries, MAX_ENTRIES_RANGE, DEFAULT_HISTORY.maxEntries),
    },
  };
}

/** Triggers are trimmed, deduplicated and sorted longest-first so `/thesaurus::` is tried before `/th::`. Empty list falls back to defaults. */
export function normalizeTriggers(raw: unknown): readonly string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? textToTriggers(raw) : [];
  const clean = [...new Set(list.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter((t) => t.length >= 2 && !/\s/.test(t)))];
  return clean.length ? clean.sort((a, b) => b.length - a.length || a.localeCompare(b)) : DEFAULT_TRIGGERS;
}

/** Trigger list as the settings box shows it: one per line. */
export const triggersToText = (triggers: readonly string[]): string => triggers.join("\n");
export const textToTriggers = (text: string): string[] => text.split(/[\n,]/).map((t) => t.trim()).filter(Boolean);

/** A vault-relative markdown path: trimmed, forward slashes, no leading slash, `.md` appended if missing; null when unusable. */
export function normalizeNotePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let p = raw.trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+/g, "/");
  if (!p || p.endsWith("/")) return null;
  if (!/\.md$/i.test(p)) p += ".md";
  return p;
}

const shallowEqual = <T extends object>(a: T, b: T): boolean => (Object.keys(a) as (keyof T)[]).every((k) => a[k] === b[k]);

/** True when settings changes would make a shown answer stale (a different set of sources, model or language). */
export function sourcesEqual(a: PluginSettings, b: PluginSettings): boolean {
  return shallowEqual(a.datamuse, b.datamuse) && shallowEqual(a.ollama, b.ollama) && shallowEqual(a.claudeCode, b.claudeCode)
    && shallowEqual(a.language, b.language) && a.maxPerGroup === b.maxPerGroup;
}

/** Datamuse is an English thesaurus: it is asked only when it is on and the writing is in English. */
export function datamuseApplies(s: PluginSettings): boolean {
  return s.datamuse.enabled && /^(english|en(-[a-z]+)?)$/i.test(s.language.writingIn.trim() || DEFAULT_LANGUAGE.writingIn);
}
