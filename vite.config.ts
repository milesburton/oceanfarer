import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

const commit = (): string => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'uncommitted';
  }
};

export default defineConfig({
  base: './',
  define: {
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    __BUILD_COMMIT__: JSON.stringify(commit()),
  },
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    // Hundreds of whole voyages are slow when measuring coverage.
    testTimeout: 60_000,
    include: ['test/**/*.test.ts'],
    coverage: {
      include: [
        'src/sim/**',
        'src/view/swell.ts',
        'src/view/palette.ts',
        'src/view/projection.ts',
        'src/view/land.ts',
        'src/ui/format.ts',
        'src/ui/panels.ts',
        'src/storage.ts',
      ],
      thresholds: { lines: 85, functions: 85 },
    },
  },
});
