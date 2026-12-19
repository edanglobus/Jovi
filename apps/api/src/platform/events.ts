// Domain events. Modules talk to each other through events or through each
// other's public index.ts. See agent-os/product/architecture.md.

export interface DomainEvent<TName extends string = string, TPayload = unknown> {
  name: TName;
  businessId: string;
  occurredAt: string;
  payload: TPayload;
}

export type EventHandler<E extends DomainEvent> = (event: E) => Promise<void>;

/**
 * The listener list. Modules write events with `writeEvent` (outbox.ts) in their own transaction;
 * the outbox deliverer publishes them here after commit.
 */
export interface EventBus {
  publish(event: DomainEvent): Promise<void>;
  subscribe<E extends DomainEvent>(name: E["name"], handler: EventHandler<E>): void;
}

/** In-memory bus. Runs handlers right away, in order; the first throw stops the rest. */
export function createInMemoryEventBus(): EventBus {
  const handlers = new Map<string, EventHandler<DomainEvent>[]>();
  return {
    async publish(event) {
      for (const handler of handlers.get(event.name) ?? []) {
        await handler(event);
      }
    },
    subscribe(name, handler) {
      const list = handlers.get(name) ?? [];
      list.push(handler as EventHandler<DomainEvent>);
      handlers.set(name, list);
    },
  };
}
