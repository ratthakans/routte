import { describe, it, expect } from 'vitest';
import { OPERATOR, SUPPORT_EMAIL, checkoutOpen, operatorFilled } from './operator';

describe('operator config', () => {
  it('ships empty: no operator block, checkout closed', () => {
    expect(operatorFilled()).toBe(false);
    expect(checkoutOpen()).toBe(false);
  });
  it('uses the company support address by default', () => {
    expect(SUPPORT_EMAIL).toBe('hello@routte.to');
  });
  it('is not partly filled', () => {
    expect(Object.values(OPERATOR).every((v) => v === '')).toBe(true);
  });
});
