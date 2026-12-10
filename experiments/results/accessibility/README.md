# Accessibility Audit of the Variants

This study checks the accessibility of every page that the recorded tests visit, on every variant. It needs no model calls. It asks two questions:

1. Do the problems that the audit finds explain where tests break?
2. Does the agent depend on an accessible app, like the suites that find elements by role and name?

## Method

`pnpm agent:audit` replays the four recorded tests (S1, S2, S4, S8). Before each step, and after the last one, it checks the page in two ways:

- **axe-core 4.14** with the WCAG 2.2 A and AA rules.
- **The tree rules**, on the accessibility tree that the agent reads: a control without a name, controls with the same role and name, and an element that looks clickable but is not a control. Only elements with a ref count, because the agent cannot act on the others.

An issue on the same element counts once, however many page states show it. When a replay stops at a failed step, the pages before that step are still checked.

## Results

| Variant | Page states | axe issues | Tree issues | Critical or serious |
| ------- | ----------: | ---------: | ----------: | ------------------: |
| V0-original | 37 | 1 | 1 | 1 |
| M1-rename-ids | 37 | 1 | 1 | 1 |
| M2-restyle | 37 | 1 | 1 | 1 |
| M3-reorder-dom | 37 | 1 | 1 | 1 |
| M4-retext | 4 (stopped at step 1) | 0 | 0 | 0 |
| M5-release | 4 (stopped at step 1) | 0 | 0 | 0 |
| A1-a11y-regression | 4 (stopped at step 1) | 2 | 1 | 3 |

Each folder has the generated `accessibility.md` and the `.json` with every page state.

## Findings

### 1. The M variants keep the app's accessibility

V0 to M3 have the same two issues:

- **color-contrast (serious, axe):** the text of the "Invalid email or password" alert is too light. Only S2 shows the alert.
- **ambiguous-name (moderate, tree):** the pipelines page has two links named "Upload data".

New ids, new classes and a new layout do not change these results. This matches the observation-size study, where the tree of M1 and M2 had the same size as V0. M4 and M5 rename the "Email" label, so the recordings stop at the first step. On the sign-in page they reach, the audit finds no issues.

### 2. A moderate issue explains a test failure

The two "Upload data" links have the same name, so a test cannot name the one it wants. Each suite works around this:

- The best-practice suite first finds the pipeline's list item, then the link inside it. M3 replaced the list with sections, and 5 of its 8 scenarios failed ([baseline-findings.md](../baseline-findings.md), Finding 2).
- The recorded S8 test clicks `link "Upload data" (number 2)`. It still passed on M3 only because M3 kept the order of the pipelines.

Both workarounds tie the test to the page structure. Unique names, such as "Upload data to Sales Transactions", would remove that tie. The audit flags the problem on the original app, before any test breaks.

### 3. An accessibility regression breaks the role-based suites

A1 changes no behavior: the target app's 117 unit tests pass. But on the sign-in page the labels are no longer linked to their fields:

- axe-core reports two **critical** `label` issues, for `#login-email` and `#login-password`.
- The tree rules report two unnamed textboxes.

Every test in the suites that find elements by role and name fails at the first step:

| Suite | A1 result | First failure |
| ----- | --------- | ------------- |
| best-practice | 0 of 8 | `getByLabel('Email')` |
| agent-recorded | 0 of 4 | `getByRole('textbox', { name: 'Email' })` |
| legacy | 7 of 8 | S8 at `//button[text()="Run anyway"]`, which is now a `div` |

The legacy suite uses ids, so it survives the missing labels. This shows the price of the best practice: a test that finds elements as a screen reader user does also breaks when the app stops working for a screen reader user.

### 4. The agent can pass where it cannot be recorded

In the first agent run on A1 (S2, `gpt-oss-120b`), the agent passed. It saw two textboxes without names and filled them from the "Email" and "Password" text next to them. The run took 6 steps and 8,120 tokens.

But the run cannot become a replayable test. `pnpm agent:record` refuses it: `e13 (textbox) has no accessible name to find it by`. A role locator needs a name. On an inaccessible app, the agent still works, but every run needs the model. The cheap replay layer of record-and-replay depends on accessible names.

[../agent-summary.md](../agent-summary.md) has all agent runs on A1 and the other variants.

## Limits

- On M4, M5 and A1 the recordings stop at the first step, so only the sign-in page was checked. The other two A1 changes (the Sign out icon without a name and the clickable `div`) are on later pages. The dashboard audits every page that an agent run sees, so an agent run on A1 shows them.
- Automated rules find only part of the WCAG problems. Many need a person to judge, such as whether a name describes its control well. A clean audit is not proof of an accessible app.
- The tree rules use the impact scale of axe-core, but their impact values are this project's own judgment.
