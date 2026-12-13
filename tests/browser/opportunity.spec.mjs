import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('renter confirms occupancy before the simulated proposal, compares privately and chooses a response', async ({
  page,
}, info) => {
  const review = '7e044555-7cc1-49e6-aa9e-80c212c82c31';
  const item = {
    review_id: review,
    delivered: 1800000000,
    opened: null,
    response: null,
    terms: null,
  };
  const renter = {
    email: 'example@example.com',
    firstName: 'Maya',
    firstChoice: 'buy_current',
    buy_current: { postcode: 'M1 1AA', timing: 'depends' },
    privateCheck: true,
    address: {
      unit: '2',
      building: '17',
      street: 'Example Street',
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
    interestIds: { buy_current: 'x' },
    checks: {
      state: 'active',
      revision: 1,
      confirmed: 1800000000,
      expires: 1831536000,
    },
    notices: [item],
  };
  const writes = [];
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
  await page.route('**/api/change', (r) => {
    const { change } = r.request().postDataJSON();
    writes.push(change);
    if (change.kind === 'open_notice')
      Object.assign(item, {
        opened: 1800000001,
        version: 2,
        terms: JSON.stringify({
          route: 'sell',
          window: '0-6m',
          indicativePrice: 475000,
          sitting: 'yes',
        }),
      });
    if (change.kind === 'notice_response') item.response = change.response;
    return r.fulfill({ status: 204 });
  });
  await page.goto('/manage');
  await page
    .getByRole('link', { name: 'Review a private opportunity below' })
    .click();
  await expect(page.getByText(/475,000/)).toHaveCount(0);
  await page.getByRole('button', { name: /I still rent here/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Indicative price · £475,000/)).toBeVisible();
  await page.getByText('Compare these terms privately').click();
  await page.getByLabel('Monthly rent (£)').fill('1755');
  expect(writes).toEqual([
    { kind: 'open_notice', review, resident: true, interested: true },
  ]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page
    .locator('#proposal')
    .screenshot({
      path: 'test-results/opportunity-' + info.project.name + '.png',
    });
  await page.getByRole('button', { name: 'Ask a question' }).click();
  await expect(page.getByText(/waiting for team follow-up/)).toBeVisible();
  await page.getByRole('button', { name: 'Interested in discussing' }).click();
  await expect(
    page.getByRole('button', { name: 'Review introduction permission' })
  ).toBeVisible();
  expect(writes.slice(1)).toEqual(
    ['question', 'discuss'].map((response) => ({
      kind: 'notice_response',
      review,
      response,
    }))
  );
});
