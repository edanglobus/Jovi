// Where New job lives (Expo Router), so other features link to it without knowing its path.
// Spec: agent-os/specs/2026-12-15-0715-new-job-prefill

/** New job from a customer card (B84): the card's business and the customer's phone, name and address. */
export const newJobRoute = (
  businessId: string,
  customer: { phone: string; name: string | null; lastAddress: string | null },
) =>
  ({
    pathname: "/new-job",
    params: {
      businessId,
      phone: customer.phone,
      name: customer.name ?? undefined,
      address: customer.lastAddress ?? undefined,
    },
  }) as const;
