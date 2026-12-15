// A vendor call inside db.asCaller or db.asSystem holds a pooled connection open while it waits on
// the network, so a slow vendor can run the pool out (B175). Every port createApp uses is wrapped.
import { insideTransaction } from "./db";

const AsyncFunction = (async () => undefined).constructor;

/** A port method was called inside a transaction. Names the port and method, never the arguments. */
export class VendorCallInTransaction extends Error {
  constructor(port: string, method: string) {
    super(`${port}.${method} was called inside a database transaction: call it after the commit`);
    this.name = "VendorCallInTransaction";
  }
}

/**
 * The same port, but every method refuses with VendorCallInTransaction inside a transaction.
 * Work started inside a transaction but not awaited is refused too, even if it would run after
 * the commit: the mark follows the async work, which is the safe side.
 */
export function outsideTransaction<Port extends object>(name: string, port: Port): Port {
  return new Proxy(port, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (insideTransaction()) {
          const refused = new VendorCallInTransaction(name, String(key));
          // An async method answers with a rejected promise, as the vendor would. A plain one
          // throws: its caller would not expect a promise.
          if (value instanceof AsyncFunction) return Promise.reject(refused);
          throw refused;
        }
        return value.apply(target, args);
      };
    },
  });
}
