import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export interface Variant {
  name: string
  /** Patch file in experiments/mutations, or null for the original app. */
  patch: string | null
}

export const VARIANTS: readonly Variant[] = [
  { name: 'V0-original', patch: null },
  { name: 'M1-rename-ids', patch: 'M1-rename-ids.patch' },
  { name: 'M2-restyle', patch: 'M2-restyle.patch' },
  { name: 'M3-reorder-dom', patch: 'M3-reorder-dom.patch' },
  { name: 'M4-retext', patch: 'M4-retext.patch' },
  { name: 'M5-release', patch: 'M5-release.patch' },
]

export const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url))
export const MUTATIONS_DIR = fileURLToPath(
  new URL('../mutations/', import.meta.url),
)
export const VARIANTS_DIR = fileURLToPath(
  new URL('../variants/', import.meta.url),
)
export const RESULTS_DIR = fileURLToPath(
  new URL('../results/', import.meta.url),
)

/**
 * The pnpm that started this script, from `npm_execpath`. Calling it directly
 * avoids a shell, which on Windows is otherwise needed to start `pnpm.cmd`.
 */
export function pnpmExecutable(): string {
  const execPath = process.env.npm_execpath
  if (!execPath) {
    throw new Error(
      'Run this script through pnpm, for example `pnpm experiment:variants`.',
    )
  }
  return execPath
}

/** Runs a command and streams its output. `pnpm` means the current pnpm. */
export function run(command: string, args: string[], cwd: string): void {
  const file = command === 'pnpm' ? pnpmExecutable() : command
  execFileSync(file, args, { cwd, stdio: 'inherit' })
}

export function output(command: string, args: string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: 'utf8' })
}
