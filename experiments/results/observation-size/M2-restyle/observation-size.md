# Observation Size

Written by `pnpm agent:measure` on http://localhost:5195. Each recorded test was replayed with no model. Before each step, and after the last one, the page was measured in four views. Tokens are counted with the gpt-oss-20b tokenizer (o200k_harmony).

- **Full HTML**: the document as `page.content()` returns it.
- **Cleaned HTML**: the body without scripts, styles and comments.
- **Accessibility tree**: what the IntentQA agent is sent, with refs.
- **Visible text**: text only. It is the smallest, but has no roles or refs, so an agent cannot act on it.

Mean tokens per page state:

| Scenario | States | Full HTML | Cleaned HTML | Accessibility tree | Visible text | HTML ÷ tree | Cleaned ÷ tree |
| --- | --: | --: | --: | --: | --: | --: | --: |
| S1 | 8 | 1842 | 1704 | 492 | 87 | 3.7× | 3.5× |
| S2 | 7 | 1325 | 1187 | 152 | 18 | 8.7× | 7.8× |
| S4 | 10 | 2073 | 1936 | 604 | 111 | 3.4× | 3.2× |
| S8 | 12 | 1584 | 1425 | 350 | 60 | 4.5× | 4.1× |
| **All** | 37 | 1723 | 1578 | 412 | 72 | 4.2× | 3.8× |

Over all 37 states the agent would be sent 15246 tree tokens, against 63748 for the full HTML and 58398 for the cleaned HTML.
