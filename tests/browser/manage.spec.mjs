import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('renter can review preferences and cancel or confirm withdrawal', async ({
  page,
}, info) => {
  const renter = {
    email: 'review@example.com',
    firstName: 'Example',
    firstChoice: 'buy_current',
    buy_current: {
      postcode: 'M1 1AA',
      timing: 'not_sure',
      discussed: 'no',
      optionsFirst: false,
    },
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
  await page.route('**/api/profile', (r) =>
    r.fulfill({
      json: { scope: 'renter', status: 'active', marketing: false, renter },
    })
  );
  await page.route('**/api/offers', (r) => r.fulfill({ status: 401 }));
  const changes = [];
  await page.route('**/api/change', async (r) => {
    changes.push(r.request().postDataJSON().change.kind);
    await r.fulfill({ status: 204 });
  });
  await page.goto('/manage');
  await expect(
    page.getByRole('heading', { name: 'My homeownership journey' })
  ).toBeVisible();
  await expect(
    page.getByText('Only your postcode is saved.', { exact: false })
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Edit timing and private answers' })
    .click();
  await expect(page.getByLabel('When might you consider buying?')).toHaveValue(
    'not_sure'
  );
  await page.getByRole('button', { name: 'Delete my details' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(changes).toEqual([]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `test-results/manage-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Withdraw all interests' }).click();
  await page.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your interest has been withdrawn'
  );
  expect(changes).toEqual(['withdraw']);
});

test('Maya can edit and withdraw one search without affecting a shared home', async ({
  page,
}, info) => {
  const renter = {
    email: 'maya@example.com',
    firstName: 'Maya',
    firstChoice: 'buy_current',
    buy_current: { postcode: 'M1 1AA', timing: 'depends' },
    rent_to_buy: { location: 'current', timing: '1-2y' },
    new_build: { areas: 'North London', timing: 'not_sure' },
    privateCheck: true,
    address: {
      unit: '2',
      building: '14',
      street: 'Example Lane',
      postcode: 'M1 1AA',
    },
    adult: true,
    privacy: true,
    marketing: false,
  };
  const profile = {
    scope: 'renter',
    status: 'active',
    renter,
    interestIds: { buy_current: 'a', rent_to_buy: 'b', new_build: 'c' },
    tasks: ['renter_reminder'],
    conditions: ['fair'],
    support: ['upfront'],
    checks: {
      state: 'active',
      confirmed: 1800000000,
      expires: 1831536000,
      revision: 1,
      moved_in: '2024-03',
      due: 1,
    },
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
  await page.route('**/api/profile', (r) => r.fulfill({ json: profile }));
  const changes = [];
  await page.route('**/api/change', async (r) => {
    const { change } = r.request().postDataJSON();
    changes.push(change);
    if (change.kind === 'save_search') {
      renter.new_build = change.search.new_build;
      profile.interestIds.new_build = 'd';
    }
    if (change.kind === 'withdraw_interest') {
      delete renter[change.route];
      delete profile.interestIds[change.route];
    }
    await r.fulfill({ status: 204 });
  });
  await page.goto('/manage');
  await expect(
    page.getByText('Welcome back, Maya.', { exact: false })
  ).toBeVisible();
  await expect(
    page.getByText('Simulated six-month check-in', { exact: false })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Cancel my reminder' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Request a reminder' })
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: 'test-results/journey-' + info.project.name + '.png',
  });
  const card = page
    .locator('.interest-card')
    .filter({ hasText: 'Buy a new build' });
  await card.getByText('Edit this interest').focus();
  await page.keyboard.press('Enter');
  await card.getByLabel('Preferred areas').fill('East London');
  await card.getByLabel('Home type').selectOption('house');
  await card.getByLabel('Bedrooms').selectOption('flexible');
  await card.getByRole('button', { name: 'Continue' }).click();
  await card.getByRole('button', { name: 'Review my preferences' }).click();
  await card.getByRole('button', { name: 'Save my preferences' }).click();
  await expect(card.getByText('East London', { exact: false })).toBeVisible();
  await card.getByRole('button', { name: 'Withdraw this interest' }).click();
  await card.getByRole('button', { name: 'Confirm this withdrawal' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByText('2 saved interests')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Rent first, buy later' })
  ).toBeVisible();
  await page
    .locator('.interest-card')
    .filter({ hasText: 'Buy my current home' })
    .getByRole('button', { name: 'Withdraw this interest' })
    .click();
  await expect(
    page.getByText(/shared checks for both interests/)
  ).toBeVisible();
  await page.getByRole('button', { name: 'Keep this interest' }).click();
  expect(changes.map((c) => c.kind)).toEqual([
    'save_search',
    'withdraw_interest',
  ]);
  expect(changes[1]).toEqual({
    kind: 'withdraw_interest',
    route: 'new_build',
    id: 'd',
  });
});
