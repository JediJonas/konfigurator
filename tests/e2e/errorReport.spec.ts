import { expect, test } from '@playwright/test';

test('felrutan syns inte när appen startar utan fel', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Felmeddelanden' })).toHaveCount(0);
});

test('felrutan visar ett fel som inte fångas och går att stänga', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toBeVisible();
  await page.evaluate(() =>
    setTimeout(() => {
      throw new Error('Provfel');
    }),
  );
  const box = page.getByRole('region', { name: 'Felmeddelanden' });
  await expect(box.getByRole('textbox')).toHaveValue(/Error: Provfel/);
  await expect(box.getByRole('textbox')).toHaveValue(/WebGL 2: ja/);
  await box.getByRole('button', { name: 'Stäng' }).click();
  await expect(box).toBeHidden();
});

test('felrutan visar ett skript som inte går att ladda', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.src = './saknas.js';
    document.head.appendChild(script);
  });
  await expect(page.getByRole('region', { name: 'Felmeddelanden' }).getByRole('textbox')).toHaveValue(/Kunde inte ladda .*saknas\.js/);
});

test('?fel visar felrutan även utan fel', async ({ page }) => {
  await page.goto('/?fel');
  await expect(page.getByRole('region', { name: 'Felmeddelanden' }).getByRole('textbox')).toHaveValue(/Inga fel än/);
});

test('felrutan öppnas inte för ett fel från ett skript utanför appen men skriver in det', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sektion 1', exact: true })).toBeVisible();
  // Så ser ett fel ut från ett skript som webbläsaren döljer, t.ex. det Safari kör när delningsmenyn öppnas.
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' })));
  const box = page.getByRole('region', { name: 'Felmeddelanden' });
  await expect(box).toHaveCount(0);
  await page.evaluate(() =>
    setTimeout(() => {
      throw new Error('Provfel');
    }),
  );
  await expect(box.getByRole('textbox')).toHaveValue(/Script error\. \(från ett skript utanför appen\)/);
});
