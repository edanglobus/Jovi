// Where the invoice of a job lives (Expo Router), so other features link to it without its path.
export const invoiceRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/invoice/[jobId]", params: { jobId, businessId } }) as const;
