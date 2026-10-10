import { describe, expect, it } from 'vitest';
import { formatCurrency } from './formatters';

describe('formatCurrency', () => {
  it.each([
    [2500, 'Rs. 2,500.00'],
    [150, 'Rs. 150.00'],
    [750, 'Rs. 750.00'],
  ])('formats %s as Pakistani Rupees', (amount, expected) => {
    expect(formatCurrency(amount)).toBe(expected);
  });
});
