import { describe, it, expect, beforeEach } from "vitest";
import { App, Plugin, Setting } from "obsidian";
import { LeathercaseThesaurusSettingsTab } from "../../../src/infrastructure/obsidian/SettingsTab";
import { DEFAULT_SETTINGS, type PluginSettings } from "../../../src/domain/settings/Settings";

const names = (items: unknown[]): string[] =>
  items.flatMap((i) => { const o = i as { name?: string; items?: unknown[] }; return o.items ? names(o.items) : o.name ? [o.name] : []; });

describe("LeathercaseThesaurusSettingsTab", () => {
  let saved: PluginSettings[];
  let current: PluginSettings;
  let tab: LeathercaseThesaurusSettingsTab;

  beforeEach(() => {
    Setting.created = [];
    saved = [];
    current = DEFAULT_SETTINGS;
    tab = new LeathercaseThesaurusSettingsTab(new App(), new Plugin(), { current: () => current, update: async (s) => { saved.push(s); current = s; }, configDir: () => ".obsidian-custom" });
  });

  describe("declarative definitions (Obsidian ≥ 1.13)", () => {
    it("declares every setting with a searchable name", () => {
      expect(names(tab.getSettingDefinitions())).toEqual(["Enabled", "Triggers", "Pause before looking up", "Suggestions per group", "Search in", "Use Datamuse", "Datamuse API key", "Use Ollama", "Ollama URL", "Ollama model", "Use Claude Code", "Claude Code program", "Claude model", "Send the sentence", "Allow web search", "Writing in", "Explain in", "Keep a history", "History as a vault note", "History note", "Entries kept"]);
    });
    it("warns that the key is stored in plaintext, naming the config folder", () => {
      const key = (tab.getSettingDefinitions() as Array<{ items?: Array<{ name: string; desc: string }> }>).flatMap((d) => d.items ?? []).find((d) => d.name === "Datamuse API key")!;
      expect(key.desc).toContain("PLAINTEXT");
      expect(key.desc).toContain(".obsidian-custom/plugins/leathercase-thesaurus/data.json");
    });
    it("tells the writer what Claude Code sends to Anthropic and that it uses their plan", () => {
      const items = (tab.getSettingDefinitions() as Array<{ items?: Array<{ name: string; desc: string }> }>).flatMap((d) => d.items ?? []);
      const on = items.find((d) => d.name === "Use Claude Code")!;
      expect(on.desc).toMatch(/Anthropic/);
      expect(on.desc).toMatch(/plan/);
      expect(items.find((d) => d.name === "Send the sentence")!.desc).toMatch(/Anthropic/);
    });
    it("reads values through dotted keys and the text views", () => {
      expect(tab.getControlValue("enabled")).toBe(true);
      expect(tab.getControlValue("ollama.model")).toBe("qwen2.5:7b");
      expect(tab.getControlValue("language.writingIn")).toBe("English");
      expect(tab.getControlValue("triggersText")).toBe("/thesaurus::\n/th::");
      expect(tab.getControlValue("history.notePathText")).toBe("Leathercase Thesaurus/History.md");
      expect(tab.getControlValue("nope.nope")).toBeUndefined();
    });
    it("writes values immutably through dotted keys", async () => {
      await tab.setControlValue("ollama.enabled", true);
      await tab.setControlValue("idleMs", 500);
      expect(current.ollama.enabled).toBe(true);
      expect(current.idleMs).toBe(500);
      expect(current.ollama).not.toBe(DEFAULT_SETTINGS.ollama);
      expect(DEFAULT_SETTINGS.ollama.enabled).toBe(false);
    });
    it("normalises the trigger list and the note path", async () => {
      await tab.setControlValue("triggersText", "/syn::\n/thesaurus::");
      expect(current.triggers).toEqual(["/thesaurus::", "/syn::"]);
      await tab.setControlValue("history.notePathText", "  Notes/hist ");
      expect(current.history.notePath).toBe("Notes/hist.md");
      await tab.setControlValue("history.notePathText", "");
      expect(current.history.notePath).toBe("Notes/hist.md");
    });
  });

  describe("legacy renderer (Obsidian < 1.13)", () => {
    it("renders the same settings and saves through the same port", async () => {
      tab.display();
      const by = (name: string) => Setting.created.find((s) => s.name === name)!;
      expect(Setting.created.map((s) => s.name)).toEqual(expect.arrayContaining(["Enabled", "Triggers", "Use Datamuse", "Use Ollama", "Ollama model", "Use Claude Code", "Claude Code program", "Claude model", "Send the sentence", "Allow web search", "Writing in", "Explain in", "Keep a history", "History note", "Entries kept"]));
      await by("Enabled").toggle!.onChangeCb(false);
      await by("Use Ollama").toggle!.onChangeCb(true);
      await by("Writing in").text!.onChangeCb(" Português ");
      await by("Use Claude Code").toggle!.onChangeCb(true);
      await by("Claude model").text!.onChangeCb(" opus ");
      await by("Claude Code program").text!.onChangeCb(" ~/bin/claude ");
      await by("Allow web search").toggle!.onChangeCb(false);
      await by("Send the sentence").toggle!.onChangeCb(false);
      await by("Triggers").text!.onChangeCb("/x::");
      await by("History note").text!.onChangeCb("h");
      await by("History as a vault note").toggle!.onChangeCb(true);
      await by("Entries kept").slider!.onChangeCb(100);
      expect(current.enabled).toBe(false);
      expect(current.ollama.enabled).toBe(true);
      expect(current.language.writingIn).toBe("Português");
      expect(current.claudeCode).toEqual({ enabled: true, executable: "~/bin/claude", model: "opus", sendSentence: false, webSearch: false });
      expect(current.triggers).toEqual(["/x::"]);
      expect(current.history).toMatchObject({ notePath: "h.md", maxEntries: 100, inVaultNote: true });
      expect(saved).toHaveLength(12);
    });
  });
});
