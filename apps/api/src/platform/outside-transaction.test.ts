// B175: no vendor call inside a transaction. Spec: agent-os/specs/2026-12-15-1630-db-connections
import { describe, expect, it } from "vitest";
import { createFakeDb } from "./db";
import { outsideTransaction, VendorCallInTransaction } from "./outside-transaction";

const PHONE = "+15125550175";
const TOKEN = "secret-token-value-123";
const ADDRESS = "412 West 7th Street";

/** A vendor port that keeps every call and answers a fixed value. */
function recordingPort() {
  const calls: unknown[][] = [];
  const answer = { providerMessageId: "fake-1" };
  const port = {
    calls,
    answer,
    async send(...args: unknown[]) {
      calls.push(args);
      return answer;
    },
  };
  return port;
}

describe("outsideTransaction (B175)", () => {
  it("Given a port wrapped with outsideTransaction, when a method is called inside a transaction, then it throws VendorCallInTransaction naming the port and method and the vendor is not called", async () => {
    const vendor = recordingPort();
    const sms = outsideTransaction("sms", vendor);
    const db = createFakeDb(() => []);

    const run = db.asCaller("u1", () => sms.send({ to: PHONE, body: "hi" }));

    await expect(run).rejects.toBeInstanceOf(VendorCallInTransaction);
    await expect(run).rejects.toThrow(/sms/);
    await expect(run).rejects.toThrow(/send/);
    expect(vendor.calls).toEqual([]);
  });

  it("Given a port wrapped with outsideTransaction, when a method is called outside a transaction, then the vendor gets the same arguments and its answer comes back unchanged", async () => {
    const vendor = recordingPort();
    const sms = outsideTransaction("sms", vendor);
    const message = { to: PHONE, body: "hi" };

    const answer = await sms.send(message, 2);

    expect(answer).toBe(vendor.answer);
    expect(vendor.calls).toEqual([[message, 2]]);
    expect(vendor.calls[0]?.[0]).toBe(message);
  });

  it("Given a wrapped call that throws VendorCallInTransaction, when the error message is read, then it has no argument value (no phone, token or address)", async () => {
    const sms = outsideTransaction("sms", recordingPort());
    const db = createFakeDb(() => []);

    const error = await db
      .asSystem(() => sms.send({ to: PHONE, accessToken: TOKEN, address: ADDRESS }))
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(VendorCallInTransaction);
    const text = `${(error as Error).message} ${(error as Error).stack ?? ""} ${JSON.stringify(error)}`;
    expect(text).not.toContain(PHONE);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(ADDRESS);
  });
  it("Given an async port method, when it is called inside a transaction, then it answers a rejected promise instead of throwing at the call", async () => {
    const sms = outsideTransaction("sms", recordingPort());
    const db = createFakeDb(() => []);

    const answer = await db.asSystem(async () => {
      const pending = sms.send({ to: PHONE });
      const settled = pending.then(
        () => "sent",
        (error: unknown) => error,
      );
      return { isPromise: pending instanceof Promise, settled: await settled };
    });

    expect(answer.isPromise).toBe(true);
    expect(answer.settled).toBeInstanceOf(VendorCallInTransaction);
  });
});
