import { describe, it, expect } from "vitest";
import type { ProcessOutcome, ProcessRunner, RunOptions } from "../../../src/application/ports/ProcessRunner";
import { ClaudeCodeThesaurusSource, type ClaudeCodeConfig } from "../../../src/infrastructure/llm/ClaudeCodeThesaurusSource";
import { THESAURUS_RULEBOOK, THESAURUS_SCHEMA } from "../../../src/infrastructure/llm/prompts/thesaurusRulebook";
import { parseQuery } from "../../../src/domain/thesaurus/Query";
import { CLAUDE_NOT_LOGGED_IN, claudeOk, MODEL_ANSWER } from "./fixtures";

interface Run { command: string; args: readonly string[]; options: RunOptions }

class FakeRunner implements ProcessRunner {
  runs: Run[] = [];
  constructor(private readonly outcome: (run: Run) => ProcessOutcome | Promise<ProcessOutcome>) {}
  async run(command: string, args: readonly string[], options: RunOptions) {
    const run = { command, args, options };
    this.runs.push(run);
    return this.outcome(run);
  }
}

const config: ClaudeCodeConfig = { executable: "/home/user/.local/bin/claude", model: "sonnet", sendSentence: true, webSearch: false, writingIn: "English", cwd: "/tmp" };
const exited = (stdout: string, code = 0, stderr = ""): ProcessOutcome => ({ kind: "exited", code, stdout, stderr });
const sig = () => new AbortController().signal;
const quiet = { ...parseQuery("quiet")!, sentence: "The house was ⟦quiet⟧." };
const flag = (args: readonly string[], name: string) => args[args.indexOf(name) + 1];

describe("ClaudeCodeThesaurusSource", () => {
  describe("Given Claude Code is installed and signed in", () => {
    it("runs it once, headless, with the rulebook as the whole system prompt, the schema, the model, and nothing of the user's own setup", async () => {
      const runner = new FakeRunner(() => exited(claudeOk(MODEL_ANSWER)));
      await new ClaudeCodeThesaurusSource(runner, config).suggest(quiet, sig());
      const { command, args, options } = runner.runs[0]!;
      expect(command).toBe("/home/user/.local/bin/claude");
      expect(args).toContain("-p");
      expect(flag(args, "--output-format")).toBe("json");
      expect(JSON.parse(flag(args, "--json-schema")!)).toEqual(THESAURUS_SCHEMA);
      expect(flag(args, "--model")).toBe("sonnet");
      expect(flag(args, "--system-prompt")).toBe(THESAURUS_RULEBOOK);
      expect(flag(args, "--setting-sources")).toBe("");
      expect(args).toEqual(expect.arrayContaining(["--strict-mcp-config", "--no-session-persistence"]));
      expect(flag(args, "--tools")).toBe("");
      expect(args).not.toContain("--bare"); // bare mode never reads the signed-in session
      expect(options.cwd).toBe("/tmp");
    });
    it("sends the word, the sentence it sits in and the languages on standard input", async () => {
      const runner = new FakeRunner(() => exited(claudeOk(MODEL_ANSWER)));
      await new ClaudeCodeThesaurusSource(runner, { ...config, explainIn: "Português" }).suggest(quiet, sig());
      expect(runner.runs[0]!.options.stdin).toBe("Word: <<<quiet>>>\nSentence: <<<The house was ⟦quiet⟧.>>>\nWriting in: English\nExplain in: Português");
    });
    it("turns the structured answer into validated suggestions", async () => {
      const out = await new ClaudeCodeThesaurusSource(new FakeRunner(() => exited(claudeOk(MODEL_ANSWER))), config).suggest(quiet, sig());
      expect(out.suggestions.map((s) => s.word)).toEqual(["silent", "hushed", "keep it down", "loud"]);
      expect(out.suggestions[0]!.source).toBe("claude-code:sonnet");
      expect(out.notes).toEqual(["e.g. The house was silent."]);
    });
    it("falls back to the result text when there is no structured output", async () => {
      const stdout = JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "```json\n" + JSON.stringify(MODEL_ANSWER) + "\n```" });
      const out = await new ClaudeCodeThesaurusSource(new FakeRunner(() => exited(stdout)), config).suggest(quiet, sig());
      expect(out.suggestions).toHaveLength(4);
    });
  });

  describe("Given the writer keeps the sentence to themselves", () => {
    it("sends only the word, and says the answer does not depend on the sentence", async () => {
      const runner = new FakeRunner(() => exited(claudeOk(MODEL_ANSWER)));
      const src = new ClaudeCodeThesaurusSource(runner, { ...config, sendSentence: false });
      await src.suggest(quiet, sig());
      expect(runner.runs[0]!.options.stdin).not.toContain("house");
      expect(src.usesSentence).toBe(false);
      expect(new ClaudeCodeThesaurusSource(runner, config).usesSentence).toBe(true);
    });
  });

  describe("Given web search is allowed", () => {
    it("gives Claude the web search tool only, pre-approved, and more time", async () => {
      const runner = new FakeRunner(() => exited(claudeOk(MODEL_ANSWER)));
      const src = new ClaudeCodeThesaurusSource(runner, { ...config, webSearch: true });
      await src.suggest(quiet, sig());
      const { args, options } = runner.runs[0]!;
      expect(flag(args, "--tools")).toBe("WebSearch");
      expect(flag(args, "--allowedTools")).toBe("WebSearch");
      expect(flag(args, "--system-prompt")).toContain("search the web");
      expect(options.timeoutMs).toBeGreaterThan(new ClaudeCodeThesaurusSource(runner, config).timeoutMs);
    });
    it("keys the cache apart from answers given without the web, and by language", () => {
      const runner = new FakeRunner(() => exited(""));
      const a = new ClaudeCodeThesaurusSource(runner, config).variant;
      expect(new ClaudeCodeThesaurusSource(runner, { ...config, webSearch: true }).variant).not.toBe(a);
      expect(new ClaudeCodeThesaurusSource(runner, { ...config, writingIn: "Português" }).variant).not.toBe(a);
    });
  });

  describe("When something goes wrong, the writer is told what to do", () => {
    const fails = (outcome: ProcessOutcome) => new ClaudeCodeThesaurusSource(new FakeRunner(() => outcome), config).suggest(quiet, sig());
    it("the program is not where the settings say", async () => {
      await expect(fails({ kind: "not-found" })).rejects.toThrow(/Claude Code was not found at \/home\/user\/.local\/bin\/claude/);
    });
    it("it is not signed in", async () => {
      await expect(fails(exited(CLAUDE_NOT_LOGGED_IN, 1))).rejects.toThrow(/not signed in.*claude.*\/login/i);
    });
    it("it takes too long", async () => {
      await expect(fails({ kind: "timed-out" })).rejects.toThrow(/no answer within \d+ s/);
    });
    it("it reports an error of its own", async () => {
      await expect(fails(exited(JSON.stringify({ type: "result", subtype: "error_max_turns", is_error: true }), 1))).rejects.toThrow("Claude Code: error_max_turns");
    });
    it("it prints something that is not its JSON answer", async () => {
      await expect(fails(exited("", 2, "boom\nError: unknown option --nope\n"))).rejects.toThrow("Claude Code: Error: unknown option --nope");
      await expect(fails(exited("not json", 0))).rejects.toThrow(/Claude Code: unreadable answer/);
    });
  });
});
