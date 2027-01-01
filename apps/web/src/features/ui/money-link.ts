/** Settle up with one tech, on Money. Here, so a page that Money shows a part of can link to it too. */
export const moneySettleHref = (businessId: string, techId: string): string =>
  `/money?settle=${techId}&business=${businessId}`;
