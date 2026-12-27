// The name of each payment method, the same wherever the API shows one (B808).
import type { PaymentMethod } from "./contract/jobs";

export const paymentMethodWords: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  check: "Check",
  zelle: "Zelle",
  venmo: "Venmo",
};
