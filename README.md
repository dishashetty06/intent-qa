# IntentQA

Intent-driven autonomous web testing: an LLM agent reads a page's Accessibility Tree and carries out a plain-English test intent with Playwright. See [PRD.md](PRD.md) for the full requirements.

## Project Structure

```
apps/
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
