import assert from 'node:assert/strict';
import test from 'node:test';
import {
  liveIntroductionsAvailable,
  resolveIntroductionMode,
} from '../packages/shared/src/founder.ts';

test('introduction mode stays in simulation unless explicitly disabled', () => {
  assert.equal(liveIntroductionsAvailable, false);
  assert.equal(resolveIntroductionMode(), 'simulation');
  assert.equal(resolveIntroductionMode(''), 'simulation');
  assert.equal(resolveIntroductionMode('simulation'), 'simulation');
  assert.equal(resolveIntroductionMode('disabled'), 'disabled');
  assert.equal(resolveIntroductionMode('live'), 'simulation');
  assert.equal(resolveIntroductionMode('LIVE'), 'simulation');
  assert.equal(resolveIntroductionMode('true'), 'simulation');
  assert.equal(resolveIntroductionMode('simulation', 'true'), 'simulation');
  assert.equal(resolveIntroductionMode('simulation', 'false'), 'simulation');
  assert.equal(resolveIntroductionMode(undefined, 'true'), 'simulation');
  assert.equal(resolveIntroductionMode('disabled', 'true'), 'disabled');
});
