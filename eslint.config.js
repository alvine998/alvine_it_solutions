import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // The existing API and admin clients still use untyped response payloads.
      // Keep surfacing them during lint while migrating those contracts to
      // generated API types.
      '@typescript-eslint/no-explicit-any': 'warn',
      // These checks catch useful React issues, but the current application
      // still relies on effect-driven loading and stateful form workflows.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-vars': 'warn',
      'prefer-const': 'warn',
      'react-refresh/only-export-components': 'warn',
    },
  },
])
