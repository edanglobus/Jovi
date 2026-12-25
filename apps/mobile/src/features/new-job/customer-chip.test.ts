// Spec: agent-os/specs/2026-12-14-2032-customer-last-amount (App, New job chip)
import type { CustomerLookup } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { customerChipText } from "./customer-chip";

const carla = (pastJobCount: number, lastJobAmountCents: number | null): CustomerLookup => ({
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  phone: "+15551234567",
  name: "Carla",
  pastJobCount,
  lastAddress: "9 Oak Ave, Austin",
  email: null,
  company: null,
  properties: [],
  lastJobAmountCents,
});

describe("customerChipText", () => {
  it('Given a customer with 3 past jobs and a last amount of 18000 cents, when the chip shows, then it reads "Carla · 3 past jobs, last $180"', () => {
    const customer = carla(3, 18000);

    const text = customerChipText(customer);

    expect(text).toBe("Carla · 3 past jobs, last $180");
  });

  it('Given a last amount of 18050 cents, when the chip shows, then it reads "last $180.50"', () => {
    const customer = carla(3, 18050);

    const text = customerChipText(customer);

    expect(text).toBe("Carla · 3 past jobs, last $180.50");
  });

  it('Given a customer with 1 past job and a last amount of 0, when the chip shows, then it reads "Carla · 1 past job, last $0"', () => {
    const customer = carla(1, 0);

    const text = customerChipText(customer);

    expect(text).toBe("Carla · 1 past job, last $0");
  });

  it('Given a customer with past jobs and no done job, when the chip shows, then it reads "Carla · 2 past jobs" with no amount', () => {
    const customer = carla(2, null);

    const text = customerChipText(customer);

    expect(text).toBe("Carla · 2 past jobs");
  });

  it('Given a customer with no past jobs, when the chip shows, then it reads "New customer"', () => {
    const customer = carla(0, null);

    const text = customerChipText(customer);

    expect(text).toBe("New customer");
  });
});
