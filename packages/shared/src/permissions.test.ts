import { describe, expect, it } from "vitest";
import { permissionKeySchema } from "./permissions";

describe("permission key schema", () => {
  it("accepts a known action and refuses an unknown one", () => {
    expect(permissionKeySchema.safeParse("job.close").success).toBe(true);
    expect(permissionKeySchema.safeParse("admin.everything").success).toBe(false);
  });
});
