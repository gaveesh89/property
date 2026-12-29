import { test, expect } from './privacy.mjs';
import AxeBuilder from '@axe-core/playwright';

test('founder confirms a private link and reviews synthetic records by keyboard', async ({
  page,
}, info) => {
  let signedIn = false;
  await page.route(
    'https://challenges.cloudflare.com/turnstile/v0/api.js*',
    (r) =>
      r.fulfill({
        contentType: 'application/javascript',
        body: "window.turnstile={render:(el,opts)=>{opts.callback('synthetic');return 'widget'},remove:()=>{}};",
      })
  );
  await page.route('**/api/founder_confirm', (r) => {
    signedIn = true;
    return r.fulfill({ status: 204 });
  });
  await page.route('**/api/founder', (r) => {
    if (!signedIn) return r.fulfill({ status: 401 });
    const cmd = r.request().postDataJSON();
    if (cmd.kind === 'export')
      return r.fulfill({ contentType: 'text/csv', body: 'id,status' });
    return r.fulfill({
      json: {
        counts: {
          renters: 2,
          help_only: 1,
          properties: 3,
          usable: 1,
          introductions: 0,
          simulated_introductions: 0,
          live_introductions: 0,
          conversations: 0,
        },
        breakdown: [],
        enabled: true,
        introductionMode: 'simulation',
        liveAvailable: false,
        total: 1,
        rows:
          cmd.tab === 'possible'
            ? [
                {
                  id: 'synthetic',
                  renter: 'Example renter',
                  landlord: 'Example owner',
                  status: 'needs_check',
                },
              ]
            : cmd.tab === 'help_only'
              ? [
                  {
                    id: 'help-synthetic',
                    name: 'Example helper',
                    first_choice: 'help_only',
                    requested: 1,
                  },
                ]
              : [
                  {
                    id: 'synthetic',
                    name: 'Example renter',
                    first_choice: 'buy_current',
                  },
                ],
      },
    });
  });
  await page.goto('/admin#' + 'a'.repeat(64));
  const sign = page.getByRole('button', { name: 'Sign in', exact: true });
  await expect(sign).toBeEnabled();
  expect(signedIn).toBe(false);
  expect(new URL(page.url()).hash).toBe('');
  await sign.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText(
      'Introduction mode: Simulation. Simulated introductions still need current review and both permissions. Live introductions are unavailable.'
    )
  ).toBeVisible();
  await expect(page.getByText('0 simulated introductions · 0 live introductions')).toBeVisible();
  const helpOnly = page.getByRole('button', { name: 'Help-only enquiries' });
  await helpOnly.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Example helper')).toBeVisible();
  const possible = page.getByRole('button', { name: 'Possible matches' });
  await possible.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('needs check')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
  await page.screenshot({
    path: `test-results/founder-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel('Review action').selectOption('confirm');
  await page
    .getByLabel('Overlapping time windows')
    .selectOption('incompatible');
  await expect(page.getByLabel('Financing evidence')).toHaveValue('unknown');
  await expect(
    page.getByRole('button', { name: 'Save action' })
  ).toBeDisabled();
  await page
    .getByText(
      'I verified that both addresses refer to the same dwelling and recorded my findings.'
    )
    .click();
  await expect(page.getByRole('button', { name: 'Save action' })).toBeEnabled();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).focus();
  await page.keyboard.press('Enter');
  expect((await download).suggestedFilename()).toBe('possible.csv');
  await page.getByRole('button', { name: 'Help-only enquiries' }).click();
  const helpDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await helpDownload).suggestedFilename()).toBe('help_only.csv');
});
