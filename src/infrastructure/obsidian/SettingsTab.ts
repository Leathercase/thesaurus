import { type App, type Plugin, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import { IDLE_RANGE, MAX_ENTRIES_RANGE, normalizeNotePath, normalizeTriggers, PER_GROUP_RANGE, textToTriggers, triggersToText, type PluginSettings, type SearchScope } from "../../domain/settings/Settings";

/** What the tab needs from the outside world — not the whole plugin. */
export interface SettingsPort {
  current(): PluginSettings;
  update(next: PluginSettings): Promise<void>;
  /** The vault's configuration folder name (usually ".obsidian", but user-configurable). */
  configDir(): string;
}

const SCOPES: Record<SearchScope, string> = { story: "The note's story", vault: "The whole vault" };
const OLLAMA_DESC = "A local language model adds what a word list cannot: the register of each synonym, the nuance that separates it from your word, natural rewordings, an example sentence and a caution about common mistakes. Everything stays on this machine.";
const CLAUDE_DESC = "Ask the Claude Code installed on this computer, with the account it is signed in with: a stronger model, notes that fit how you use the word, and translations. The word (and the sentence, if you allow it) goes to Anthropic, and each lookup counts against your Claude plan. Runs with none of your own Claude Code setup: no CLAUDE.md, hooks, MCP servers or tools.";
const CLAUDE_PROGRAM_DESC = "Path to the claude program. Empty: found in the usual install places (~/.local/bin/claude first). `which claude` in a terminal prints it.";
const CLAUDE_MODEL_DESC = "sonnet, opus or haiku, or a full model name. Sonnet balances depth and speed; Opus is the most careful and the slowest.";
const SENTENCE_DESC = "Send the sentence the word sits in (and the one before) to Anthropic, so the suggestions fit how you use it. Off: only the word is sent.";
const WEB_DESC = "Let Claude search the web for how the word is really used before it answers. Slower, and it uses more of your plan.";
const WRITING_IN_DESC = "The language you write in. Suggestions come in this language, and a word or phrase you type in another language is translated into it, with the sayings that fit best. Datamuse only knows English; the models follow this setting.";
const EXPLAIN_IN_DESC = "The language the models write their notes in — Portuguese, Spanish, German… Empty: the writing language.";
const SCOPE_DESC = "Where \"where else does this word appear\" looks, on hover in a note or in the history pane. The story is the Creative Writer project the note belongs to — the folder of a note with writing-target or story: true in its front matter; writing-scope: note narrows it to that note. Notes with creative-writer: false (memos, research) and plugin data notes are never searched. Outside every project: the note itself and notes marked creative-writer: true.";

/**
 * Settings are described once as definitions (Obsidian 1.13+: rendered by
 * the app and indexed for settings search) and read/written through dotted
 * keys. Older app versions fall back to the imperative renderer below.
 */
export class LeathercaseThesaurusSettingsTab extends PluginSettingTab {
  constructor(app: App, plugin: Plugin, private readonly port: SettingsPort) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      { name: "Enabled", desc: "Master switch. Off: typing a trigger does nothing; the \"Look up at cursor\" command still works.", control: { type: "toggle", key: "enabled" } },
      { name: "Triggers", desc: "What you type before the word, one per line. The box opens after a pause once something follows the trigger; two spaces after the word tell the plugin you have moved on.", control: { type: "text", key: "triggersText", placeholder: "/thesaurus::\n/th::" } },
      { name: "Pause before looking up", desc: "Milliseconds of quiet after the last keystroke before the lookup runs.", control: { type: "slider", key: "idleMs", min: IDLE_RANGE[0], max: IDLE_RANGE[1], step: IDLE_RANGE[2] } },
      { name: "Suggestions per group", desc: "How many synonyms, alternatives, antonyms and related words the box shows at most.", control: { type: "slider", key: "maxPerGroup", min: PER_GROUP_RANGE[0], max: PER_GROUP_RANGE[1], step: PER_GROUP_RANGE[2] } },
      { name: "Search in", desc: SCOPE_DESC, control: { type: "dropdown", key: "searchScope", options: SCOPES } },
      {
        type: "group",
        heading: "Datamuse",
        items: [
          { name: "Use Datamuse", desc: "A free web thesaurus (api.datamuse.com): synonyms, antonyms and related words for a word; rewordings for a phrase. The word you look up is sent to it; nothing else is.", control: { type: "toggle", key: "datamuse.enabled" } },
          { name: "Datamuse API key", desc: `Not needed today. When Datamuse starts requiring one, paste it here. ${this.keyWarning()}`, control: { type: "text", key: "datamuse.apiKey", placeholder: "(none)" } },
        ],
      },
      {
        type: "group",
        heading: "Ollama (local model)",
        items: [
          { name: "Use Ollama", desc: OLLAMA_DESC, control: { type: "toggle", key: "ollama.enabled" } },
          { name: "Ollama URL", control: { type: "text", key: "ollama.url", placeholder: "http://localhost:11434" } },
          { name: "Ollama model", desc: "Any chat model you have pulled. qwen2.5:7b answers in a few seconds and follows the JSON format well.", control: { type: "text", key: "ollama.model", placeholder: "qwen2.5:7b" } },
        ],
      },
      {
        type: "group",
        heading: "Claude Code",
        items: [
          { name: "Use Claude Code", desc: CLAUDE_DESC, control: { type: "toggle", key: "claudeCode.enabled" } },
          { name: "Claude Code program", desc: CLAUDE_PROGRAM_DESC, control: { type: "text", key: "claudeCode.executable", placeholder: "(found automatically)" } },
          { name: "Claude model", desc: CLAUDE_MODEL_DESC, control: { type: "text", key: "claudeCode.model", placeholder: "sonnet" } },
          { name: "Send the sentence", desc: SENTENCE_DESC, control: { type: "toggle", key: "claudeCode.sendSentence" } },
          { name: "Allow web search", desc: WEB_DESC, control: { type: "toggle", key: "claudeCode.webSearch" } },
        ],
      },
      {
        type: "group",
        heading: "Language",
        items: [
          { name: "Writing in", desc: WRITING_IN_DESC, control: { type: "text", key: "language.writingIn", placeholder: "English" } },
          { name: "Explain in", desc: EXPLAIN_IN_DESC, control: { type: "text", key: "language.explainIn", placeholder: "(the writing language)" } },
        ],
      },
      {
        type: "group",
        heading: "History",
        items: [
          { name: "Keep a history", desc: "Record every command call (and what you picked), shown in the history pane. Kept in the plugin folder, out of the file explorer.", control: { type: "toggle", key: "history.enabled" } },
          { name: "History as a vault note", desc: "Keep the history as a Markdown note in the vault instead — visible in the file explorer, synced with your notes. Reload after switching.", control: { type: "toggle", key: "history.inVaultNote" } },
          { name: "History note", desc: "Vault-relative path of that note. Takes effect at the next save; reload to read from a new path.", control: { type: "text", key: "history.notePathText", placeholder: "Leathercase Thesaurus/History.md" } },
          { name: "Entries kept", desc: "Oldest entries are dropped beyond this.", control: { type: "slider", key: "history.maxEntries", min: MAX_ENTRIES_RANGE[0], max: MAX_ENTRIES_RANGE[1], step: MAX_ENTRIES_RANGE[2] } },
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    if (key === "triggersText") return triggersToText(this.port.current().triggers);
    if (key === "history.notePathText") return this.port.current().history.notePath;
    return key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), this.port.current());
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const c = this.port.current();
    if (key === "triggersText") { await this.port.update({ ...c, triggers: normalizeTriggers(textToTriggers(String(value ?? ""))) }); return; }
    if (key === "history.notePathText") { const p = normalizeNotePath(value); if (p) await this.port.update({ ...c, history: { ...c.history, notePath: p } }); return; }
    await this.port.update(setPath(c, key.split("."), value));
  }

  display(): void {
    // Obsidian ≥ 1.13 renders getSettingDefinitions(); older versions have no base display().
    const base = (PluginSettingTab.prototype as { display?: (this: PluginSettingTab) => void }).display;
    if (typeof base === "function") base.call(this);
    else this.renderLegacy();
  }

  /** Imperative rendering for Obsidian < 1.13. Same settings, same keys. */
  renderLegacy(): void {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.port.current();
    const set = (patch: Partial<PluginSettings>) => this.port.update({ ...this.port.current(), ...patch });
    const ollama = (patch: Partial<PluginSettings["ollama"]>) => set({ ollama: { ...this.port.current().ollama, ...patch } });
    const claude = (patch: Partial<PluginSettings["claudeCode"]>) => set({ claudeCode: { ...this.port.current().claudeCode, ...patch } });
    const language = (patch: Partial<PluginSettings["language"]>) => set({ language: { ...this.port.current().language, ...patch } });
    const history = (patch: Partial<PluginSettings["history"]>) => set({ history: { ...this.port.current().history, ...patch } });

    new Setting(containerEl).setName("Enabled").setDesc("Master switch.")
      .addToggle((t) => t.setValue(s.enabled).onChange((v) => set({ enabled: v })));
    new Setting(containerEl).setName("Triggers").setDesc("What you type before the word, one per line.")
      .addText((t) => t.setPlaceholder("/thesaurus::").setValue(triggersToText(s.triggers)).onChange((v) => set({ triggers: normalizeTriggers(textToTriggers(v)) })));
    new Setting(containerEl).setName("Pause before looking up").setDesc("Milliseconds of quiet after the last keystroke before the lookup runs.")
      .addSlider((sl) => sl.setLimits(IDLE_RANGE[0], IDLE_RANGE[1], IDLE_RANGE[2]).setValue(s.idleMs).onChange((v) => set({ idleMs: v })));
    new Setting(containerEl).setName("Suggestions per group")
      .addSlider((sl) => sl.setLimits(PER_GROUP_RANGE[0], PER_GROUP_RANGE[1], PER_GROUP_RANGE[2]).setValue(s.maxPerGroup).onChange((v) => set({ maxPerGroup: v })));

    new Setting(containerEl).setName("Search in").setDesc(SCOPE_DESC)
      .addDropdown((d) => d.addOptions(SCOPES).setValue(s.searchScope).onChange((v) => set({ searchScope: v as SearchScope })));

    new Setting(containerEl).setName("Datamuse").setHeading();
    new Setting(containerEl).setName("Use Datamuse").setDesc("A free web thesaurus. The word you look up is sent to it; nothing else is.")
      .addToggle((t) => t.setValue(s.datamuse.enabled).onChange((v) => set({ datamuse: { ...this.port.current().datamuse, enabled: v } })));
    new Setting(containerEl).setName("Datamuse API key").setDesc(`Not needed today. ${this.keyWarning()}`)
      .addText((t) => t.setPlaceholder("(none)").setValue(s.datamuse.apiKey).onChange((v) => set({ datamuse: { ...this.port.current().datamuse, apiKey: v.trim() } })));

    new Setting(containerEl).setName("Ollama (local model)").setHeading();
    new Setting(containerEl).setName("Use Ollama").setDesc(OLLAMA_DESC)
      .addToggle((t) => t.setValue(s.ollama.enabled).onChange((v) => ollama({ enabled: v })));
    new Setting(containerEl).setName("Ollama URL")
      .addText((t) => t.setPlaceholder("http://localhost:11434").setValue(s.ollama.url).onChange((v) => ollama({ url: v.trim() })));
    new Setting(containerEl).setName("Ollama model").setDesc("Any chat model you have pulled.")
      .addText((t) => t.setPlaceholder("qwen2.5:7b").setValue(s.ollama.model).onChange((v) => ollama({ model: v.trim() })));

    new Setting(containerEl).setName("Claude Code").setHeading();
    new Setting(containerEl).setName("Use Claude Code").setDesc(CLAUDE_DESC)
      .addToggle((t) => t.setValue(s.claudeCode.enabled).onChange((v) => claude({ enabled: v })));
    new Setting(containerEl).setName("Claude Code program").setDesc(CLAUDE_PROGRAM_DESC)
      .addText((t) => t.setPlaceholder("(found automatically)").setValue(s.claudeCode.executable).onChange((v) => claude({ executable: v.trim() })));
    new Setting(containerEl).setName("Claude model").setDesc(CLAUDE_MODEL_DESC)
      .addText((t) => t.setPlaceholder("sonnet").setValue(s.claudeCode.model).onChange((v) => claude({ model: v.trim() })));
    new Setting(containerEl).setName("Send the sentence").setDesc(SENTENCE_DESC)
      .addToggle((t) => t.setValue(s.claudeCode.sendSentence).onChange((v) => claude({ sendSentence: v })));
    new Setting(containerEl).setName("Allow web search").setDesc(WEB_DESC)
      .addToggle((t) => t.setValue(s.claudeCode.webSearch).onChange((v) => claude({ webSearch: v })));

    new Setting(containerEl).setName("Language").setHeading();
    new Setting(containerEl).setName("Writing in").setDesc(WRITING_IN_DESC)
      .addText((t) => t.setPlaceholder("English").setValue(s.language.writingIn).onChange((v) => language({ writingIn: v.trim() })));
    new Setting(containerEl).setName("Explain in").setDesc(EXPLAIN_IN_DESC)
      .addText((t) => t.setPlaceholder("(the writing language)").setValue(s.language.explainIn).onChange((v) => language({ explainIn: v.trim() })));

    new Setting(containerEl).setName("History").setHeading();
    new Setting(containerEl).setName("Keep a history").setDesc("Record every command call, shown in the history pane. Kept in the plugin folder.")
      .addToggle((t) => t.setValue(s.history.enabled).onChange((v) => history({ enabled: v })));
    new Setting(containerEl).setName("History as a vault note").setDesc("Keep the history as a Markdown note in the vault instead. Reload after switching.")
      .addToggle((t) => t.setValue(s.history.inVaultNote).onChange((v) => history({ inVaultNote: v })));
    new Setting(containerEl).setName("History note").setDesc("Vault-relative path of the note that keeps the history.")
      .addText((t) => t.setPlaceholder("Leathercase Thesaurus/History.md").setValue(s.history.notePath).onChange((v) => { const p = normalizeNotePath(v); if (p) void history({ notePath: p }); }));
    new Setting(containerEl).setName("Entries kept")
      .addSlider((sl) => sl.setLimits(MAX_ENTRIES_RANGE[0], MAX_ENTRIES_RANGE[1], MAX_ENTRIES_RANGE[2]).setValue(s.history.maxEntries).onChange((v) => history({ maxEntries: v })));
  }

  private keyWarning(): string {
    return `Stored in PLAINTEXT in this vault's ${this.port.configDir()}/plugins/leathercase-thesaurus/data.json. If the vault syncs, the key syncs with it.`;
  }
}

/** Immutable deep set along a key path. */
function setPath<T>(obj: T, path: string[], value: unknown): T {
  if (path.length === 0) return value as T;
  const [head, ...rest] = path;
  const o = obj as unknown as Record<string, unknown>;
  return { ...o, [head!]: setPath(o[head!], rest, value) } as T;
}
