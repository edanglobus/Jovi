// Where the customers screens live (Expo Router), so other features link without paths.
export const customersRoute = "/customers" as const;

export const customerRoute = (businessId: string, customerId: string) =>
  ({ pathname: "/customers/[customerId]", params: { customerId, businessId } }) as const;
