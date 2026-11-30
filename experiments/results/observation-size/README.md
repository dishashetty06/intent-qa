# Observation Size: HTML vs Accessibility Tree

This study measures how many tokens the agent would need for each step if it read the page as HTML instead of as the accessibility tree. It needs no model calls.

## Method

`pnpm agent:measure` replays the four recorded tests (S1, S2, S4, S8). Before each step, and after the last one, it measures the page in four views:

| View               | What it is                                                                   |
| ------------------ | ---------------------------------------------------------------------------- |
| Full HTML          | The document, as `page.content()` returns it                                 |
| Cleaned HTML       | The body without scripts, styles and comments, as a DOM-based agent trims it |
| Accessibility tree | What the IntentQA agent is sent: roles, names, states and refs               |
| Visible text       | Text only. It has no roles or refs, so an agent cannot tell what to click     |

These are the same page states that the agent observes. Tokens are counted with the gpt-oss-20b tokenizer (o200k_harmony), the tokenizer of the model that the agent uses.

To check the counts, the tree of each step in the four saved agent runs was counted again. Each one matches the tree measured here for the same page, for example 132 tokens on the sign-in page and 804 on the pipelines page. The rest of each real prompt is about 680–740 tokens: the instructions, the goal and the step history.

## Results

On the original app (V0), over 37 page states:

| Scenario | States | Full HTML | Cleaned HTML | Tree | Visible text | HTML ÷ tree |
| -------- | -----: | --------: | -----------: | ---: | -----------: | ----------: |
| S1       |      8 |      1837 |         1698 |  492 |           87 |        3.7× |
| S2       |      7 |      1325 |         1186 |  152 |           18 |        8.7× |
| S4       |     10 |      2067 |         1929 |  604 |          111 |        3.4× |
| S8       |     12 |      1582 |         1422 |  350 |           60 |        4.5× |
| **All**  | **37** |  **1720** |     **1574** |  **412** |       **72** |    **4.2×** |

Values are mean tokens per page state. [V0-original/observation-size.md](V0-original/observation-size.md) has the generated table and the `.json` has every state.

## Findings

1. **The tree is about 4 times smaller than the HTML.** The full HTML is 4.2 times the tree and the cleaned HTML is 3.8 times. The sign-in page is the largest gap: 1213 tokens of HTML hold 132 tokens of tree, 9.2 times.
2. **The whole prompt would about double.** In the four real agent runs, 34 of 37 steps showed a page that was measured here. If each of those steps had sent the cleaned HTML in place of the tree, the prompts would have used 81,516 tokens instead of 41,345, 1.97 times as many. With the full HTML it is 2.09 times. On the Groq free tier, where the daily token limit decides how many runs fit in a day, that means about half as many runs.
3. **The tree does not change when the markup changes.** On M1 (renamed ids) and M2 (new style classes), the tree of every state has the same token count as on V0, while the HTML changes. These are the changes that broke the legacy suite (0/8 and 4/8). On M3 (reordered DOM) the tree grows by 1.8 % in all (5 % for S2), because the order and nesting of elements changed, and the HTML grows by 1 %.
4. **Text alone is smaller but not enough.** The visible text is about a sixth of the tree, but it has no roles or refs. The agent could read "Sign in" but could not tell whether it is a button, a link or a heading, or point at it.

| Variant        | Tree tokens (all states) | Full HTML tokens (all states) |
| -------------- | -----------------------: | ----------------------------: |
| V0-original    |                   15,246 |                        63,624 |
| M1-rename-ids  |                   15,246 |                        63,574 |
| M2-restyle     |                   15,246 |                        63,748 |
| M3-reorder-dom |                   15,516 |                        64,257 |

M4 and M5 are not measured. Their labels changed, so the recorded tests stop at the first step and the replay cannot reach the later pages.

## Limits

- The target app is small and plain. Production pages carry much more markup (inline SVG icons, tracking scripts, deep wrapper nesting), so the gap there is likely larger. This study does not measure that.
- Cleaned HTML here removes only scripts, styles and comments. A more aggressive trim, for example one that drops every attribute, would be smaller, but it would also drop the ids and labels that an agent needs to point at an element.
- Finding 2 replaces the tree in real prompts with the HTML of the same page. It does not run a DOM-based agent, so it does not show whether such an agent would pass.

## Reproducing

```sh
pnpm experiment:variants   # once, builds the variants
pnpm --filter @intentqa/target-app exec vite preview --outDir ../../experiments/variants/V0-original --port 5191
pnpm agent:measure --url http://localhost:5191 --out experiments/results/observation-size/V0-original
```

Run the preview in its own terminal. `SECRET_PASSWORD` must be set in `.env`, because the recorded tests sign in.
