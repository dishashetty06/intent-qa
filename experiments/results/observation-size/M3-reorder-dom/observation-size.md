# Observation Size

Written by `pnpm agent:measure` on http://localhost:5196. Each recorded test was replayed with no model. Before each step, and after the last one, the page was measured in four views. Tokens are counted with the gpt-oss-20b tokenizer (o200k_harmony).

- **Full HTML**: the document as `page.content()` returns it.
- **Cleaned HTML**: the body without scripts, styles and comments.
- **Accessibility tree**: what the IntentQA agent is sent, with refs.
- **Visible text**: text only. It is the smallest, but has no roles or refs, so an agent cannot act on it.

Mean tokens per page state:

| Scenario | States | Full HTML | Cleaned HTML | Accessibility tree | Visible text | HTML ÷ tree | Cleaned ÷ tree |
| --- | --: | --: | --: | --: | --: | --: | --: |
| S1 | 8 | 1860 | 1722 | 499 | 87 | 3.7× | 3.5× |
| S2 | 7 | 1334 | 1196 | 160 | 18 | 8.3× | 7.5× |
| S4 | 10 | 2096 | 1958 | 611 | 111 | 3.4× | 3.2× |
| S8 | 12 | 1591 | 1432 | 358 | 60 | 4.4× | 4× |
| **All** | 37 | 1737 | 1592 | 419 | 72 | 4.1× | 3.8× |

Over all 37 states the agent would be sent 15516 tree tokens, against 64257 for the full HTML and 58907 for the cleaned HTML.
