import { test, expect } from '@playwright/test';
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
  await expect(page.getByText('Your renter preferences')).toBeVisible();
  await page.getByRole('button', { name: 'View or edit your answers' }).click();
  await expect(
    page.getByLabel("I'd like to buy the home I rent now")
  ).toBeChecked();
  await page.getByRole('button', { name: 'Cancel editing' }).click();
  await page.getByRole('button', { name: 'Delete my details' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(changes).toEqual([]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `test-results/manage-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Withdraw interest' }).click();
  await page.getByRole('button', { name: 'Confirm withdrawal' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your interest has been withdrawn'
  );
  expect(changes).toEqual(['withdraw']);
});
