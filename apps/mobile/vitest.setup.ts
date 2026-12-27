import { vi } from "vitest";

// Tests run in Node, which has more than the phone. Keep only what Hermes has, so code that would
// crash on a phone fails here. Specs: agent-os/specs/2026-12-22-2345-phone-intl and
// 2026-12-26-1930-closed-job-crash
const ON_PHONES = new Set(["DateTimeFormat", "NumberFormat", "Collator", "getCanonicalLocales"]);

for (const name of Object.getOwnPropertyNames(Intl)) {
  if (!ON_PHONES.has(name)) Reflect.deleteProperty(Intl, name);
}
// Hermes on iOS stops the whole app here.
Reflect.deleteProperty(Intl.NumberFormat.prototype, "formatToParts");
// The one method of an array Hermes lacks (it has toReversed, toSpliced, with and findLast). Node's own
// `fetch` uses it while it loads, so it is loaded first.
new Response();
Reflect.deleteProperty(Array.prototype, "toSorted");

// Node has no native modules: the phone's clipboard, location and push are the ones of an old build.
vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));

// Sentry loads React Native, which Node can't. Its own test looks at what it is told.
vi.mock("@sentry/react-native", () => ({ init: vi.fn(), captureException: vi.fn() }));
