import { spawn } from "child_process";
import type { ProcessOutcome, ProcessRunner, RunOptions } from "../../application/ports/ProcessRunner";

const MAX_OUTPUT = 4 * 1024 * 1024;

/**
 * Runs a program with Node's child_process (desktop only): arguments as an
 * array, never through a shell; standard input written then closed; the
 * program killed on timeout or when the lookup is abandoned.
 */
export class NodeProcessRunner implements ProcessRunner {
  run(command: string, args: readonly string[], options: RunOptions): Promise<ProcessOutcome> {
    return new Promise((resolve, reject) => {
      if (options.signal.aborted) { reject(new DOMException("aborted", "AbortError")); return; }
      const child = spawn(command, [...args], { cwd: options.cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let stdout = "", stderr = "", settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        options.signal.removeEventListener("abort", onAbort);
        fn();
      };
      const onAbort = () => finish(() => { child.kill(); reject(new DOMException("aborted", "AbortError")); });
      const timer = setTimeout(() => finish(() => { child.kill(); resolve({ kind: "timed-out" }); }), options.timeoutMs);
      options.signal.addEventListener("abort", onAbort, { once: true });

      child.stdout.setEncoding("utf8").on("data", (d: string) => { if (stdout.length < MAX_OUTPUT) stdout += d; });
      child.stderr.setEncoding("utf8").on("data", (d: string) => { if (stderr.length < MAX_OUTPUT) stderr += d; });
      child.on("error", (e: NodeJS.ErrnoException) => finish(() => (e.code === "ENOENT" || e.code === "EACCES" ? resolve({ kind: "not-found" }) : reject(e))));
      child.on("close", (code) => finish(() => resolve({ kind: "exited", code, stdout, stderr })));
      child.stdin.on("error", () => undefined); // a program that exits without reading its input is not an error here
      child.stdin.end(options.stdin);
    });
  }
}
