import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('landlord registers before terms and returns to complete them by keyboard', async ({
  page,
}, info) => {
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: "window.turnstile={render:(el,opts)=>{opts.callback('synthetic');return 'widget'},remove:()=>{}};",
      })
  );
  let registered, edit;
  await page.route('**/api/landlord', async (r) => {
    registered = r.request().postDataJSON().landlord;
    await r.fulfill({ status: 202, body: '' });
  });
  await page.route('**/api/verify', (r) =>
    r.fulfill({
      json: {
        role: 'landlord',
        name: 'Example',
        property: '17 Example Street',
        outside: false,
      },
    })
  );
  await page.route('**/api/profile',r=>r.fulfill({json:{scope:'landlord',status:'active',marketing:false}}));
  await page.route('**/api/offers', (r) =>
    r.fulfill({
      json: [
        {
          id: 'b97e970c-8542-44b7-bd53-6eb114844ee9',
          property_id: 'test',
          property: '17 Example Street',
          occupancy: 'tenanted',
          rank: 1,
          route: 'sell',
          terms: edit?.terms ?? null,
          status: edit ? 'partial' : 'none',
        },
      ],
    })
  );
  await page.route('**/api/terms', async (r) => {
    edit = r.request().postDataJSON().edit;
    await r.fulfill({ status: 204 });
  });
  const press = async (name) => {
    const b = page.getByRole('button', { name, exact: true });
    await expect(b).toBeEnabled();
    await b.focus();
    await page.keyboard.press('Enter');
  };
  const tick = async (name) => {
    await page.getByLabel(name, { exact: true }).focus();
    await page.keyboard.press('Space');
  };
  await page.goto('/landlord');
  await page.getByLabel('Building number or name').fill('17');
  await page.getByLabel('Street', { exact: true }).fill('Example Street');
  await page.getByLabel('Postcode').fill('SW1A 1AA');
  await page.getByLabel('Property type').selectOption('flat');
  await page.getByLabel('Occupancy').selectOption('vacant');
  await press('Continue');
  await expect(page.getByText("I'd sell to my current tenant")).toHaveCount(0);
  await press('Back');
  await page.getByLabel('Occupancy').selectOption('tenanted');
  await press('Continue');
  await tick("I'd sell to my current tenant");
  await tick("I'm looking to sell");
  await press("Move I'm looking to sell up");
  await press('Continue');
  await page.getByLabel('Name', { exact: true }).fill('Example');
  await page.getByLabel('Email address').fill('owner@example.com');
  await tick('I own this property or am authorised to act for the owner');
  await tick('I accept the privacy notice (opens in a new tab)');
  await press('Register my property');
  await expect(page).toHaveURL(/check-email$/);
  expect(registered.routes).toEqual(['sell', 'sell_to_tenant']);
  expect(registered.marketing).toBe(false);
  expect(registered).not.toHaveProperty('terms');
  await page.goto('/verify#' + 'a'.repeat(64));
  await press('Verify my email');
  const manage = page.getByRole('link', { name: 'Manage your property terms' });
  await manage.focus();
  await page.keyboard.press('Enter');
  await page
    .getByLabel('When would you consider selling?')
    .selectOption('6-12m');
  await page
    .getByLabel('Would you consider your sitting tenant as buyer?')
    .selectOption('yes');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `test-results/landlord-${info.project.name}.png`,
    fullPage: true,
  });
  await press('Save terms');
  await expect(
    page.getByText('Your proposed terms have been saved.')
  ).toBeVisible();
  expect(edit.terms).toEqual({
    route: 'sell',
    window: '6-12m',
    sitting: 'yes',
  });
});
