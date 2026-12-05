import { onTestFinished, vi } from 'vitest';

/**
 * Makes the browser report `platform` as `navigator.platform` until the test finishes, so a test runs as on that
 * device: `MacIntel` for an Apple one, `Win32` for one with Ctrl in place of the Command key. Call it before the root
 * registers, which reads the platform.
 */
export function onPlatform(platform: 'MacIntel' | 'Win32'): void {
  const spy = vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
  onTestFinished(() => spy.mockRestore());
}
