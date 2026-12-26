import { vi } from "vitest";

// Tests run in Node, whose Intl has more than the phone's. Keep only what Hermes has, so code that
// would crash on a phone fails here. Spec: agent-os/specs/2026-12-22-2345-phone-intl
const ON_PHONES = new Set(["DateTimeFormat", "NumberFormat", "Collator", "getCanonicalLocales"]);

for (const name of Object.getOwnPropertyNames(Intl)) {
  if (!ON_PHONES.has(name)) Reflect.deleteProperty(Intl, name);
}
// Hermes on iOS stops the whole app here.
Reflect.deleteProperty(Intl.NumberFormat.prototype, "formatToParts");

// Node has no native modules: the phone's clipboard, location and push are the ones of an old build.
vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));
