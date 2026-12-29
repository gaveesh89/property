import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './privacy.mjs';

test('registration resumes at the exact home without activating checks automatically', async ({
  page,
}, info) => {
  let renter,
    verified = false,
    checks = null;
  const changes = [];
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: "window.turnstile={render:(el,opts)=>{opts.callback('synthetic');return 'widget'},remove:()=>{}};",
      })
  );
  await page.route('**/api/offers', (r) => r.fulfill({ status: 401 }));
  await page.route('**/api/profile', (r) =>
    r.fulfill(
      verified
        ? {
            json: {
              scope: 'renter',
              status: 'active',
              marketing: false,
              renter,
              checks,
            },
          }
        : { status: 401 }
    )
  );
  await page.route('**/api/renter', (r) => {
    renter = r.request().postDataJSON().renter;
    return r.fulfill({ status: 202 });
  });
  await page.route('**/api/verify', (r) => {
    verified = true;
    return r.fulfill({
      json: {
        routes: ['buy_current'],
        firstChoice: 'buy_current',
        firstName: 'Pilot',
        outside: false,
        next: 'checks',
      },
    });
  });
  await page.route('**/api/change', (r) => {
    const { change } = r.request().postDataJSON();
    changes.push(change);
    if (change.kind === 'activate_checks') {
      renter.address = change.address;
      renter.privateCheck = true;
      checks = {
        state: 'active',
        revision: 1,
        confirmed: 1800000000,
        expires: 1831536000,
      };
    }
    return r.fulfill({ status: 204 });
  });
  await page.goto('/renter?route=buy_current&next=checks');
  await expect(page.getByLabel('Postcode of')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: 'test-results/register-' + info.project.name + '.png',
    fullPage: true,
  });
  await page.getByLabel('Postcode of').fill('SW1A 1AA');
  await page.getByLabel('When might').selectOption('depends');
  await page.getByLabel('First name').fill('Pilot');
  await page.getByLabel('Email address').fill('pilot@example.com');
  await page.getByLabel('I am 18').check();
  await page.getByLabel('I accept').check();
  await page.getByRole('button', { name: 'Save my interest' }).click();
  await expect(page).toHaveURL(/check-email/);
  expect(renter.marketing).toBe(false);
  expect(renter.buy_current).toEqual({
    postcode: 'SW1A 1AA',
    timing: 'depends',
    entry: 'direct',
    next: 'checks',
  });
  expect(renter.address).toBeUndefined();
  await page.goto('/verify#' + 'a'.repeat(64));
  await page.getByRole('button', { name: 'Verify my email' }).click();
  await expect(page).toHaveURL(/manage#checks/);
  await expect(page.getByLabel('Postcode', { exact: true })).toHaveValue(
    'SW1A 1AA'
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel('Building number').fill('21');
  await page.getByLabel('Street', { exact: true }).fill('Example Road');
  await page.getByLabel('I currently rent').check();
  await page.getByRole('button', { name: 'Activate free checks' }).click();
  expect(changes).toHaveLength(0);
  await page.getByLabel('Check this home now').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Active', { exact: true })).toBeVisible();
  expect(changes[0]).toMatchObject({
    kind: 'activate_checks',
    revision: 0,
    occupied: true,
    permission: true,
  });
  await page
    .locator('#checks')
    .screenshot({ path: 'test-results/checks-' + info.project.name + '.png' });
  await page.getByText('What matters to me', { exact: false }).click();
  await page.locator('input[value="fair"]').check();
  await page.locator('input[name="conditions"][value="unsure"]').check();
  await expect(page.locator('input[value="fair"]')).not.toBeChecked();
  await page.getByRole('button', { name: 'Save private answers' }).click();
  await expect.poll(() => changes.length).toBe(2);
  expect(changes[1]).toEqual({
    kind: 'purchase_answers',
    conditions: ['unsure'],
    support: [],
  });
});
