# IntentQA

Intent-driven autonomous web testing: an LLM agent reads a page's Accessibility Tree and carries out a plain-English test intent with Playwright. See [PRD.md](PRD.md) for the full requirements.

## Project Structure

```
apps/
  baseline-e2e/   Hand-written Playwright suites, the control group of the evaluation
  dashboard/      React + Vite UI for entering intents and watching live logs (port 5180)
  orchestrator/   Node.js + Fastify backend that runs the agent loop (port 3100)
  target-app/     React + Vite system under test (port 5181)
```

This is a pnpm workspaces monorepo (see `pnpm-workspace.yaml`). Linting, formatting and the base TypeScript settings live at the root and apply to every app.

## Prerequisites

- Node.js 24 or later (see `.nvmrc`)
- pnpm 12 (version pinned in `package.json` → `packageManager`; run `corepack enable` to use it automatically)

## Setup

```sh
pnpm install
cp .env.example .env
```

## Running

Run each app in its own terminal:

```sh
pnpm dev:orchestrator   # http://127.0.0.1:3100/health
pnpm dev:dashboard      # http://localhost:5180
pnpm dev:target         # http://localhost:5181
```

The orchestrator runs TypeScript directly with Node's built-in type stripping, so it has no build step.

## Quality Checks

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `pnpm check`        | Runs every check below, in order             |
| `pnpm format:check` | Verifies Prettier formatting                 |
| `pnpm lint`         | ESLint with type-aware `strictTypeChecked`   |
| `pnpm typecheck`    | `tsc` in strict mode for every workspace     |
| `pnpm test`         | Vitest unit tests                            |
| `pnpm format`       | Rewrites files with Prettier                 |
| `pnpm build`        | Production build of the dashboard and target |

## Dashboard

The dashboard starts test runs and shows each step live: what the replay or the agent did, the agent's reason, the tokens used and a screenshot of the page. Start the orchestrator and the dashboard, then open http://localhost:5180:

```sh
pnpm dev:orchestrator
pnpm dev:dashboard
```

It runs two kinds of test against any app URL:

