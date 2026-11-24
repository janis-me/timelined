/** Whether the device is an Apple one, which has the Command key where others have Ctrl. Read when it is called, so a test can set the platform. */
export function isApple(): boolean {
  return /Mac|iPhone|iPad/.test(navigator.platform);
}
