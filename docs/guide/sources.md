# Sources

Three sources, any of them together. Answers are merged; a word two sources name ranks first.

## Datamuse

[Datamuse](https://www.datamuse.com/api/) is a free web thesaurus with no key (today). For a word it gives synonyms, antonyms and related terms with parts of speech; for a phrase, rewordings ("means like"). Fast — a few hundred milliseconds.

Only the word or phrase you look up is sent. When Datamuse starts requiring an API key, paste it in *Datamuse API key*; it is stored in plaintext in the plugin's `data.json`, like every plugin setting.

Datamuse only knows English: when *Writing in* is another language, it is skipped.

## Ollama (local model)

Switch it on with *Use Ollama*. A word list cannot tell you that *hushed* is literary, that *calm* is about the person rather than the room, or that *quiet* is rarely a verb. A local model can, and it stays on your machine.

Each synonym comes with its **register** (neutral, formal, informal, literary, slang, technical, dated) and a one-line **note** on the nuance. Then **other ways to say it** — natural, idiomatic rewordings a non-native writer might not know — antonyms, an **example sentence** using the best pick, and a **caution** about the most common mistake.

`qwen2.5:7b` answers in a few seconds on a laptop and follows the JSON format well. Smaller models are faster and rougher; reasoning models are slower and not better at this. A 7B model translates a word from another language well but often files the translations under *Synonyms*.

## Claude Code

If [Claude Code](https://code.claude.com) is installed on this computer and signed in, *Use Claude Code* asks it too, with your account. You get the same register, notes, example and caution from a stronger model, fitted to the sentence you are writing, in about 5–10 seconds with Sonnet.

- **How it runs.** Once per lookup, `claude -p` in print mode, with the plugin's own instructions as its whole system prompt and a JSON schema for the answer. None of your Claude Code setup comes along: no settings files, CLAUDE.md, hooks, MCP servers or tools, and no session is saved.
- **Claude Code program.** Empty: the plugin looks where the installers put it (`~/.local/bin/claude` first). Obsidian started from the desktop, or as a Flatpak, does not get your terminal's PATH; if the program is somewhere else, paste the output of `which claude`.
- **Claude model.** `sonnet` (default), `opus` or `haiku`, or a full model name.
- **Send the sentence** (on). The sentence the word sits in, and the one before it, go along with the word, so the suggestions fit the spot: the same part of speech, the tone of the passage. Off: only the word is sent.
- **Allow web search** (on). Claude may search the web for how the word is really used before it answers. Slower, and it uses more of your plan.
- **Cost.** Each lookup counts against your Claude plan. Cached answers cost nothing.
- **Errors** say what to do: the program not found (set its path), not signed in (run `claude` and `/login`), or no answer in time (60 s, 150 s with web search).

## Other languages

*Writing in* (English by default) is the language you write in. Suggestions from the models come in that language, and a word or phrase you type in another language — `/th::saudade` — comes back as **Translations** into it, first in the box, with the sayings of your writing language that carry it under *Other ways to say it*. The notes say which language it came from.

*Explain in* sets the language of the notes, example and caution (Portuguese, Spanish, German…). Empty: the writing language.

## Answers are checked

A model's answer is validated before it is shown: only strings, capped in length, the query itself dropped. Nothing it says is ever rendered as HTML.

## Cache

Every complete answer is cached in the plugin folder — the same word is instant next time and next session. A different model, language or *Suggestions per group* is a different entry, and so is a different sentence when Claude Code reads it. The sentence itself is never written to the cache. An answer with a failed source is shown but not cached, so the next call tries the full lookup again. *Clear cached answers* forgets everything.
