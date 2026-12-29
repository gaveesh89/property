import { tabTo, typeInto, selectWithKeys } from './keyboard.mjs';
import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('landlord registers before terms and returns to complete them by keyboard', async ({
  page,
}, info) => {
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: "window.turnstile={render:(el,opts)=>{const input=document.createElement('input');input.type='hidden';input.name='cf-turnstile-response';input.value='synthetic';el.appendChild(input);opts.callback('synthetic');return 'widget'},remove:()=>{}};",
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
    await tabTo(page, b);
    await page.keyboard.press('Enter');
  };
  const tick = async (name) => {
    await tabTo(page, page.getByLabel(name, { exact: true }));
    await page.keyboard.press('Space');
  };
  await page.goto('/landlord');
  await typeInto(page, page.getByLabel('Building number or name'), '17');
  await typeInto(page, page.getByLabel('Street', { exact: true }), 'Example Street');
  await typeInto(page, page.getByLabel('Postcode'), 'SW1A 1AA');
  await selectWithKeys(page, page.getByLabel('Property type'), 'flat');
  await selectWithKeys(page, page.getByLabel('Occupancy'), 'vacant');
  await press('Continue');
  await expect(page.getByText("I'd sell to my current tenant")).toHaveCount(0);
  await press('Back');
  await selectWithKeys(page, page.getByLabel('Occupancy'), 'tenanted');
  await press('Continue');
  await tick("I'd sell to my current tenant");
  await tick("I'm looking to sell");
  await press("Move I'm looking to sell up");
  await press('Continue');
  await typeInto(page, page.getByLabel('Name', { exact: true }), 'Example');
  await typeInto(page, page.getByLabel('Email address'), 'owner@example.com');
  await tick('I own this property or am authorised to act for the owner');
  await tick('I accept the privacy notice (opens in a new tab)');
  await press('Register my property');
  await expect(page).toHaveURL(/check-email$/);
  expect(registered.routes).toEqual(['sell', 'sell_to_tenant']);
  expect(registered.marketing).toBe(false);
  expect(registered).not.toHaveProperty('terms');
  await page.goto('/verify#' + 'a'.repeat(64));
  await press('Verify my email');
  const manage = page.getByRole('link', { name: 'I know my terms' });
  await tabTo(page, manage);
  await page.keyboard.press('Enter');
  await selectWithKeys(page, page.getByLabel('When would you consider selling?'), '6-12m');
  await selectWithKeys(page, page.getByLabel('Would you consider your sitting tenant as buyer?'), 'yes');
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

test('scenario price stays private until its chosen route is saved',async({page})=>{
 const id='b97e970c-8542-44b7-bd53-6eb114844ee9';
 await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*',r=>r.fulfill({contentType:'application/javascript',body:"window.turnstile={render:(el,o)=>{o.callback('synthetic');return 'widget'},remove:()=>{}};"}));
 await page.route('**/api/profile',r=>r.fulfill({json:{scope:'landlord',status:'active',marketing:false}}));
 await page.route('**/api/offers',r=>r.fulfill({json:[{id,property_id:'demo',property:'Example flat',occupancy:'tenanted',rank:1,route:'sell',terms:null,status:'none'}]}));
 const writes=[];
 await page.route('**/api/terms',r=>{writes.push(r.request().postDataJSON().edit);return r.fulfill({status:204});});
 await page.goto('/manage#compare');
 await page.getByRole('button',{name:'Draft the tenant sale price'}).click();
 await expect(page.getByLabel('Indicative sale price (£, optional)')).toHaveValue('450000');
 expect(writes).toEqual([]);
 await page.getByLabel('Indicative sale price (£, optional)').fill('500000');
 await page.getByLabel('When would you consider selling?').selectOption('6-12m');
 await page.getByLabel('Would you consider your sitting tenant as buyer?').selectOption('yes');
 await page.getByRole('button',{name:'Save terms'}).click();
 await expect(page.getByText('Your proposed terms have been saved.')).toBeVisible();
 expect(writes).toEqual([{intent:'save',offerId:id,terms:{route:'sell',indicativePrice:500000,window:'6-12m',sitting:'yes'}}]);
});
