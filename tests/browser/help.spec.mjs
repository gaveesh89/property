import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './privacy.mjs';

test('help-only enquiry saves without a purchase interest', async ({
  page,
}, info) => {
  let enquiry,
    verified = false;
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
              firstName: 'Pilot',
              helpOnly: true,
              tasks: ['renter_decision_help'],
            },
          }
        : { status: 401 }
    )
  );
  await page.route('**/api/renter', (r) => {
    enquiry = r.request().postDataJSON().renter;
    return r.fulfill({ status: 202 });
  });
  await page.route('**/api/verify', (r) => {
    verified = true;
    return r.fulfill({
      json: {
        helpOnly: true,
        routes: [],
        firstName: 'Pilot',
        outside: false,
        next: 'help',
      },
    });
  });
  await page.goto('/renter?route=help');
  await expect(
    page.getByRole('heading', { name: 'Get help with your decision' })
  ).toBeVisible();
  await expect(page.getByLabel('Postcode of')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: 'test-results/help-' + info.project.name + '.png',
    fullPage: true,
  });
  await page.getByLabel('First name').fill('Pilot');
  await page.getByLabel('Email address').fill('pilot@example.com');
  await page.getByLabel('I am 18').check();
  await page.getByLabel('I accept').check();
  await page.getByRole('button', { name: 'Save my help request' }).click();
  await expect(page).toHaveURL(/check-email/);
  expect(enquiry).toEqual({
    firstName: 'Pilot',
    email: 'pilot@example.com',
    adult: true,
    privacy: true,
    marketing: false,
    helpOnly: true,
  });
  await page.goto('/verify#' + 'a'.repeat(64));
  await page.getByRole('button', { name: 'Verify my email' }).click();
  await expect(page).toHaveURL(/manage#renter-help/);
  await expect(page.getByText('Help request saved')).toBeVisible();
  await expect(
    page.getByText('This is not a purchase interest.', { exact: false })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Ask Stay & Own to help approach my landlord' })
  ).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('conditional purchase timing stays private on the dashboard', async ({
  page,
}) => {
  const renter = {
    email: 'timing@example.com',
    firstName: 'Pilot',
    firstChoice: 'buy_current',
    buy_current: { postcode: 'SW1A 1AA', timing: 'depends' },
    adult: true,
    privacy: true,
    marketing: false,
  };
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
    r.fulfill({
      json: { scope: 'renter', status: 'active', marketing: false, renter },
    })
  );
  await page.goto('/manage');
  await page.getByRole('link', { name: 'Edit timing and private answers' }).click();
  await expect(
    page.getByText('Your timing depends on the price and terms.', {
      exact: false,
    })
  ).toBeVisible();
  await expect(
    page.getByText('does not contact your landlord', { exact: false })
  ).toBeVisible();
});
