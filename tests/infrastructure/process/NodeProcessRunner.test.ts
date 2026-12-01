import { describe, it, expect } from "vitest";
import { NodeProcessRunner } from "../../../src/infrastructure/process/NodeProcessRunner";

const node = process.execPath;
const runner = new NodeProcessRunner();
const opts = (o: Partial<{ stdin: string; timeoutMs: number; signal: AbortSignal; cwd: string }> = {}) => ({ stdin: "", timeoutMs: 10_000, signal: new AbortController().signal, ...o });

describe("NodeProcessRunner", () => {
  it("writes standard input, closes it, and collects the output and exit code", async () => {
    const script = "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{process.stdout.write(s.toUpperCase());process.stderr.write('note');process.exit(3)})";
    expect(await runner.run(node, ["-e", script], opts({ stdin: "quiet" }))).toEqual({ kind: "exited", code: 3, stdout: "QUIET", stderr: "note" });
  });
  it("passes arguments as they are, empty ones included, with no shell in between", async () => {
    const out = await runner.run(node, ["-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)))", "", "$HOME", "a b"], opts());
    expect(out.kind === "exited" && JSON.parse(out.stdout)).toEqual(["", "$HOME", "a b"]);
  });
  it("runs in the folder it is given", async () => {
    const out = await runner.run(node, ["-e", "process.stdout.write(process.cwd())"], opts({ cwd: "/" }));
    expect(out.kind === "exited" && out.stdout).toBe("/");
  });
  it("says when the program does not exist", async () => {
    expect(await runner.run("/nowhere/claude", [], opts())).toEqual({ kind: "not-found" });
  });
  it("stops a program that runs too long", async () => {
    expect(await runner.run(node, ["-e", "setTimeout(()=>{}, 60000)"], opts({ timeoutMs: 200 }))).toEqual({ kind: "timed-out" });
  });
  it("stops the program and rejects with an AbortError when the lookup is abandoned", async () => {
    const ac = new AbortController();
    const run = runner.run(node, ["-e", "setTimeout(()=>{}, 60000)"], opts({ signal: ac.signal }));
    setTimeout(() => ac.abort(), 100);
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    const already = new AbortController(); already.abort();
    await expect(runner.run(node, ["-e", ""], opts({ signal: already.signal }))).rejects.toMatchObject({ name: "AbortError" });
  });
});
