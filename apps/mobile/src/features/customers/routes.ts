// Where the customers screens live (Expo Router). Only ids: a name or phone never goes in a route.
export const customersRoute = "/customers" as const;

export const customerRoute = (businessId: string, customerId: string) =>
  ({ pathname: "/customers/[customerId]", params: { customerId, businessId } }) as const;

export const editCustomerRoute = (businessId: string, customerId: string) =>
  ({ pathname: "/customers/edit/[customerId]", params: { customerId, businessId } }) as const;
