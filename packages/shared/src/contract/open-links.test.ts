// B663: the contract of the four routes of a link for anyone.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md ("Contract")
import { describe, expect, it } from "vitest";
import { makeOpenLink, openLinkRoutes, stopOpenLink } from "./open-links";
import { apiRoutes } from "./routes";

const businessId = "0b8f6a52-3f4f-4f3a-9d0e-1a2b3c4d5e6f";

describe("the open link contract", () => {
  it("Given the four open link routes, when the API's routes are read, then each is in them", () => {
    expect(openLinkRoutes.map((route) => `${route.method} ${route.path}`)).toEqual([
      "post /v1/jobs/{jobId}/open-link",
      "post /v1/jobs/{jobId}/open-link/stop",
      "get /v1/jobs/{jobId}/asks",
      "delete /v1/jobs/{jobId}/asks/{askId}",
    ]);
    expect(
      openLinkRoutes.filter((route) => !(apiRoutes as readonly unknown[]).includes(route)),
    ).toEqual([]);
  });

  it("Given a share that is missing or outside 0 to 100, when an open link is asked, then the body is refused", () => {
    const fits = (techPercent?: number) =>
      makeOpenLink.body.safeParse({ businessId, techPercent }).success;

    expect([0, 100, -1, 101, 40.5, undefined].map(fits)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it("Given `job.assign` without `team.manage`, when a link is stopped, then the answer has no share", () => {
    const openLink = {
      id: businessId,
      state: "stopped",
      techPercent: 40,
      madeAt: "2026-12-27T10:00:00Z",
      endsAt: "2026-12-27T12:00:00Z",
      endedAt: "2026-12-27T11:00:00Z",
    };

    const answer = stopOpenLink.response.schema.parse({ openLink });

    expect(answer.openLink).not.toHaveProperty("techPercent");
    expect(stopOpenLink.access).toBe("job.assign");
  });
});
