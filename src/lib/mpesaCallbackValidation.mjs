export function callbackAmountMatches({ callbackAmount, expectedAmount, environment }) {
  const received = Number(callbackAmount);
  if (!Number.isFinite(received) || received <= 0) return false;

  const expected = Number(expectedAmount);
  if (Number.isFinite(expected) && expected > 0) {
    return received === expected;
  }

  return environment === 'production' ? received === 500 : true;
}


// The live admission fee is fixed at KSh 500. Sandbox may use a smaller test amount,
// but it must still be a positive amount confirmed by the successful checkout callback.
export function admissionPaymentAmountIsValid({ amount, environment }) {
  const received = Number(amount);
  if (!Number.isFinite(received) || received <= 0) return false;
  return environment === 'production' ? received === 500 : true;
}
