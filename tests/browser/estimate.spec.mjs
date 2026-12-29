import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('private estimates compare engine outputs and discard all selections', async ({
  page,
}, info) => {
  const writes = [];
  const events = [];
  await page.route('**/api/comparison', (r) => {
    events.push(r.request().postDataJSON());
    return r.fulfill({ status: 204 });
  });
  page.on('request', (request) => {
    if (request.method() === 'POST')
      writes.push(new URL(request.url()).pathname);
  });
  await page.goto('/renter/estimate');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'What might buying this home cost me?'
  );
  await expect(page.getByText('Stamp duty needs buyer status')).toBeVisible();
  await expect(page.getByText('£2,605.15', { exact: true })).toBeVisible();
  await page
    .getByLabel('Buyer status for stamp duty')
    .selectOption('first_time');
  await expect(page.getByRole('cell', { name: '£103,642' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '£101,142' })).toBeVisible();
  await page.getByLabel('Purchase price (£)').fill('450000');
  await page.getByLabel('Deposit unit').selectOption('percent');
  await expect(page.getByLabel('Assumed deposit')).toHaveValue('20');
  await expect(
    page.getByRole('cell', { name: '£405,000', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: '£81,000', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: '£500,000', exact: true }).first()
  ).toBeVisible();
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
  await page.getByRole('button', { name: 'Finish privately' }).click();
  await expect(page.getByText('Your estimate is closed')).toBeVisible();
  await page.getByRole('button', { name: 'Start a fresh estimate' }).click();
  await expect(page.getByLabel('Purchase price (£)')).toHaveValue('500000');
  await expect(page.getByLabel('Estimated home value (£)')).toHaveValue(
    '500000'
  );
  await expect(page.getByLabel('Buyer status for stamp duty')).toHaveValue(
    'unknown'
  );
  expect(writes.every((path) => path === '/api/comparison')).toBe(true);
  expect(events.some((e) => e.event === 'completed')).toBe(true);
  for (const event of events) {
    expect(Object.keys(event).sort()).toEqual(['event', 'session']);
    expect(event.session).toMatch(/^[a-f0-9-]{36}$/);
  }
  expect(
    await page.evaluate(() => [localStorage.length, sessionStorage.length])
  ).toEqual([0, 0]);
});
