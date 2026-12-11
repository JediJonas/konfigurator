import { defineConfig } from '@playwright/test';

/**
 * Så länge en förväntan väntar. Gränserna för fälten, delarna och ritningens
 * sidor räknas i bakgrunden eller efter att 3D-vyn har ritats, och i CI ritar
 * mjukvaran långsamt och maskinen varierar i fart. Playwrights 5 s räckte inte
 * alltid där, fast samma steg tar under en sekund lokalt.
 */
const EXPECT_TIMEOUT_MS = 15_000;
/** Ett test har flera sådana steg, så det får ta längre än Playwrights 30 s. */
const TEST_TIMEOUT_MS = 60_000;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: TEST_TIMEOUT_MS,
  expect: { timeout: EXPECT_TIMEOUT_MS },
  use: {
    baseURL: 'http://localhost:4173',
    // three.js behöver WebGL; i molnet och CI finns bara mjukvarurendering.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
