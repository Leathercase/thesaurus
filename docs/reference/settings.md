# Settings

| Setting | Default | Notes |
|---|---|---|
| Enabled | on | Master switch. Off: typing a trigger does nothing; *Look up at cursor* still works. |
| Triggers | `/thesaurus::`, `/th::` | One per line. Longest match wins. At least two characters, no spaces. |
| Pause before looking up | 700 ms | 200–3000. Quiet time after the last keystroke. |
| Suggestions per group | 8 | 3–20. |
| Search in | The note's story | Or *The whole vault*. Where "where else does this word appear" looks; see [The story](/reference/front-matter). |

## Datamuse

| Setting | Default | Notes |
|---|---|---|
| Use Datamuse | on | |
| Datamuse API key | empty | Not needed today. Stored in plaintext in `data.json`. |

Datamuse is skipped when *Writing in* is not English.

## Ollama (local model)

| Setting | Default | Notes |
|---|---|---|
| Use Ollama | off | |
| Ollama URL | `http://localhost:11434` | |
| Ollama model | `qwen2.5:7b` | Any chat model you have pulled. |

## Claude Code

| Setting | Default | Notes |
|---|---|---|
| Use Claude Code | off | Runs the `claude` program on this computer with its signed-in account. Counts against your Claude plan. |
| Claude Code program | empty | Empty: found in the usual install places. Otherwise the output of `which claude`. `~` is expanded. |
| Claude model | `sonnet` | `sonnet`, `opus`, `haiku` or a full model name. |
| Send the sentence | on | The sentence around the word goes to Anthropic with it. Off: only the word. |
| Allow web search | on | Slower; uses more of your plan. |

## Language

| Setting | Default | Notes |
|---|---|---|
| Writing in | English | The language of the suggestions; a word typed in another language is translated into it. |
| Explain in | empty | Language of the notes, example and caution. Empty: the writing language. |

Settings from 0.1 carry over: *Model: Local (Ollama)* becomes *Use Ollama* on, with its URL, model and *Explain in*.

## History

| Setting | Default | Notes |
|---|---|---|
| Keep a history | on | Recorded in `history.json` in the plugin folder. |
| History as a vault note | off | Keep it as a Markdown note instead — visible, synced with your notes. Reload after switching. |
| History note | `Leathercase Thesaurus/History.md` | Path of that note. |
| Entries kept | 500 | 50–5000. |
