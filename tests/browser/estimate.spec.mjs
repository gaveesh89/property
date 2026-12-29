import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('private estimates compare engine outputs and discard all selections', async ({
  page,
}, info) => {
  const writes = [];
  page.on('request', (request) => {
    if (request.method() === 'POST')
      writes.push(new URL(request.url()).pathname);
  });
  await page.goto('/renter/estimate');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'What might buying this home cost me?'
  );
  await expect(page.getByRole('cell', { name: '£101,142' })).toBeVisible();
  await page.getByLabel('Hypothetical concession').selectOption('5');
  await page.getByText('After 10 years', { exact: true }).click();
  await expect(
    page.getByRole('rowheader', { name: 'Mortgage principal repaid' }).last()
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `test-results/estimate-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Keep this private' }).click();
  await expect(page.getByText('Your estimate is closed')).toBeVisible();
  await page.getByRole('button', { name: 'Start a fresh estimate' }).click();
  await expect(page.getByLabel('Hypothetical concession')).toHaveValue('10');
  expect(writes).toEqual([]);
  expect(
    await page.evaluate(() => [localStorage.length, sessionStorage.length])
  ).toEqual([0, 0]);
});
