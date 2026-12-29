import { tabTo, typeInto, selectWithKeys } from './keyboard.mjs';
import { test, expect } from './privacy.mjs';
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
  let interest;
  await page.route('**/api/profile', (r) =>
    r.fulfill(
      interest
        ? { json: { scope: 'renter', status: 'active', renter: interest } }
        : { status: 401 }
    )
  );
  let submissions = 0,
    confirmations = 0;
  await page.route('**/api/renter', async (r) => {
    const entry = r.request().postDataJSON().renter;
    interest = entry;
    expect(entry.new_build.details).toEqual({
      home: { type: 'flat', beds: 'two' },
      updates: false,
    });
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
        requestedSearch: 'new_build',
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
  await tabTo(page, page.getByRole('link', { name: /Buy a new-build home/ }));
  await page.keyboard.press('Enter');
  await typeInto(page, page.getByLabel('Preferred areas'), 'London');
  await selectWithKeys(page, page.getByLabel('Home type'), 'flat');
  await selectWithKeys(page, page.getByLabel('Bedrooms'), 'two');
  await next();
  await selectWithKeys(page, page.getByLabel('Move window'), 'not_sure');
  await next('Review my preferences');
  await typeInto(page, page.getByLabel('First name'), 'Example');
  await typeInto(page, page.getByLabel('Email address'), 'sample@example.com');
  await choose('I am 18 or over');
  await choose('I accept the privacy notice (opens in a new tab)');
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  await page.screenshot({
    path: `test-results/renter-${info.project.name}.png`,
    fullPage: true,
  });
  await next('Save my preferences');
  await expect(page).toHaveURL(/check-email$/);
  expect(submissions).toBe(1);
  await page.goto('/verify#' + 'a'.repeat(64));
  await expect(page).toHaveURL(/\/verify$/);
  expect(confirmations).toBe(0);
  await next('Verify my email');
  await expect(
    page.getByRole('heading', { name: 'Thanks, Example.' })
  ).toBeVisible();
  await expect(page.getByText('Flat · 2 bedrooms')).toBeVisible();
  await expect(page.getByText(/There are no new builds/)).toBeVisible();
  expect(confirmations).toBe(1);
});

test('a renter can explore or go directly to their chosen interest', async ({
  page,
}, info) => {
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: `window.turnstile={render:(el,opts)=>{opts.callback('synthetic-challenge');return 'widget'},remove:()=>{}};`,
      })
  );
  await page.goto('/renter');
  await page.screenshot({
    path: 'test-results/renter-entry-' + info.project.name + '.png',
    fullPage: true,
  });
  await page.getByText(/I’m not sure yet/).click();
  await expect(
    page.getByRole('link', { name: 'Try a private cost comparison' })
  ).toBeVisible();
  await page.getByRole('link', { name: /Buy the home I rent/ }).click();
  await page.getByRole('link', { name: /See what buying could cost/ }).click();
  await page.getByLabel('Monthly rent (£)').fill('2050');
  await page
    .getByRole('link', { name: 'Register my interest in buying this home' })
    .click();
  await expect(page.getByLabel('Postcode of the home you rent')).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Monthly rent (£)')).toHaveValue('1800');
  await page.goto('/renter');
  await page.getByRole('link', { name: /Rent now, buy later/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Rent now, buy later'
  );
});

test('rent first branches preserve answers, separate timelines and reuse a future search', async ({
  page,
}, info) => {
  const renter = {
    email: 'maya@example.com',
    firstName: 'Maya',
    firstChoice: 'new_build',
    new_build: {
      areas: 'Leeds',
      timing: '0-6m',
      details: {
        home: { type: 'flat', beds: 'two' },
        arrangement: 'either',
        updates: true,
      },
    },
    adult: true,
    privacy: true,
    marketing: false,
  };
  await page.route('**/api/profile', (r) =>
    r.fulfill({ json: { scope: 'renter', status: 'active', renter } })
  );
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: "window.turnstile={render:(el,opts)=>{opts.callback('synthetic');return 'widget'},remove:()=>{}};",
      })
  );
  const changes = [];
  await page.route('**/api/change', (r) => {
    changes.push(r.request().postDataJSON().change);
    return r.fulfill({ status: 204 });
  });
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click();
  await page.goto('/renter?route=rent_to_buy');
  await page.getByLabel('Stay in my current home').check();
  await click('Continue');
  await expect(page.getByLabel('Preferred areas')).toHaveCount(0);
  await page.getByLabel('Purchase window').selectOption('1-2y');
  await click('Review my preferences');
  await expect(page.getByText('1 to 2 years', { exact: true })).toBeVisible();
  await click('Edit location');
  await page.getByLabel('Either would work').check();
  await click('Continue');
  await expect(page.getByLabel('Preferred areas')).toHaveValue('Leeds');
  await expect(page.getByLabel('Bedrooms')).toHaveValue('two');
  await page.getByLabel('Preferred areas').fill('York');
  await page.getByLabel('Comfortable monthly rent').fill('1400');
  await click('Continue');
  await page.getByLabel('How long would you rent').selectOption('12');
  await expect(page.getByText(/12–18 months from now/)).toBeVisible();
  await page.getByLabel('Change the purchase window').selectOption('2y+');
  await page.getByLabel('If you stay here').selectOption('0-6m');
  await click('Review my preferences');
  await expect(page.getByLabel('Email me relevant updates')).not.toBeChecked();
  await page.getByLabel('Email me relevant updates').check();
  await click('Edit home');
  await expect(page.getByLabel('Comfortable monthly rent')).toHaveValue('1400');
  await click('Continue');
  await click('Review my preferences');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: 'test-results/rent-first-' + info.project.name + '.png',
    fullPage: true,
  });
  await click('Save my preferences');
  await expect(
    page.getByRole('link', { name: 'Check my current home privately' })
  ).toBeVisible();
  expect(changes[0]).toEqual({
    kind: 'save_search',
    search: {
      rent_to_buy: {
        areas: 'York',
        location: 'either',
        timing: '2y+',
        details: {
          updates: true,
          currentTiming: '0-6m',
          home: {
            window: '0-6m',
            type: 'flat',
            beds: 'two',
            monthly: 1400,
            duration: '12',
            corrected: true,
          },
        },
      },
    },
  });
  await page.goto('/renter?route=rent_to_buy');
  await page.getByLabel('Move to another home').check();
  await click('Continue');
  await page.getByLabel('I’m flexible about rent').check();
  await click('Continue');
  await page.getByLabel('How long would you rent').selectOption('not_sure');
  await click('Review my preferences');
  await click('Save my preferences');
  await expect(page.getByText('Your preferences are saved')).toBeVisible();
  expect(changes[1].search.rent_to_buy.details.home.monthly).toBe('flexible');
  await expect(
    page.getByRole('link', { name: 'Check my current home privately' })
  ).toHaveCount(0);
});
