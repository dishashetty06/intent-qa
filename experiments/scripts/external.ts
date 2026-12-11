import { fileURLToPath } from 'node:url'

// Open-source apps that the agent is tested on, next to the project's own
// target app. They are TodoMVC implementations: the same to-do app, built to
// one shared specification by different authors in different frameworks.
// https://github.com/tastejs/todomvc (MIT License)

export const TODOMVC_REPO = 'https://github.com/tastejs/todomvc.git'
/** The commit the apps are taken from, so the experiment can be repeated. */
export const TODOMVC_COMMIT = 'ff43b02e59dfa604386bb382034b2cd07c2bcd8a'

export interface ExternalApp {
  /** Used as the variant name in the results, for example todomvc-react. */
  name: string
  /** The prebuilt app in the TodoMVC repository. */
  distPath: string
}

export const EXTERNAL_APPS: readonly ExternalApp[] = [
  { name: 'todomvc-react', distPath: 'examples/react/dist' },
  { name: 'todomvc-vue', distPath: 'examples/vue/dist' },
  { name: 'todomvc-svelte', distPath: 'examples/svelte/dist' },
  { name: 'todomvc-angular', distPath: 'examples/angular/dist/browser' },
  { name: 'todomvc-jquery', distPath: 'examples/jquery/dist' },
  // Lit renders into shadow DOM, a hard case for the accessibility tree.
  { name: 'todomvc-lit', distPath: 'examples/lit/dist' },
]

/** Where the fetched apps are kept. The folder is not committed. */
export const EXTERNAL_DIR = fileURLToPath(
  new URL('../external/', import.meta.url),
)

/** The intents for the TodoMVC apps, written to the shared specification. */
export const TODOMVC_INTENTS_DIR = fileURLToPath(
  new URL('../intents/todomvc/', import.meta.url),
)
