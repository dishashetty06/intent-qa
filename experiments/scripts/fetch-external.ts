import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  EXTERNAL_APPS,
  EXTERNAL_DIR,
  TODOMVC_COMMIT,
  TODOMVC_REPO,
} from './external.ts'
import { run } from './variants.ts'

// Downloads the prebuilt TodoMVC apps at a fixed commit into
// experiments/external/<name>. Only the `dist` folders are fetched:
//   pnpm experiment:fetch-external

const checkout = mkdtempSync(join(tmpdir(), 'intentqa-todomvc-'))
try {
  run('git', ['init', '--quiet'], checkout)
  run('git', ['remote', 'add', 'origin', TODOMVC_REPO], checkout)
  run(
    'git',
    [
      'sparse-checkout',
      'set',
      '--no-cone',
      ...EXTERNAL_APPS.map((app) => `/${app.distPath}/`),
    ],
    checkout,
  )
  run(
    'git',
    ['fetch', '--depth', '1', '--filter=blob:none', 'origin', TODOMVC_COMMIT],
    checkout,
  )
  run('git', ['checkout', '--quiet', 'FETCH_HEAD'], checkout)

  for (const app of EXTERNAL_APPS) {
    const source = join(checkout, app.distPath)
    if (!existsSync(join(source, 'index.html'))) {
      throw new Error(`${app.name}: no index.html in ${app.distPath}`)
    }
    const target = join(EXTERNAL_DIR, app.name)
    rmSync(target, { recursive: true, force: true })
    cpSync(source, target, { recursive: true })
    console.log(`Fetched ${app.name}`)
  }
} finally {
  rmSync(checkout, { recursive: true, force: true })
}
