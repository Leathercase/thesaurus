/**
 * Where the Claude Code installers put the `claude` program, most likely
 * first. An app started from the desktop (and Obsidian as a Flatpak) does
 * not get the terminal's PATH, so the bare name alone is not enough.
 */
export function claudeCandidates(home: string, platform: string): string[] {
  if (platform === "win32") return [`${home}\\.local\\bin\\claude.exe`];
  return [
    `${home}/.local/bin/claude`,
    `${home}/.claude/local/claude`,
    "/usr/local/bin/claude",
    "/opt/homebrew/bin/claude",
    `${home}/.npm-global/bin/claude`,
    "/usr/bin/claude",
  ];
}

/** The path from the settings when there is one, else the first install place that exists, else the bare name for the PATH. */
export function findClaudeExecutable(configured: string, home: string, platform: string, exists: (path: string) => boolean): string {
  const path = configured.trim();
  if (path) return path.replace(/^~(?=$|[\\/])/, home);
  return claudeCandidates(home, platform).find(exists) ?? "claude";
}
