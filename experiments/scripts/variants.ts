import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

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
  { name: 'A1-a11y-regression', patch: 'A1-a11y-regression.patch' },
]

/** The variants with these names, or every variant for no names. */
export function variantsNamed(names: readonly string[]): readonly Variant[] {
  if (names.length === 0) {
    return VARIANTS
  }
  return names.map((name) => {
    const variant = VARIANTS.find((candidate) => candidate.name === name)
    if (variant === undefined) {
      throw new Error(
        `Unknown variant ${name}. Known: ${VARIANTS.map((known) => known.name).join(', ')}`,
      )
    }
    return variant
  })
}

/**
 * The variants named with `--variant <name>`, which may repeat, or every
 * variant when none is named. Throws for an unknown name.
 */
export function selectVariants(argv: readonly string[]): readonly Variant[] {
  const { values } = parseArgs({
    args: [...argv],
    options: { variant: { type: 'string', multiple: true } },
  })
  return variantsNamed(values.variant ?? [])
}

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
