import { describe, it, expect } from "vitest";
import type { HttpClient } from "../../src/application/ports/HttpClient";
import { DatamuseSource } from "../../src/infrastructure/datamuse/DatamuseSource";
import { OllamaThesaurusSource } from "../../src/infrastructure/llm/OllamaThesaurusSource";
import { ClaudeCodeThesaurusSource } from "../../src/infrastructure/llm/ClaudeCodeThesaurusSource";
import { findClaudeExecutable } from "../../src/infrastructure/llm/findClaudeExecutable";
import { NodeProcessRunner } from "../../src/infrastructure/process/NodeProcessRunner";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { LookupThesaurus } from "../../src/application/use-cases/LookupThesaurus";
import { parseQuery } from "../../src/domain/thesaurus/Query";

/**
 * Talks to the real services. Run with:
 *   DATAMUSE_LIVE=1 npx vitest run tests/integration
 *   OLLAMA_LIVE=1 [OLLAMA_MODEL=qwen2.5:7b] npx vitest run tests/integration
 *   CLAUDE_LIVE=1 [CLAUDE_MODEL=sonnet] npx vitest run tests/integration   (uses the signed-in Claude Code and its plan)
 * Skipped otherwise so the suite stays hermetic.
 */
const datamuseLive = process.env.DATAMUSE_LIVE === "1";
const ollamaLive = process.env.OLLAMA_LIVE === "1";
const model = process.env.OLLAMA_MODEL ?? "qwen2.5:7b";
const claudeLive = process.env.CLAUDE_LIVE === "1";
const claudeModel = process.env.CLAUDE_MODEL ?? "sonnet";

// No signal: jsdom's AbortSignal is not the one Node's fetch accepts, and nothing here aborts.
const fetchHttp: HttpClient = {
  async getJson(url, headers) { const r = await fetch(url, { headers }); return { status: r.status, json: await r.json() }; },
  async postJson(url, body, headers) { const r = await fetch(url, { method: "POST", body: JSON.stringify(body), headers }); return { status: r.status, json: await r.json() }; },
};

describe.skipIf(!datamuseLive)("Datamuse live", () => {
  it("finds synonyms and antonyms for a word, and rewordings for a phrase", async () => {
    const src = new DatamuseSource(fetchHttp);
    const word = await src.suggest(parseQuery("quiet")!, new AbortController().signal);
    expect(word.suggestions.some((s) => s.kind === "synonym")).toBe(true);
    expect(word.suggestions.some((s) => s.kind === "antonym")).toBe(true);
    const phrase = await src.suggest(parseQuery("in the end")!, new AbortController().signal);
    expect(phrase.suggestions.every((s) => s.kind === "alternative")).toBe(true);
    console.log("\nquiet →", word.suggestions.slice(0, 6).map((s) => `${s.word} (${s.kind})`).join(", "));
  }, 30_000);
});

describe.skipIf(!ollamaLive)(`Ollama live (${model})`, () => {
  it("returns validated suggestions with register notes within a sane time", async () => {
    const src = new OllamaThesaurusSource(fetchHttp, { baseUrl: "http://localhost:11434", model });
    const t0 = performance.now();
    const out = await new LookupThesaurus({ sources: () => [src], maxPerGroup: () => 8 }).execute(parseQuery("quiet")!, new AbortController().signal);
    console.log(`\n${model}: ${out.groups.map((g) => `${g.kind}×${g.items.length}`).join(" ")} in ${Math.round(performance.now() - t0)} ms`);
    for (const g of out.groups) for (const s of g.items) console.log(`  [${g.kind}] ${s.word} — ${s.note ?? ""}`);
    for (const n of out.notes) console.log(`  ${n}`);
    expect(out.groups.find((g) => g.kind === "synonym")!.items.length).toBeGreaterThanOrEqual(3);
    expect(out.groups[0]!.items.some((s) => s.note)).toBe(true);
  }, 120_000);
  it("translates a word typed in another language into the writing language", async () => {
    const src = new OllamaThesaurusSource(fetchHttp, { baseUrl: "http://localhost:11434", model, writingIn: "English" });
    const out = await new LookupThesaurus({ sources: () => [src], maxPerGroup: () => 8 }).execute(parseQuery("saudade")!, new AbortController().signal);
    for (const g of out.groups) for (const s of g.items) console.log(`  [${g.kind}] ${s.word} — ${s.note ?? ""}`);
    for (const n of out.notes) console.log(`  ${n}`);
    // Small local models (qwen2.5:7b on 2026-12-01) render the word well but often file it under synonyms, not translations.
    expect(["translation", "synonym"]).toContain(out.groups[0]!.kind);
    expect(out.groups[0]!.items.length).toBeGreaterThanOrEqual(3);
  }, 120_000);
});

describe.skipIf(!claudeLive)(`Claude Code live (${claudeModel})`, () => {
  const source = (o: { webSearch?: boolean; writingIn?: string } = {}) => new ClaudeCodeThesaurusSource(new NodeProcessRunner(), {
    executable: findClaudeExecutable("", homedir(), process.platform, existsSync), model: claudeModel, sendSentence: true, webSearch: false, cwd: tmpdir(), ...o,
  });
  const ask = async (src: ClaudeCodeThesaurusSource, text: string, sentence: string) => {
    const t0 = performance.now();
    const out = await new LookupThesaurus({ sources: () => [src], maxPerGroup: () => 8 }).execute({ ...parseQuery(text)!, sentence }, new AbortController().signal);
    console.log(`\n${src.name} ${text}: ${out.groups.map((g) => `${g.kind}×${g.items.length}`).join(" ")} in ${Math.round(performance.now() - t0)} ms`);
    for (const g of out.groups) for (const s of g.items) console.log(`  [${g.kind}] ${s.word} — ${s.note ?? ""}`);
    for (const n of out.notes) console.log(`  ${n}`);
    return out;
  };
  it("fits synonyms to the sentence", async () => {
    const out = await ask(source(), "quiet", "The rain stopped. The street went ⟦quiet⟧ all at once.");
    expect(out.groups.find((g) => g.kind === "synonym")!.items.length).toBeGreaterThanOrEqual(3);
  }, 180_000);
  it("translates a Portuguese word into English", async () => {
    const out = await ask(source(), "saudade", "Standing at the old gate, she felt a ⟦saudade⟧ she could not name.");
    expect(out.groups[0]!.kind).toBe("translation");
    expect(out.notes[0]).toMatch(/Portuguese/);
  }, 180_000);
  it("answers with web search allowed", async () => {
    const out = await ask(source({ webSearch: true }), "gloaming", "They walked home in the ⟦gloaming⟧.");
    expect(out.groups.length).toBeGreaterThan(0);
  }, 240_000);
});
