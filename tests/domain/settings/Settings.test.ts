import { describe, it, expect } from "vitest";
import { DEFAULT_SETTINGS, DEFAULT_TRIGGERS, datamuseApplies, normalizeNotePath, normalizeSettings, normalizeTriggers, sourcesEqual, textToTriggers, triggersToText } from "../../../src/domain/settings/Settings";

describe("normalizeSettings", () => {
  it("returns defaults for nothing, garbage, or the wrong types", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("nope")).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ enabled: "yes", idleMs: "slow", datamuse: 3, ollama: null, claudeCode: "on", language: 1, history: [] })).toEqual(DEFAULT_SETTINGS);
  });
  it("keeps valid values, clamps numbers and drops unknown keys", () => {
    const s = normalizeSettings({ enabled: false, idleMs: 99999, maxPerGroup: 1, datamuse: { enabled: false, apiKey: " k " }, ollama: { enabled: true, model: "llama3" }, language: { explainIn: " Português " }, history: { notePath: "notes/hist", maxEntries: 2 }, bogus: 1 });
    expect(s.enabled).toBe(false);
    expect(s.idleMs).toBe(3000);
    expect(s.maxPerGroup).toBe(3);
    expect(s.datamuse).toEqual({ enabled: false, apiKey: "k" });
    expect(s.ollama).toEqual({ enabled: true, url: DEFAULT_SETTINGS.ollama.url, model: "llama3" });
    expect(s.language).toEqual({ writingIn: "English", explainIn: "Português" });
    expect(s.history).toEqual({ enabled: true, inVaultNote: false, notePath: "notes/hist.md", maxEntries: 50 });
    expect(normalizeSettings({ history: { inVaultNote: true } }).history.inVaultNote).toBe(true);
    expect("bogus" in s).toBe(false);
  });
  it("reads the search scope, defaulting to the story", () => {
    expect(normalizeSettings({ searchScope: "vault" }).searchScope).toBe("vault");
    expect(normalizeSettings({ searchScope: "galaxy" }).searchScope).toBe("story");
  });
  it("has every model off by default, Claude Code on Sonnet with the sentence and web search once it is turned on", () => {
    expect(DEFAULT_SETTINGS.ollama.enabled).toBe(false);
    expect(DEFAULT_SETTINGS.claudeCode).toEqual({ enabled: false, executable: "", model: "sonnet", sendSentence: true, webSearch: true });
    expect(DEFAULT_SETTINGS.language).toEqual({ writingIn: "English", explainIn: "" });
  });
  it("reads Claude Code's settings, keeping an empty executable as \"find it\"", () => {
    const c = normalizeSettings({ claudeCode: { enabled: true, executable: " /opt/claude ", model: " opus ", sendSentence: false, webSearch: false } }).claudeCode;
    expect(c).toEqual({ enabled: true, executable: "/opt/claude", model: "opus", sendSentence: false, webSearch: false });
    expect(normalizeSettings({ claudeCode: { model: "  " } }).claudeCode.model).toBe("sonnet");
  });
  it("carries a settings file from 0.1 over: the old model dropdown becomes the Ollama toggle", () => {
    const s = normalizeSettings({ llm: { provider: "ollama", ollamaUrl: "http://box:11434", ollamaModel: "llama3", explainIn: "Español" } });
    expect(s.ollama).toEqual({ enabled: true, url: "http://box:11434", model: "llama3" });
    expect(s.language.explainIn).toBe("Español");
    expect(normalizeSettings({ llm: { provider: "off" } }).ollama.enabled).toBe(false);
    expect("llm" in s).toBe(false);
  });
  it("lets the new keys win over the old ones", () => {
    expect(normalizeSettings({ llm: { provider: "ollama" }, ollama: { enabled: false } }).ollama.enabled).toBe(false);
  });
});

describe("normalizeTriggers", () => {
  it("sorts longest first, trims, dedupes, drops whitespace and one-character triggers", () => {
    expect(normalizeTriggers(["/th::", " /thesaurus:: ", "/th::", "a", "bad one", 3])).toEqual(["/thesaurus::", "/th::"]);
  });
  it("falls back to defaults when nothing usable is left", () => {
    expect(normalizeTriggers([])).toEqual(DEFAULT_TRIGGERS);
    expect(normalizeTriggers("")).toEqual(DEFAULT_TRIGGERS);
  });
  it("accepts the settings box text", () => {
    expect(normalizeTriggers("/syn::\n/thesaurus::")).toEqual(["/thesaurus::", "/syn::"]);
    expect(triggersToText(["/a::", "/b::"])).toBe("/a::\n/b::");
    expect(textToTriggers("/a::, /b::\n\n")).toEqual(["/a::", "/b::"]);
  });
});

describe("normalizeNotePath", () => {
  it("tidies a vault path and appends .md", () => {
    expect(normalizeNotePath(" \\Creative//History ")).toBe("Creative/History.md");
    expect(normalizeNotePath("x.MD")).toBe("x.MD");
    expect(normalizeNotePath("folder/")).toBeNull();
    expect(normalizeNotePath(4)).toBeNull();
  });
});

describe("equality helpers", () => {
  it("tell when the model or the source set changed", () => {
    const a = DEFAULT_SETTINGS;
    expect(sourcesEqual(a, { ...a, language: { ...a.language, explainIn: "pt" } })).toBe(false);
    expect(sourcesEqual(a, { ...a, language: { ...a.language, writingIn: "Português" } })).toBe(false);
    expect(sourcesEqual(a, { ...a, ollama: { ...a.ollama, model: "llama3" } })).toBe(false);
    expect(sourcesEqual(a, { ...a, claudeCode: { ...a.claudeCode, enabled: true } })).toBe(false);
    expect(sourcesEqual(a, { ...a, claudeCode: { ...a.claudeCode, webSearch: false } })).toBe(false);
    expect(sourcesEqual(a, { ...a, idleMs: 1 })).toBe(true);
    expect(sourcesEqual(a, { ...a, datamuse: { ...a.datamuse, enabled: false } })).toBe(false);
    expect(sourcesEqual(a, { ...a, maxPerGroup: 4 })).toBe(false);
  });
});

describe("datamuseApplies", () => {
  it("asks Datamuse only when it is on and the writing is in English: it knows no other language", () => {
    const en = DEFAULT_SETTINGS;
    expect(datamuseApplies(en)).toBe(true);
    expect(datamuseApplies({ ...en, language: { ...en.language, writingIn: "en-GB" } })).toBe(true);
    expect(datamuseApplies({ ...en, language: { ...en.language, writingIn: " english " } })).toBe(true);
    expect(datamuseApplies({ ...en, language: { ...en.language, writingIn: "Português" } })).toBe(false);
    expect(datamuseApplies({ ...en, language: { ...en.language, writingIn: "  " } })).toBe(true); // a cleared field means English, as in the prompt
    expect(datamuseApplies({ ...en, datamuse: { ...en.datamuse, enabled: false } })).toBe(false);
  });
});
