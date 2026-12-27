// Specs: agent-os/specs/2026-12-14-2032-customer-last-amount; beside the Name label since
// 2026-12-27-1120-new-job-any-order (B858)
import type { CustomerLookup } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { customerNote } from "./customer-chip";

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

describe("customerNote", () => {
  it('Given a customer with 3 past jobs and a last amount of 18000 cents, when the chip shows, then it reads "3 past jobs, last $180"', () => {
    const customer = carla(3, 18000);

    const text = customerNote(customer);

    expect(text).toBe("3 past jobs, last $180");
  });

  it('Given a last amount of 18050 cents, when the chip shows, then it reads "last $180.50"', () => {
    const customer = carla(3, 18050);

    const text = customerNote(customer);

    expect(text).toBe("3 past jobs, last $180.50");
  });

  it('Given a customer with 1 past job and a last amount of 0, when the chip shows, then it reads "1 past job, last $0"', () => {
    const customer = carla(1, 0);

    const text = customerNote(customer);

    expect(text).toBe("1 past job, last $0");
  });

  it('Given a customer with past jobs and no done job, when the chip shows, then it reads "2 past jobs" with no amount', () => {
    const customer = carla(2, null);

    const text = customerNote(customer);

    expect(text).toBe("2 past jobs");
  });

  it('Given a customer with no past jobs, when the chip shows, then it reads "new customer"', () => {
    const customer = carla(0, null);

    const text = customerNote(customer);

    expect(text).toBe("new customer");
  });
});
