import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Fäller ut Sektion 1 i panelen. Ett hus med bara en sektion, som mallen,
 * öppnas med Hus valt och ingen sektion utfälld (ägarens val).
 */
export async function openFirstSection(page: Page) {
  const section = page.getByRole('button', { name: 'Sektion 1', exact: true });
  await expect(section).toBeVisible();
  if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click();
}

/** Fäller ut en vägg eller Tak, och Sektion 1 först om ingen sektion med den är utfälld. */
export async function openWall(page: Page, name: string) {
  const wall = page.getByRole('button', { name, exact: true });
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toBeVisible();
  if ((await wall.count()) === 0) await openFirstSection(page);
  if ((await wall.getAttribute('aria-expanded')) !== 'true') await wall.click();
}
