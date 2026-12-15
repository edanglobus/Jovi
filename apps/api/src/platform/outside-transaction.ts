// A vendor call inside db.asCaller or db.asSystem holds a pooled connection open while it waits on
// the network, so a slow vendor can run the pool out (B175). Every port createApp uses is wrapped.
import { insideTransaction } from "./db";

/** A port method was called inside a transaction. Names the port and method, never the arguments. */
export class VendorCallInTransaction extends Error {
  constructor(port: string, method: string) {
    super(`${port}.${method} was called inside a database transaction: call it after the commit`);
    this.name = "VendorCallInTransaction";
  }
}

/** The same port, but every method throws VendorCallInTransaction when called inside a transaction. */
export function outsideTransaction<Port extends object>(name: string, port: Port): Port {
  return new Proxy(port, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (insideTransaction()) throw new VendorCallInTransaction(name, String(key));
        return value.apply(target, args);
      };
    },
  });
}