- **Replay a recorded test.** This needs no model and uses no tokens. When a step fails and `LLM_API_KEY` is set, the agent takes over from that step (see [Self-Heal](#self-heal)).
- **Run the agent.** You pick a scenario from `experiments/intents/` or write a goal and expected outcomes. This needs `LLM_API_KEY` and uses model tokens.

The lists include the TodoMVC tests too: the intents T1 to T5 and the recording T1 from `experiments/recorded/todomvc/`. Serve a TodoMVC app first (see [experiments/README.md](experiments/README.md)) and give its URL as the target.

Under each run the dashboard shows an **Accessibility** panel. Before each step it checks the page with axe-core (WCAG 2.2 A and AA) and with the tree rules (see [Accessibility Audit](#accessibility-audit)), and lists each issue once with the pages where it was seen. The audit uses no tokens. It is saved as `accessibility.json` in the run folder.

One run goes at a time. The orchestrator sends the events to the browser as server-sent events (`GET /api/runs/<id>/events`), so it needs no extra service. Evidence goes to `apps/orchestrator/runs/`, the same as the command-line runs.

## Baseline E2E Suites

The baseline suites test the target app the traditional way, with hand-written Playwright tests. The same eight scenarios run twice: once with legacy CSS and XPath selectors, and once with Playwright's recommended role and label locators. [apps/baseline-e2e/LOCATORS.md](apps/baseline-e2e/LOCATORS.md) lists every locator and what it depends on.

Install the browser once:

```sh
pnpm --filter @intentqa/baseline-e2e exec playwright install chromium
```

Run both suites:

```sh
pnpm e2e:baseline
```

Playwright builds the target app and serves the production build on port 5182. To test an app that is already running, such as a mutated variant, set `TARGET_URL`:

```sh
TARGET_URL=http://localhost:5181 pnpm e2e:baseline
```

The JSON report goes to `apps/baseline-e2e/results/report.json`. Traces and screenshots of failed tests go to `apps/baseline-e2e/results/artifacts/`.

## Record and Replay

A passed agent run can become a normal Playwright test that needs no model. The test repeats the agent's steps and finds each element by its role and accessible name, which it reads from the snapshot that the agent saw:

```sh
pnpm agent:record --run apps/orchestrator/runs/<run folder>
```

The test goes to `apps/baseline-e2e/recorded/<scenario>.spec.ts`. `pnpm e2e:baseline` runs these tests as a third suite, `agent-recorded`, next to the two hand-written suites. They read `SECRET_PASSWORD` from the root `.env`, so the password is never in the file.

The command checks each run against the current verdict rules first. A run that passed under older, looser rules is refused, with the reason. Next to each test it saves the recording as `<scenario>.json`.

## Self-Heal

`agent:heal` runs a recording the cheap way first and calls the model only when it must:

```sh
pnpm agent:heal --url http://localhost:5181 --recording apps/baseline-e2e/recorded/S1.json
```

1. It replays the recorded steps with no model calls.
2. When a step fails, for example because a label was reworded, the agent takes over on the page where the replay stopped. It sees which steps the replay did, and the outcomes that the replay already checked still count.
3. When the agent passes, the steps that worked and the agent's new steps become a repaired test. It is saved in the run folder as `<scenario>.spec.ts` and `<scenario>.json`. Copy both to `apps/baseline-e2e/recorded/` to keep it.

Without `LLM_API_KEY`, or with `--replay-only`, the command only replays, and a failed step ends the run as BLOCKED. Use `--replay-only` to make sure that no model is called even when `.env` has a key. Evidence goes to `apps/orchestrator/runs/<time>-heal-<scenario>/`.

## Observation Size

`agent:measure` measures how many tokens the agent would need if it read the page as HTML instead of as the accessibility tree. It replays the recorded tests with no model calls and measures the page before each step:

```sh
pnpm agent:measure --url http://localhost:5181
```

It writes `observation-size.md` and `.json` to `experiments/results/observation-size/`. [The findings](experiments/results/observation-size/README.md) compare the original app with the variants.

## Accessibility Audit

The agent finds elements through the accessibility tree, as a screen reader does. A control that has no name or shares its name with another control is hard for the agent to find, and hard for a screen reader user too. `agent:audit` reports these problems on every page that the recorded tests visit. It replays the tests with no model calls:

```sh
pnpm agent:audit --url http://localhost:5181
```

Each page is checked in two ways:

| Source     | What it checks                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| axe-core   | The WCAG 2.2 A and AA rules, for example a field without a label or text with too little contrast                                                                                                                         |
| Tree rules | The tree that the agent reads: a control without a name (`unnamed-control`), controls with the same role and name (`ambiguous-name`), and an element that looks clickable but is not a control (`clickable-without-role`) |

It writes `accessibility.md` and `.json` to `experiments/results/accessibility/`. When a replay stops at a failed step, the pages before that step are still checked. [The findings](experiments/results/accessibility/README.md) compare the variants.

## Agent Experiment

`experiment:agent` runs the agent on the built variants and saves one result per run. It runs again where it stopped, so it can continue over several days on the free tier:

```sh
pnpm experiment:agent --model openai/gpt-oss-120b --variant M4-retext --repeats 3
pnpm experiment:summary-agent
```

Without `--variant` it runs every variant, and without `--scenario` every intent in `experiments/intents/`. `--max-runs` limits the runs of one call. The command stops when the model API fails, for example when the daily tokens are used up, and does not save that run. The summary puts the agent's pass rate next to the baseline suites in `experiments/results/agent-summary.md`. [experiments/README.md](experiments/README.md) explains the variants.

## Continuous Integration

`.github/workflows/ci.yml` runs on every push and pull request:

1. **check** runs `pnpm check` and the production builds.
2. **baseline-e2e** runs the three Playwright suites.
3. **self-heal** replays each recorded test with no model. When a replay fails and the repository has an `LLM_API_KEY` secret, the agent takes over and saves a repaired test in the uploaded `self-heal-runs` files. Without the secret, a failed replay fails the job.

This is the cost model of the project: every run replays for free, and the model is called only when the app has changed under a test.
