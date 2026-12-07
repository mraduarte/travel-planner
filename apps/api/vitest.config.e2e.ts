import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgres://travel:travel@localhost:5432/travel_planner_test',
      JWT_ACCESS_SECRET: 'test-secret-with-at-least-32-characters!!',
      COOKIE_SECURE: 'false',
    },
    hookTimeout: 30_000,
  },
});
