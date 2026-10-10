export function formatCurrency(amountInMinorUnits) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amountInMinorUnits / 100);
}
