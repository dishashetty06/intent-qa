# Findings: Open-Source Apps (TodoMVC)

The mutation study uses this project's own target app. This study asks whether the approach works on apps that other people wrote, which the agent has never seen.

## Setup

- **Apps:** six [TodoMVC](https://github.com/tastejs/todomvc) apps (MIT License) at commit `ff43b02`: React, Vue, Svelte, Angular, jQuery and Lit. They are the same to-do app, built to one shared specification by different authors in different frameworks. Lit puts the app inside shadow DOM.
- **Tests:** five intents written from the specification, T1 to T5 (`experiments/intents/todomvc/`): add todos, complete one, filter, clear completed and complete all.
- **Agent change:** TodoMVC adds a todo when the user presses Enter and has no Add button. The agent got a `press` action for Enter, Escape and Tab. No intent tells it to press Enter.
- **Commands:** `pnpm experiment:fetch-external`, `pnpm experiment:agent --variant todomvc-react ...`, `pnpm experiment:audit-external`.

## Results

### Agent runs

| Model | App | Passed | Not passed |
| ----- | --- | -----: | ---------- |
| gpt-oss-120b | React | 2 of 2 (T1, T2) | - |
| gpt-oss-20b | Angular | 3 of 5 | T4 FAIL, T5 BLOCKED |
| gpt-oss-20b | Lit | 2 of 4 | T3, T4 BLOCKED (T5 not run) |
| gpt-oss-20b | React | 1 of 5 | T1, T2, T4, T5 BLOCKED |

The free-tier daily token limit stopped the runs. The 120b runs on the other apps and tests are not done yet. [agent-summary.md](agent-summary.md) has every run.

### Accessibility audit

From [accessibility/todomvc-summary.md](accessibility/todomvc-summary.md). Each app was audited empty and with two todos, one completed. No model was called.

| App | Critical | Serious | Rules |
| --- | -------: | ------: | ----- |
| React | 2 | 1 | label, unnamed-control |
| Vue | 3 | 1 | button-name, label, unnamed-control |
| Svelte | 2 | 1 | label, unnamed-control |
| Angular | 3 | 4 | label, list, listitem, unnamed-control |
| jQuery | 3 | 1 | button-name, label, unnamed-control |
| Lit | 2 | 5 | label, html-has-lang, list, listitem, unnamed-control |

## Findings

### 1. The agent works on apps it has never seen

With no change to its prompt for TodoMVC, the agent passed tests on React, Angular and Lit. It found the input, worked out that Enter adds a todo, used the checkboxes and filter links, and checked the counter text. Lit's shadow DOM did not matter: the accessibility tree that the agent reads includes it, and Playwright's role locators reach into it.

The scripted suites of the mutation study could not do this. They were written for one app, and each new app needs new tests. The agent needed only the five intents in plain English, and the same intents work on all six apps.

### 2. The smaller model is the weak point, not the method

All 8 runs of gpt-oss-20b that did not pass failed because of the model, not the app:

- 5 were stopped after 3 replies that were not valid JSON, or a finish without a reason.
- 2 were stopped because the model repeated the same action 3 times.
- 1 (Angular T4) is a false FAIL: the model finished with FAIL at the first step, before it added a todo, and said the page had no controls to complete or clear todos. These controls appear only after a todo is added. Rule 9 of the prompt forbids this, and the smaller model broke it.

The verdict rules caught every one of these. No run passed without the checklist of outcomes, so the errors cost runs but gave no false passes. gpt-oss-120b passed both of its TodoMVC runs, and 18 of 19 runs on the target app variants. A fair comparison needs the same tests on both models, which is still to do.

### 3. Every app has the same accessibility problem, and it limits recording

All six apps have checkboxes without an accessible name: axe-core reports them as critical `label` issues, and the tree rules report them as unnamed controls. Each todo's checkbox has no label. A screen reader user hears "checkbox, not checked" without the todo text.

This has a direct cost for record and replay:

- T1 only types and presses Enter in the named input. Its passed run was recorded. The replay passed with no model: 7 steps, 0 tokens, 4.3 seconds, against 15,637 tokens and 64 seconds for the agent run.
- T2 passed, but `pnpm agent:record` refused it: `e16 (checkbox) has no accessible name to find it by`. T3 to T5 also use the checkboxes, so no test that completes a todo can be recorded.

This is the same result as the A1 variant in [accessibility/README.md](accessibility/README.md), Finding 4, but here nobody broke the app on purpose. The problem is in the reference apps of a well-known open-source project. On these apps every test that completes a todo needs the model on every run.

### 4. Framework structure causes accessibility problems

Angular and Lit also break the list structure (`list` and `listitem`, serious). Each framework puts its own component element, such as `<app-todo-item>` or `<todo-item>`, between the `<ul>` and its `<li>` elements, so assistive technology no longer sees a list. The apps on other frameworks have no such issue.

The delete button shows the difference between authors. All the apps hide it until the pointer is over a todo. React and Svelte give it a name with `aria-label` ("Delete todo", "Delete"), while Vue and jQuery do not, so axe-core reports `button-name` (critical). The audit saw the button only on the completed todo, because the pointer was still over that todo after the click on its checkbox.

### 5. Recordings are tied to one app's names

The React app names its input "New Todo Input", while Lit names it "What needs to be done?". A recording made on React finds the input by its name, so it does not replay on Lit. The agent, which reads the page each time, has no such problem. The same intent works on every app, but each recording works only on the app it was made on.

## Limits

- Few runs: one run per test, and the 120b runs cover only React T1 and T2. The pass rates are not stable estimates.
- The intents avoid two features of the specification. Deleting a todo needs the pointer over it, and the agent has no hover action. Editing needs a double click, which the agent also does not have.
- The audit checks two page states per app. The filtered views and the edit mode were not audited.
- The runs before the `press` action was added used a prompt without it. All TodoMVC runs used the new prompt.
