import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const scheme of ['light', 'dark']) {
  test(`pages are accessible and load only local resources in ${scheme} mode`, async ({ page, context, baseURL }, info) => {
    const external = [];
    page.on('request', request => {
      if (new URL(request.url()).origin !== baseURL) external.push(request.url());
    });
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of ['/', '/renter', '/landlord', '/privacy', '/terms', '/how-we-earn', '/contact']) {
      const response = await page.goto(path);
      expect(response.status()).toBe(200);
      expect(response.headers()['x-robots-tag']).toContain('noindex');
      await expect(page.locator('h1')).toBeVisible();
      if (!['/renter','/landlord'].includes(path)) await expect(page.locator('form, input')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      expect(results.violations).toEqual([]);
      if (path === '/' && scheme === 'light') {
        await page.screenshot({ path: `test-results/home-${info.project.name}.png`, fullPage: true });
      }
      const scripts = await page.locator('script[src]').evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('src')).filter(Boolean)
      );
      for (const src of scripts) {
        const url = new URL(src, baseURL);
        if (url.origin !== baseURL) continue;
        const body = await (await page.request.get(url.href)).text();
        expect(body).not.toMatch(/WORKER_HMAC_SECRET|TURNSTILE_SECRET|ADMIN_EMAILS/);
      }
    }
    expect(external).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });
}
for (const role of ['renter', 'landlord']) {
  test(`reach the ${role} page by keyboard`, async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByText('Skip to content')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    if (role === 'landlord') await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: `I'm a ${role}`, exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/${role}$`));
    if (role === 'landlord') await expect(page.getByRole('heading',{name:'Tell us about your property'})).toBeVisible();
    else await expect(page.getByRole('heading', {name:'Which route to owning a home would you like to explore?'})).toBeVisible();
  });
}

test('private pages issue fresh script nonces and restrict browser capabilities', async ({page}) => {
  const nonces = new Set();
  for (const path of ['/manage', '/admin', '/verify', '/admin']) {
    const response = await page.goto(path);
    const headers = response.headers();
    const policy = headers['content-security-policy'];
    const nonce = policy.match(/script-src[^;]*'nonce-([^']+)'/)[1];
    expect(nonces.has(nonce)).toBe(false);
    nonces.add(nonce);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("connect-src 'self'");
    expect(policy).not.toContain("'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['cache-control']).toContain('no-store');
    expect(headers['permissions-policy']).toContain('geolocation=()');
    expect(await page.locator('script:not([src])').evaluateAll(scripts =>
      scripts.filter(s => !s.type || s.type === 'text/javascript').every(s => !!s.nonce))).toBe(true);
  }
});
