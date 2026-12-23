// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), Permissions: the lookup's rules, which
// useCustomerLookup hands to TanStack Query as they are.
import { describe, expect, it } from "vitest";
import { customerLookupOptions, knownCustomer } from "./customer-lookup";
import { A, B, fakeCall, sarah } from "./fake-new-job";

const answered = () => fakeCall({ lookupCustomer: [{ ok: true, value: { customer: sarah } }] });

describe("customer lookup of New job", () => {
  it("Given no `customer.view`, then no lookup is sent; given it, then only for a full number", () => {
    const ask = { api: answered(), businessId: A, phone: sarah.phone };

    const without = customerLookupOptions({ ...ask, canSeeCustomers: false });
    const half = customerLookupOptions({ ...ask, phone: null, canSeeCustomers: true });
    const full = customerLookupOptions({ ...ask, canSeeCustomers: true });

    expect([without.enabled, half.enabled, full.enabled]).toEqual([false, false, true]);
  });

  it("Given no `customer.view` or another number, then a customer still in memory is not shown", () => {
    const ask = { canSeeCustomers: true, found: sarah, phone: sarah.phone };

    const shown = knownCustomer(ask);
    const hidden = [
      knownCustomer({ ...ask, canSeeCustomers: false }),
      knownCustomer({ ...ask, phone: "+17185550142" }),
      knownCustomer({ ...ask, phone: null }),
      knownCustomer({ ...ask, found: undefined }),
    ];

    expect(shown).toEqual(sarah);
    expect(hidden).toEqual([null, null, null, null]);
  });

  it("Given businesses A and B, when the job is for B, then the lookup asks B and is not held for A", async () => {
    const api = answered();
    const ask = { api, phone: sarah.phone, canSeeCustomers: true };

    const forB = customerLookupOptions({ ...ask, businessId: B });
    const customer = await forB.queryFn();

    expect(customer).toEqual(sarah);
    expect(api.bodies("lookupCustomer")).toEqual([{ businessId: B, phone: sarah.phone }]);
    expect(forB.queryKey).not.toEqual(customerLookupOptions({ ...ask, businessId: A }).queryKey);
  });
});
