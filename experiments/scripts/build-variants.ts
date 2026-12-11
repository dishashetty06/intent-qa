import { cpSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  MUTATIONS_DIR,
  output,
  REPO_ROOT,
  run,
  selectVariants,
  VARIANTS_DIR,
  type Variant,
} from './variants.ts'

// Builds every variant of the target app, or those named with --variant, from
// the committed HEAD:
// 1. create a Git worktree outside the project folder,
// 2. apply the variant's patch,
// 3. run the target app's unit tests, which must pass (same behavior),
// 4. build and copy the result to experiments/variants/<name>.

function warnAboutUncommittedChanges(): void {
  const changes = output(
    'git',
    ['status', '--porcelain', '--', 'apps/target-app', 'experiments/mutations'],
    REPO_ROOT,
  )
  if (changes.trim() !== '') {
    console.warn(
      'Warning: uncommitted changes in the target app or the patches are not part of the variants. Variants build from HEAD.',
    )
  }
}

/**
 * Removes a worktree completely. On Windows, `git worktree remove` leaves the
 * pnpm `node_modules` folders behind, because pnpm builds them from directory
 * junctions. `rmSync` deletes what is left, and `prune` drops the Git record.
 */
function removeWorktree(worktree: string): void {
  try {
    run('git', ['worktree', 'remove', '--force', worktree], REPO_ROOT)
  } catch {
    // Not registered any more: the folder is removed below.
  }
  rmSync(worktree, { recursive: true, force: true })
  run('git', ['worktree', 'prune'], REPO_ROOT)
}

function buildVariant(variant: Variant): void {
  const worktree = join(tmpdir(), `intentqa-${variant.name}`)
  const outDir = join(VARIANTS_DIR, variant.name)

  console.log(`\n=== ${variant.name}`)
  if (existsSync(worktree)) {
    removeWorktree(worktree)
  }
  run('git', ['worktree', 'add', '--detach', worktree, 'HEAD'], REPO_ROOT)

  try {
    if (variant.patch) {
      run('git', ['apply', join(MUTATIONS_DIR, variant.patch)], worktree)
    }
    run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], worktree)
    run('pnpm', ['--filter', '@intentqa/target-app', 'test'], worktree)
    run('pnpm', ['--filter', '@intentqa/target-app', 'build'], worktree)

    rmSync(outDir, { recursive: true, force: true })
    cpSync(join(worktree, 'apps', 'target-app', 'dist'), outDir, {
      recursive: true,
    })
    console.log(`Built ${variant.name} into ${outDir}`)
  } finally {
    removeWorktree(worktree)
  }
}

const variants = selectVariants(process.argv.slice(2))
warnAboutUncommittedChanges()
for (const variant of variants) {
  buildVariant(variant)
}
console.log(`\nBuilt ${String(variants.length)} variants.`)
