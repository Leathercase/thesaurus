import { describe, it, expect } from "vitest";
import { carryOverData } from "../../src/application/use-cases/CarryOverData";
import type { FileStore } from "../../src/application/ports/FileStore";

const store = (initial: Record<string, string>): FileStore & { files: Map<string, string> } => {
  const files = new Map(Object.entries(initial));
  return {
    files,
    exists: async (p) => files.has(p),
    read: async (p) => files.get(p)!,
    write: async (p, d) => { files.set(p, d); },
  };
};

const OLD = ".obsidian/plugins/creative-thesaurus", NEW = ".obsidian/plugins/leathercase-thesaurus";
const FILES = ["data.json", "history.json", "cache.json"];

describe("carryOverData: the plugin was renamed, the writer's data comes along", () => {
  it("Given settings, history and answers under the old name, When the renamed plugin first loads, Then they are copied over", async () => {
    const s = store({ [`${OLD}/data.json`]: "{\"idleMs\":500}", [`${OLD}/history.json`]: "{\"entries\":[]}", [`${OLD}/cache.json`]: "{}", [`${NEW}/main.js`]: "" });
    expect(await carryOverData(s, OLD, NEW, FILES)).toEqual(FILES);
    expect(s.files.get(`${NEW}/data.json`)).toBe("{\"idleMs\":500}");
    expect(s.files.get(`${OLD}/history.json`)).toBe("{\"entries\":[]}"); // the old folder is left as it was
  });
  it("Given the renamed plugin already has its own file, Then it is never overwritten", async () => {
    const s = store({ [`${OLD}/history.json`]: "old", [`${NEW}/history.json`]: "new" });
    expect(await carryOverData(s, OLD, NEW, FILES)).toEqual([]);
    expect(s.files.get(`${NEW}/history.json`)).toBe("new");
  });
  it("Given nothing under the old name, Then nothing happens", async () => {
    const s = store({});
    expect(await carryOverData(s, OLD, NEW, FILES)).toEqual([]);
    expect(s.files.size).toBe(0);
  });
  it("Given one file cannot be read, Then the others still come along", async () => {
    const s = store({ [`${OLD}/data.json`]: "{}", [`${OLD}/history.json`]: "h" });
    const failing: FileStore = { ...s, read: async (p) => { if (p.endsWith("data.json")) throw new Error("locked"); return s.read(p); } };
    expect(await carryOverData(failing, OLD, NEW, FILES)).toEqual(["history.json"]);
  });
});
