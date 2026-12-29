import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {landlordLine} from '../packages/shared/src/landlord.ts';
import { sections } from '../apps/web/app/content.ts';

const brand = readFileSync(new URL('../docs/BRAND_AND_COMMS.md', import.meta.url), 'utf8');
test('how-we-earn and role privacy statements retain approved wording', () => {
  for (const text of [sections['how-we-earn'].paragraphs[0], landlordLine]) {
    assert.ok(brand.includes(text), text);
  }
});
