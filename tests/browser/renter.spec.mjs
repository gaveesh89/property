import { tabTo, typeInto } from './keyboard.mjs';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('renter registration and explicit email confirmation by keyboard', async ({
  page,
}, info) => {
  // Substitute external integrations at the browser boundary. Worker/D1 tests cover the writes.
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: `window.turnstile={render:(el,opts)=>{opts.callback('synthetic-challenge');return 'widget'},remove:()=>{}};`,
      })
  );
  let submissions = 0,
    confirmations = 0;
  await page.route('**/api/renter', async (r) => {
    const entry = r.request().postDataJSON().renter;
    expect(entry.firstChoice).toBe('new_build');
    expect(entry.email).toBe('sample@example.com');
    expect(entry.marketing).toBe(false);
    expect(entry.address).toBeUndefined();
    submissions++;
    await r.fulfill({ status: 202, body: '' });
  });
  await page.route('**/api/verify', async (r) => {
    expect(r.request().postDataJSON().proof).toBe('a'.repeat(64));
    confirmations++;
    await r.fulfill({
      json: {
        firstName: 'Example',
        firstChoice: 'new_build',
        routes: ['new_build'],
        outside: false,
      },
    });
  });
  await page.goto('/renter');
  const choose = async (name) => {
    const el = page.getByLabel(name, { exact: true });
    await tabTo(page, el);
    await page.keyboard.press('Space');
  };
  const next = async (name = 'Continue') => {
    const el = page.getByRole('button', { name, exact: true });
    await expect(el).toBeEnabled();
    await tabTo(page, el);
    await page.keyboard.press('Enter');
  };
  await choose("I'd consider buying a new-build home");
  await next();
  await typeInto(page, page.getByRole('textbox'), 'London');
  await next();
  await next();
  await choose('Not sure yet');
  await next();
  await choose('Skip this');
  await next();
  await typeInto(page, page.getByRole('textbox'), 'Example');
  await next();
  await typeInto(page, page.getByRole('textbox'), 'sample@example.com');
  await next();
  await choose('I am 18 or over');
  await choose('I accept the privacy notice (opens in a new tab)');
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  await page.screenshot({
    path: `test-results/renter-${info.project.name}.png`,
    fullPage: true,
  });
  await next('Register my interest');
  await expect(page).toHaveURL(/check-email$/);
  expect(submissions).toBe(1);
  await page.goto('/verify#' + 'a'.repeat(64));
  await expect(page).toHaveURL(/\/verify$/);
  expect(confirmations).toBe(0);
  await next('Verify my email');
  await expect(
    page.getByRole('heading', { name: 'Thanks, Example.' })
  ).toBeVisible();
  expect(confirmations).toBe(1);
});
