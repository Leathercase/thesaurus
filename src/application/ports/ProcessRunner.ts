/** How a program run ended. Aborting rejects with an AbortError instead, like an HTTP request. */
export type ProcessOutcome =
  | { readonly kind: "exited"; readonly code: number | null; readonly stdout: string; readonly stderr: string }
  | { readonly kind: "not-found" }
  | { readonly kind: "timed-out" };

export interface RunOptions {
  /** Written to the program's standard input, which is then closed. */
  readonly stdin: string;
  readonly signal: AbortSignal;
  readonly timeoutMs: number;
  /** Where the program runs. */
  readonly cwd?: string;
}

/** Runs a program installed on this computer, with arguments passed as-is (no shell). Node implements it; tests fake it. */
export interface ProcessRunner {
  run(command: string, args: readonly string[], options: RunOptions): Promise<ProcessOutcome>;
}
