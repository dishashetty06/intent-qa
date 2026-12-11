import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { EXTERNAL_APPS, EXTERNAL_DIR, TODOMVC_INTENTS_DIR } from './external.ts'
import { REPO_ROOT, VARIANTS, VARIANTS_DIR } from './variants.ts'

/** An app that the agent experiment runs on, with its tests. */
export interface Target {
  name: string
  /** The built app, served as static files. */
  distDir: string
  /** Where to build or fetch it when it is missing. */
  howToGet: string
  intentsDir: string
}

const INTENTS_DIR = join(REPO_ROOT, 'experiments', 'intents')

export const TARGETS: readonly Target[] = [
  ...VARIANTS.map((variant) => ({
    name: variant.name,
    distDir: join(VARIANTS_DIR, variant.name),
    howToGet: 'pnpm experiment:variants',
    intentsDir: INTENTS_DIR,
  })),
  ...EXTERNAL_APPS.map((app) => ({
    name: app.name,
    distDir: join(EXTERNAL_DIR, app.name),
    howToGet: 'pnpm experiment:fetch-external',
    intentsDir: TODOMVC_INTENTS_DIR,
  })),
]

/**
 * The targets with these names. Without names, the variants of the target
 * app, which is what the experiment ran before the external apps were added.
 */
export function targetsNamed(names: readonly string[]): readonly Target[] {
  if (names.length === 0) {
    return TARGETS.filter((target) =>
      VARIANTS.some((variant) => variant.name === target.name),
    )
  }
  return names.map((name) => {
    const target = TARGETS.find((candidate) => candidate.name === name)
    if (target === undefined) {
      throw new Error(
        `Unknown variant or app ${name}. Known: ${TARGETS.map((known) => known.name).join(', ')}`,
      )
    }
    return target
  })
}

/** The intent ids in a folder, such as S1, sorted. */
export function intentIds(intentsDir: string): string[] {
  return readdirSync(intentsDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort()
}
