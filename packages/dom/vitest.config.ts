import { playwright } from '@vitest/browser-playwright';
import { defineProject } from 'vitest/config';

// The DOM package is tested in a real browser: its job is native events and real elements.
export default defineProject({
  test: {
    browser: {
      enabled: true,
      headless: true,
      // The installed Chrome, so no browser download is needed.
      provider: playwright({ launchOptions: { channel: 'chrome' } }),
      instances: [{ browser: 'chromium' }],
      screenshotFailures: false,
    },
  },
});
