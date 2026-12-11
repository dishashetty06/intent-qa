# Experiments

This workspace holds the mutation experiment (PRD §7.1). The experiment changes the user interface of the target app without changing its behavior. It then measures which tests still pass.

## Variants

A variant is a build of the target app with one mutation applied. Each mutation is a Git patch file in `mutations/`.

| Variant            | Patch                                | What changes                                                                                                                                         |
| ------------------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| V0-original        | none                                 | Nothing. This is the control.                                                                                                                        |
| M1-rename-ids      | `mutations/M1-rename-ids.patch`      | Element ids, with their labels and descriptions                                                                                                      |
| M2-restyle         | `mutations/M2-restyle.patch`         | Style classes                                                                                                                                        |
| M3-reorder-dom     | `mutations/M3-reorder-dom.patch`     | Element order and nesting                                                                                                                            |
| M4-retext          | `mutations/M4-retext.patch`          | Labels of buttons, links, fields and the dialog                                                                                                      |
| M5-release         | `mutations/M5-release.patch`         | M1 to M4 together                                                                                                                                    |
| A1-a11y-regression | `mutations/A1-a11y-regression.patch` | Accessibility only: the login labels are not linked to their fields, Sign out becomes an icon with no name, and Run anyway becomes a clickable `div` |

## Rules

Every mutation follows these rules:

1. The behavior of the app stays the same.
2. `data-testid` attributes never change.
3. Every control keeps a role and an accessible name.
4. Each change is one that a real team makes.
5. Retext changes control labels only. Messages, statuses and data stay the same.

A1 breaks rule 3 on purpose. The M variants change how the app looks and keep its accessibility. A1 keeps what the app does, and breaks its accessibility in three ways that are common in real apps. Only the Sign out button looks different: it shows an icon instead of the word. It tests whether the agent, and the suites that find elements by role and name, depend on an accessible app.

Each patch also updates the unit tests of the target app, as a real release does. The unit tests must pass on every variant. The baseline E2E suites do not change. That gap is the maintenance cost that the experiment measures.

## Open-Source Apps

The variants all come from this project's own target app. To test the agent on code that other people wrote, the experiment also runs on six [TodoMVC](https://github.com/tastejs/todomvc) apps (MIT License). TodoMVC is the same to-do app, built to one shared specification by different authors in different frameworks:

| Name            | Framework | Note                                                |
| --------------- | --------- | --------------------------------------------------- |
| todomvc-react   | React     |                                                     |
| todomvc-vue     | Vue       |                                                     |
| todomvc-svelte  | Svelte    |                                                     |
| todomvc-angular | Angular   |                                                     |
| todomvc-jquery  | jQuery    | Older style: the app writes the page with templates |
| todomvc-lit     | Lit       | The app is inside shadow DOM                        |

`pnpm experiment:fetch-external` downloads the prebuilt apps at a fixed commit into `external/`, which is not committed. The five intents in `intents/todomvc/` (T1 to T5) follow the specification: add todos, complete one, filter, clear completed and complete all. They use only text that all six apps show, such as "2 items left". TodoMVC adds a todo when the user presses Enter and has no Add button, so the agent has a `press` action for Enter, Escape and Tab.

Name an app with `--variant`, as with a variant:

```sh
pnpm experiment:agent --model openai/gpt-oss-120b --variant todomvc-react --variant todomvc-lit
```

The agent runs before the `press` action was added (the runs saved before 2026-12-11 06:30 UTC, which include every run on the target app variants so far) used a prompt without it. The prompt gained one line in its list of actions.

## Running the Experiment

Run these commands from the repository root, in this order:

```sh
pnpm experiment:variants   # build every variant (about 5 minutes)
pnpm experiment:fetch-external  # download the TodoMVC apps
pnpm experiment:baseline   # run the three suites on every variant (about 15 minutes)
pnpm experiment:summary    # write results/baseline-summary.csv and .md
pnpm experiment:agent      # run the agent on every variant (uses model tokens)
pnpm experiment:summary-agent  # write results/agent-summary.csv and .md
```

`experiment:variants`, `experiment:baseline` and `experiment:agent` take `--variant <name>`, which may repeat, to work on some variants only. `experiment:agent` also takes `--model`, `--scenario`, `--repeats` and `--max-runs`. It saves each run in `results/agent/<model>/<variant>/<scenario>-r<n>.json` and skips runs that already have a result, so the same command continues a stopped experiment. The Groq free tier allows about 200,000 tokens a day for each model, and one run uses about 7,000 to 20,000 tokens.

The variants build from the committed `HEAD`. Commit changes to the target app or the patches before you build. The Chromium browser for Playwright must be installed once, as the root README describes.

## Results

- [results/baseline-findings.md](results/baseline-findings.md) compares the results with the predictions in `apps/baseline-e2e/LOCATORS.md`.
- [results/baseline-summary.md](results/baseline-summary.md) has the tables. `baseline-summary.csv` has the same data for analysis.
- [results/observation-size/](results/observation-size/README.md) compares the tokens of the page as HTML and as the accessibility tree.
- [results/accessibility/](results/accessibility/README.md) has the accessibility audit of each variant.
- [results/agent-summary.md](results/agent-summary.md) puts the agent's pass rate next to the baseline suites.
- `results/baseline/` has the raw Playwright JSON report of each variant.
