const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Formats integer rupees as "Rs 68,000" using Indian digit grouping. */
export function formatRupees(amount: number): string {
  return `Rs ${rupees.format(Math.round(amount))}`;
}
