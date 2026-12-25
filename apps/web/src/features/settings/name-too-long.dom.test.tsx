// Spec: agent-os/specs/2026-12-24-1015-web-settings-rules (B583), Red: Settings itself says a name is too
// long, before it asks the API. The whole page in happy-dom; the API is a fake (test/settings-page.fake.tsx).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  edit,
  field,
  lineUnder,
  open,
  save,
  setUp,
  tearDown,
  type,
  writes,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

beforeEach(setUp);
afterEach(tearDown);

describe("a name that is too long", () => {
  it('Given a name of 81 letters in Settings, when Save is pressed, then "Use 1 to 80 characters." shows under the field and nothing is sent', async () => {
    await open(pages);
    await edit("Name");
    await type(field("Name"), "a".repeat(81));

    await save("Name");

    expect({ line: lineUnder(field("Name")), sent: writes() }).toEqual({
      line: "Use 1 to 80 characters.",
      sent: [],
    });
  });
});
