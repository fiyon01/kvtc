import test from 'node:test';
import assert from 'node:assert/strict';
import { callbackAmountMatches, admissionPaymentAmountIsValid } from '../src/lib/mpesaCallbackValidation.mjs';

test('accepts a KSh 1 sandbox test when the checkout was initiated for KSh 1', () => {
  assert.equal(callbackAmountMatches({
    callbackAmount: 1,
    expectedAmount: 1,
    environment: 'sandbox',
  }), true);
});

test('rejects a callback amount that differs from the initiated checkout amount', () => {
  assert.equal(callbackAmountMatches({
    callbackAmount: 1,
    expectedAmount: 500,
    environment: 'sandbox',
  }), false);
});

test('requires KSh 500 in production when callback arrives before checkout persistence', () => {
  assert.equal(callbackAmountMatches({
    callbackAmount: 1,
    expectedAmount: undefined,
    environment: 'production',
  }), false);
  assert.equal(callbackAmountMatches({
    callbackAmount: 500,
    expectedAmount: undefined,
    environment: 'production',
  }), true);
});

test('rejects missing, zero, negative, and non-numeric callback amounts', () => {
  for (const callbackAmount of [undefined, null, 0, -1, 'not-a-number']) {
    assert.equal(callbackAmountMatches({
      callbackAmount,
      expectedAmount: 1,
      environment: 'sandbox',
    }), false);
  }
});


test('requires exactly KSh 500 for production admission submissions', () => {
  assert.equal(admissionPaymentAmountIsValid({ amount: 500, environment: 'production' }), true);
  assert.equal(admissionPaymentAmountIsValid({ amount: 1, environment: 'production' }), false);
});

test('allows a positive callback-verified sandbox test amount', () => {
  assert.equal(admissionPaymentAmountIsValid({ amount: 1, environment: 'sandbox' }), true);
  assert.equal(admissionPaymentAmountIsValid({ amount: 500, environment: 'sandbox' }), true);
});

test('rejects invalid amounts in every environment', () => {
  for (const amount of [undefined, null, 0, -1, 'not-a-number']) {
    assert.equal(admissionPaymentAmountIsValid({ amount, environment: 'sandbox' }), false);
    assert.equal(admissionPaymentAmountIsValid({ amount, environment: 'production' }), false);
  }
});
