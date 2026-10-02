import js from '@eslint/js'
import prettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const browserApps = ['apps/dashboard', 'apps/target-app']

export default defineConfig([
  globalIgnores(['**/dist', '**/coverage']),

  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },

  {
    files: browserApps.map((app) => `${app}/src/**/*.{ts,tsx}`),
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },

  {
    files: ['apps/orchestrator/**/*.ts', '**/vite.config.ts'],
    languageOptions: { globals: globals.node },
  },

  // Must stay last: turns off rules that would conflict with Prettier.
  prettier,
])
