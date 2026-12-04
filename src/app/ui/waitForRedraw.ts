/** Väntar tills React och 3D-vyn har ritat om efter en ändring i tillståndet. */
export function waitForRedraw(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}
