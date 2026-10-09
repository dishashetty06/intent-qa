# Baseline Findings

This file compares the baseline results with the predictions in [apps/baseline-e2e/LOCATORS.md](../../apps/baseline-e2e/LOCATORS.md). The full results are in [baseline-summary.md](baseline-summary.md). The raw Playwright reports are in `baseline/`.

## Setup

Each variant was built from commit `0a4d6b8` of the target app with one patch applied. The unit tests of the target app passed on every variant (117 of 117), so the behavior did not change. Both baseline suites ran on every variant. V0 ran each test three times and passed all 48 runs, so the suites have no flaky tests.

## Results

| Variant        | Best-practice passed | Legacy passed |
| -------------- | -------------------- | ------------- |
| V0-original    | 8 of 8               | 8 of 8        |
| M1-rename-ids  | 8 of 8               | 0 of 8        |
| M2-restyle     | 8 of 8               | 4 of 8        |
| M3-reorder-dom | 3 of 8               | 2 of 8        |
| M4-retext      | 0 of 8               | 5 of 8        |
| M5-release     | 0 of 8               | 0 of 8        |

All 50 failures were the same kind of failure: a locator found no element. No test failed because an element showed a wrong value. The mutations changed how elements are found, not what the app does.

## Predictions Compared With Results

| Mutation       | Prediction                                         | Result                                                   | Correct |
| -------------- | -------------------------------------------------- | -------------------------------------------------------- | ------- |
| M1-rename-ids  | Best practice: no effect. Legacy: id locators break. | Best practice passed all 8. Legacy failed all 8 at `#login-email`. | Yes |
| M2-restyle     | Best practice: no effect. Legacy: class locators break. | Best practice passed all 8. Legacy failed 4, at exactly its 3 class locators. | Yes |
| M3-reorder-dom | Best practice: little effect. Legacy: structure locators break. | Best practice failed 5. Legacy failed 6. | No, for best practice |
| M4-retext      | Both suites: text locators break.                  | Best practice failed all 8 at the "Sign in" button. Legacy failed 3 at XPath text locators. | Yes |
| M5-release     | Not predicted separately.                          | Both suites failed all 8.                                | — |

## Finding 1: Each locator style has its own weakness

Neither baseline survived every mutation. The legacy suite broke when ids, classes or structure changed. The best-practice suite survived ids and classes, but broke when visible text or the page structure changed. A combined release (M5) broke every test in both suites.

## Finding 2: Role locators also depend on structure

The prediction for M3 was wrong. The best-practice page object finds a pipeline through the `listitem` role, and M3 replaced the list with sections. That role comes from the page structure, so one structural change broke 5 scenarios: S4 checks the pipeline list, and S5 to S8 all start from it. "Use roles" therefore does not make a suite independent of structure.

## Finding 3: An early failure hides later locators

Every scenario starts at the login page. When a mutation breaks a sign-in locator, every scenario in that suite fails at the same step. This happened in M1 (legacy), M4 (best practice) and M5 (both suites). The locators after that step never ran, so these results say nothing about them. For example, M4 renamed the "Email" label to "Email address", but the best-practice locator `getByLabel('Email')` was never reached. One change on a shared page can fail a whole suite, which is one reason why E2E suites are expensive to maintain.

## What This Means for the Agent Experiment

The agent stores no locators. It reads the page at every step and chooses the next element from the intent. The agent experiment runs the same eight scenarios on the same six variants. The question is whether the agent passes where both baselines fail, especially in M3, M4 and M5. The agent results will be added next to these results.
