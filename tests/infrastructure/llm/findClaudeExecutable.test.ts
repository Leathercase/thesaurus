import { describe, it, expect } from "vitest";
import { claudeCandidates, findClaudeExecutable } from "../../../src/infrastructure/llm/findClaudeExecutable";

describe("findClaudeExecutable", () => {
  it("uses the path from the settings when there is one, with ~ expanded", () => {
    expect(findClaudeExecutable("/opt/claude", "/home/user", "linux", () => false)).toBe("/opt/claude");
    expect(findClaudeExecutable("~/bin/claude", "/home/user", "linux", () => false)).toBe("/home/user/bin/claude");
  });
  it("otherwise looks where the installers put it — an app launched from the desktop does not get the terminal's PATH", () => {
    const found = findClaudeExecutable("", "/home/user", "linux", (p) => p === "/usr/local/bin/claude");
    expect(found).toBe("/usr/local/bin/claude");
    expect(claudeCandidates("/home/user", "linux")[0]).toBe("/home/user/.local/bin/claude");
    expect(claudeCandidates("/Users/user", "darwin")).toContain("/opt/homebrew/bin/claude");
    expect(claudeCandidates("C:\\Users\\user", "win32")[0]).toBe("C:\\Users\\user\\.local\\bin\\claude.exe");
  });
  it("falls back to the bare name, for the PATH to resolve", () => {
    expect(findClaudeExecutable("", "/home/user", "linux", () => false)).toBe("claude");
  });
});
