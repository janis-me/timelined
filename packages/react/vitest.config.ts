import { playwright } from '@vitest/browser-playwright';
import { defineProject } from 'vitest/config';

// The adapter is tested in a real browser, through the elements it renders.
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
