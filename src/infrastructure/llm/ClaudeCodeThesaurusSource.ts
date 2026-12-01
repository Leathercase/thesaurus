import type { ProcessRunner } from "../../application/ports/ProcessRunner";
import type { SourceReading, SuggestionSource } from "../../application/ports/SuggestionSource";
import type { Query } from "../../domain/thesaurus/Query";
import { validateModelSuggestions } from "../../domain/thesaurus/validateModelSuggestions";
import { extractJson } from "./extractJson";
import { resolveLanguages, THESAURUS_RULEBOOK, THESAURUS_SCHEMA, thesaurusUserMessage } from "./prompts/thesaurusRulebook";

export interface ClaudeCodeConfig {
  /** The `claude` program to run. */
  readonly executable: string;
  readonly model: string;
  readonly sendSentence: boolean;
  readonly webSearch: boolean;
  readonly writingIn?: string;
  readonly explainIn?: string;
  /** A neutral folder to run in, so no project's CLAUDE.md is picked up. */
  readonly cwd: string;
}

const WEB_SEARCH_ADDENDUM = `

You may search the web before you answer, to check how the query and your suggestions are really used in published writing, in dictionaries and in the writing language's own sources. Search only when it makes the answer better; never mention the search.`;

const TIMEOUT_MS = 60_000;
const WEB_TIMEOUT_MS = 150_000;

/**
 * The Claude Code installed on this computer, run once per lookup in print
 * mode with the session it is signed in with. It gets the thesaurus rulebook
 * as its whole system prompt and none of the user's own setup (settings,
 * hooks, MCP servers, CLAUDE.md, tools), except web search when the writer
 * allows it. The structured answer is validated in the domain like any
 * model's.
 */
export class ClaudeCodeThesaurusSource implements SuggestionSource {
  readonly name: string;
  readonly variant: string;
  readonly usesSentence: boolean;
  readonly timeoutMs: number;

  constructor(private readonly runner: ProcessRunner, private readonly config: ClaudeCodeConfig) {
    this.name = `claude-code:${config.model}`;
    const lang = resolveLanguages(config);
    this.variant = `${lang.writingIn}|${lang.explainIn}${config.webSearch ? "|web" : ""}`.toLowerCase();
    this.usesSentence = config.sendSentence;
    this.timeoutMs = config.webSearch ? WEB_TIMEOUT_MS : TIMEOUT_MS;
  }

  async suggest(query: Query, signal: AbortSignal): Promise<SourceReading> {
    const stdin = thesaurusUserMessage(query, this.config, this.config.sendSentence ? query.sentence : undefined);
    const outcome = await this.runner.run(this.config.executable, this.args(), { stdin, signal, timeoutMs: this.timeoutMs, cwd: this.config.cwd });
    if (outcome.kind === "not-found") throw new Error(`Claude Code was not found at ${this.config.executable}. Set its path in the settings (\`which claude\` in a terminal prints it).`);
    if (outcome.kind === "timed-out") throw new Error(`Claude Code gave no answer within ${Math.round(this.timeoutMs / 1000)} s.`);

    const answer = parseAnswer(outcome.stdout);
    if (!answer) throw new Error(`Claude Code: ${lastLine(outcome.stderr) ?? `unreadable answer (exit ${outcome.code})`}`);
    if (answer.is_error) {
      const message = typeof answer.result === "string" && answer.result ? answer.result : String(answer.subtype ?? "error");
      if (/not logged in|\/login|authenticat|credential/i.test(message)) throw new Error("Claude Code is not signed in. Run `claude` in a terminal and sign in with /login.");
      throw new Error(`Claude Code: ${message}`);
    }
    const structured = answer.structured_output ?? (typeof answer.result === "string" ? extractJson(answer.result) : null);
    if (!structured || typeof structured !== "object") throw new Error("Claude Code: the answer was not a JSON object");
    return validateModelSuggestions(structured, query, this.name);
  }

  private args(): string[] {
    const web = this.config.webSearch;
    return [
      "-p",
      "--output-format", "json",
      "--json-schema", JSON.stringify(THESAURUS_SCHEMA),
      "--model", this.config.model,
      "--system-prompt", web ? THESAURUS_RULEBOOK + WEB_SEARCH_ADDENDUM : THESAURUS_RULEBOOK,
      "--setting-sources", "",
      "--strict-mcp-config",
      "--no-session-persistence",
      "--tools", web ? "WebSearch" : "",
      ...(web ? ["--allowedTools", "WebSearch"] : []),
    ];
  }
}

interface ClaudeAnswer {
  readonly is_error?: boolean;
  readonly subtype?: unknown;
  readonly result?: unknown;
  readonly structured_output?: unknown;
}

function parseAnswer(stdout: string): ClaudeAnswer | null {
  try {
    const v: unknown = JSON.parse(stdout);
    return v && typeof v === "object" ? (v as ClaudeAnswer) : null;
  } catch {
    return null;
  }
}

const lastLine = (text: string): string | undefined => text.trim().split("\n").map((l) => l.trim()).filter(Boolean).pop();
