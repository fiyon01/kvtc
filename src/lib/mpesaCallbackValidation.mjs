export function callbackAmountMatches({ callbackAmount, expectedAmount, environment }) {
  const received = Number(callbackAmount);
  if (!Number.isFinite(received) || received <= 0) return false;

  const expected = Number(expectedAmount);
  if (Number.isFinite(expected) && expected > 0) {
    return received === expected;
  }

  return environment === 'production' ? received === 500 : true;
}
