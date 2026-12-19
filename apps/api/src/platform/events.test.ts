import { describe, expect, it } from "vitest";
import { createInMemoryEventBus, type DomainEvent } from "./events";

describe("in-memory event bus", () => {
  it("delivers a published event to its subscribers", async () => {
    const bus = createInMemoryEventBus();
    const seen: DomainEvent[] = [];
    bus.subscribe("JobClosed", async (event) => {
      seen.push(event);
    });

    const event = {
      name: "JobClosed",
      businessId: "b1",
      occurredAt: new Date(0).toISOString(),
      payload: {},
    };
    await bus.publish(event);

    expect(seen).toEqual([event]);
  });
});
