import type { HttpClient, HttpResponse } from "../../../src/application/ports/HttpClient";

export interface Call { method: "GET" | "POST"; url: string; body?: unknown; headers: Record<string, string> }

/** Records requests and replays canned responses. */
export class FakeHttp implements HttpClient {
  calls: Call[] = [];
  constructor(private readonly responder: (call: Call, signal: AbortSignal) => Promise<HttpResponse> | HttpResponse) {}
  async getJson(url: string, headers: Record<string, string>, signal: AbortSignal) {
    const call: Call = { method: "GET", url, headers };
    this.calls.push(call);
    return this.responder(call, signal);
  }
  async postJson(url: string, body: unknown, headers: Record<string, string>, signal: AbortSignal) {
    const call: Call = { method: "POST", url, body, headers };
    this.calls.push(call);
    return this.responder(call, signal);
  }
}

export const MODEL_ANSWER = {
  synonyms: [{ word: "silent", register: "neutral", note: "No sound at all." }, { word: "hushed", register: "literary", note: "Lowered on purpose." }],
  alternatives: [{ phrase: "keep it down", note: "Informal." }],
  antonyms: [{ word: "loud", note: "" }],
  example: "The house was silent.",
  caution: "",
};

export const OLLAMA_OK = { model: "qwen2.5:7b", message: { role: "assistant", content: JSON.stringify(MODEL_ANSWER) }, done: true };

/** Claude Code's `-p --output-format json --json-schema` answer, as printed by 2.1.333 on 2026-12-01 (usage fields trimmed). */
export const claudeOk = (answer: unknown): string => JSON.stringify({
  type: "result", subtype: "success", is_error: false, duration_ms: 1085, num_turns: 1,
  result: JSON.stringify(answer), structured_output: answer, total_cost_usd: 0.0002657, terminal_reason: "completed",
});

/** What Claude Code 2.1.333 prints, exit code 1, when no account is signed in. */
export const CLAUDE_NOT_LOGGED_IN = JSON.stringify({
  type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Not logged in · Please run /login",
  total_cost_usd: 0, terminal_reason: "api_error", api_error_status: null,
});
