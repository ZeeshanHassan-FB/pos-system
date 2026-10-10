const pkrFormatter = new Intl.NumberFormat('en-PK', {
  style: 'currency',
  currency: 'PKR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount) {
  return pkrFormatter.format(amount).replace(/^Rs[\s\u00a0]/, 'Rs. ');
}
