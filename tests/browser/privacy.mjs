import { test as base, expect } from '@playwright/test';

// The real widget and provider are replaced by local responses in these journeys.
export const test = base.extend({
  privacyCheck: [async ({ context, baseURL }, use) => {
    const unexpectedOrigins = new Set();
    context.on('request', request => {
      const url = new URL(request.url());
      if (url.origin === baseURL || url.protocol === 'blob:') return;
      if (url.origin === 'https://challenges.cloudflare.com' &&
          url.pathname === '/turnstile/v0/api.js') return;
      unexpectedOrigins.add(url.origin);
    });
    await use();
    expect([...unexpectedOrigins]).toEqual([]);
    const hostname = new URL(baseURL).hostname;
    expect((await context.cookies()).filter(cookie =>
      cookie.domain.replace(/^\./, '') !== hostname).map(cookie => cookie.domain)).toEqual([]);
  }, { auto: true }]
});
export { expect };
