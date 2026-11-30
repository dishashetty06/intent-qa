# Experiments

This workspace holds the mutation experiment (PRD §7.1). The experiment changes the user interface of the target app without changing its behavior. It then measures which tests still pass.

## Variants

A variant is a build of the target app with one mutation applied. Each mutation is a Git patch file in `mutations/`.

| Variant        | Patch                            | What changes                                    |
| -------------- | -------------------------------- | ----------------------------------------------- |
| V0-original    | none                             | Nothing. This is the control.                   |
| M1-rename-ids  | `mutations/M1-rename-ids.patch`  | Element ids, with their labels and descriptions |
| M2-restyle     | `mutations/M2-restyle.patch`     | Style classes                                   |
| M3-reorder-dom | `mutations/M3-reorder-dom.patch` | Element order and nesting                       |
| M4-retext      | `mutations/M4-retext.patch`      | Labels of buttons, links, fields and the dialog |
| M5-release     | `mutations/M5-release.patch`     | M1 to M4 together                               |

## Rules

Every mutation follows these rules:

1. The behavior of the app stays the same.
2. `data-testid` attributes never change.
3. Every control keeps a role and an accessible name.
4. Each change is one that a real team makes.
5. Retext changes control labels only. Messages, statuses and data stay the same.

Each patch also updates the unit tests of the target app, as a real release does. The unit tests must pass on every variant. The baseline E2E suites do not change. That gap is the maintenance cost that the experiment measures.

## Running the Experiment

Run these commands from the repository root, in this order:

```sh
pnpm experiment:variants   # build every variant (about 5 minutes)
pnpm experiment:baseline   # run the three suites on every variant (about 15 minutes)
pnpm experiment:summary    # write results/baseline-summary.csv and .md
```

The variants build from the committed `HEAD`. Commit changes to the target app or the patches before you build. The Chromium browser for Playwright must be installed once, as the root README describes.

## Results

- [results/baseline-findings.md](results/baseline-findings.md) compares the results with the predictions in `apps/baseline-e2e/LOCATORS.md`.
- [results/baseline-summary.md](results/baseline-summary.md) has the tables. `baseline-summary.csv` has the same data for analysis.
- [results/observation-size/](results/observation-size/README.md) compares the tokens of the page as HTML and as the accessibility tree.
- `results/baseline/` has the raw Playwright JSON report of each variant.
