import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('private landlord comparison handles full price, changes and a vacant property', async ({
  page,
}, info) => {
  const writes = [];
  page.on('request', (r) => {
    if (r.method() === 'POST') writes.push(r.url());
  });
  await page.goto('/landlord/compare');
  const cash = page.getByRole('row', { name: /Cash released at completion/ });
  await expect(cash).toContainText('£250,000');
  await page.getByRole('button', { name: 'Try full price' }).focus();
  await page.keyboard.press('Enter');
  await expect(cash.getByRole('cell').nth(1)).toHaveText('£300,000');
  await page.getByRole('button', { name: 'Try a 10% concession' }).click();
  await page.getByText('Sale timing and costs', { exact: true }).click();
  await page.getByLabel('Tenant-sale costs (£)').fill('10000');
  await expect(cash).toContainText('£240,000');
  await page.getByLabel('Months to tenant sale').fill('6');
  await expect(
    page.getByRole('row', { name: /Year 1 investment income/ })
  ).toContainText('£6,000');
  await page.getByLabel('Months to tenant sale').fill('24');
  await expect(cash).toContainText('£240,000');
  await expect(
    page.getByText(
      'If a sale completes after year 1, the year 1 wealth figure still includes the property.'
    )
  ).toBeVisible();
  await expect(
    page.getByText(
      'Tax is excluded from these figures because one or more tax amounts are unknown.'
    )
  ).toBeVisible();
  await page.getByText('Sale timing and costs', { exact: true }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: `test-results/landlord-compare-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel('Example property').selectOption('vacant');
  await expect(
    page.getByRole('columnheader', { name: 'Tenant sale' })
  ).toHaveCount(0);
  await page.getByLabel('Open-market price, high (£)').fill('');
  await expect(page.getByRole('status')).toContainText(
    'Open-market price, high'
  );
  await page
    .getByRole('button', { name: 'Keep this private and finish' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Your comparison is closed' })
  ).toBeVisible();
  expect(writes).toEqual([]);
  expect(
    await page.evaluate(() => [localStorage.length, sessionStorage.length])
  ).toEqual([0, 0]);
});
