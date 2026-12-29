import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sections } from '../apps/web/app/content.ts';

const brand = readFileSync(new URL('../docs/BRAND_AND_COMMS.md', import.meta.url), 'utf8');
test('how-we-earn and role privacy statements retain approved wording', () => {
  for (const text of [sections['how-we-earn'].paragraphs[0], sections.renter.paragraphs[1], sections.landlord.paragraphs[1]]) {
    assert.ok(brand.includes(text), text);
  }
});
