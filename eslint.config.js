import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['dist', 'dist-test', 'test-results', 'playwright-report']),
  js.configs.recommended,
  { files: ['**/*.{ts,tsx}'], extends: [tseslint.configs.strict] },
  { files: ['tests/**/*.ts', 'scripts/**/*.ts'], rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
  {
    files: ['src/**/*.{ts,tsx}', 'demo/**/*.{ts,tsx}'],
    extends: [hooks.configs.flat.recommended],
    // The living state of a surface changes every frame outside React, as everywhere in React Three Fiber.
    rules: { 'react-hooks/immutability': 'off' },
  },
)
