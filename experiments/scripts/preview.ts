import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { REPO_ROOT } from './variants.ts'

const TARGET_APP_DIR = join(REPO_ROOT, 'apps', 'target-app')
const VITE_BIN = join(TARGET_APP_DIR, 'node_modules', 'vite', 'bin', 'vite.js')

/** Serves a built variant with `vite preview` on `port`. */
export function startPreview(distDir: string, port: number): ChildProcess {
  // Started with Node directly, so that kill() stops the server itself.
  return spawn(
    process.execPath,
    [
      VITE_BIN,
      'preview',
      '--outDir',
      distDir,
      '--port',
      String(port),
      '--strictPort',
    ],
    { cwd: TARGET_APP_DIR, stdio: 'ignore' },
  )
}

export async function waitForServer(
  url: string,
  timeoutMs = 30_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) {
        return
      }
    } catch {
      // Not listening yet.
    }
    await sleep(250)
  }
  throw new Error(`The preview server did not start on ${url}`)
}
