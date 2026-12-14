// Spec: agent-os/specs/2026-12-14-0900-notifications
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createFakePushSender } from "./fake";
import { createPushSender } from "./index";

const message = {
  userId: "0193b6a0-7c00-7000-8000-0000000000a1",
  notificationId: "0193b6a0-7c00-7000-8000-0000000000d1",
  category: "job_offer",
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
} as const;

describe("push sender", () => {
  it("given dev config, when a push is sent, then the fake keeps it", async () => {
    const push = createFakePushSender();
    await push.send(message);
    expect(push.sent).toEqual([message]);
    await expect(createPushSender(loadConfig({})).send(message)).resolves.toBeUndefined();
  });

  it("given PUSH_PROVIDER=expo, when the push sender is made, then it refuses until its adapter is built (B73)", () => {
    expect(() => createPushSender(loadConfig({ PUSH_PROVIDER: "expo" }))).toThrow(/not built/);
  });
});
