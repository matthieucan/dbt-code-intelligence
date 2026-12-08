import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'server/src/__tests__/**/*.test.ts',
      ...(process.env.DBT_FIXTURE_DIR ? ['server/src/__tests__/dbtFixture.integration.ts'] : []),
    ],
  },
});
