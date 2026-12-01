# Files & privacy

## What goes where

Everything is in the plugin folder, `<vault>/.obsidian/plugins/leathercase-thesaurus/`, out of the file explorer and search:

| File | Holds |
|---|---|
| `data.json` | Settings (including the Datamuse key, in plaintext). |
| `history.json` | The history: time, query, note, sources, count, pick. |
| `cache.json` | Cached answers, 2000 most recently used. |

Obsidian Sync carries them when "installed community plugins" sync is on; git carries them unless `.obsidian` is ignored. With *History as a vault note* on, the history is instead a Markdown note (`Leathercase Thesaurus/History.md` by default) with front matter `leathercase-thesaurus-history: 1`, a readable list, and one ```` ```json ```` block that is the source of truth.

## What leaves your machine

- **Datamuse**: the word or phrase you look up, over HTTPS to `api.datamuse.com`. Nothing else — not the sentence, not the note.
- **Ollama**: the same word or phrase, to the address you configure (default `localhost`).
- **Claude Code**, only when you switch it on: the word or phrase, the sentence it sits in and the one before (unless *Send the sentence* is off) and your language settings, to Anthropic, through the `claude` program on your computer and the account it is signed in with. With *Allow web search* on, Claude may search the web for the word. The plugin runs it from the system's temporary folder with none of your Claude Code setup, and no session is saved.

No other network requests. No analytics. The sentence is never written to `cache.json` or the history.
