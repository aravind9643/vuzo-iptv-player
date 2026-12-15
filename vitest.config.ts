import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // only our own tests (not stray copies of node_modules)
    include: ['src/**/*.test.ts']
  }
})
