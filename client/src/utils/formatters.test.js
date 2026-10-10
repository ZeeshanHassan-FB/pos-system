import { describe, expect, it } from 'vitest';
import { formatCurrency } from './formatters';

describe('formatCurrency', () => {
  it('formats integer minor units as currency', () => {
    expect(formatCurrency(1250)).toBe('$12.50');
  });
});
