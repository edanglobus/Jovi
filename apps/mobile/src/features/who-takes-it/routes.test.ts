// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Opening it" and "Permissions".
// Assumed door: whoTakesItRoute(job: { id, status }, businessId, businesses: BusinessActions), the
// route or null (no Assign button), and WhoTakesItScreen.
import type { BusinessActions, JobStatus } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as door from ".";
import { BUSINESS, BUSINESS_B, JOB } from "./fake-who";

const OWNER = ["job.assign", "job.view_all"] as const;
const routeOf = (
  status: JobStatus,
  businesses: BusinessActions = { [BUSINESS]: OWNER },
  businessId = BUSINESS,
) => door.whoTakesItRoute({ id: JOB, status }, businessId, businesses);

describe("Assign button", () => {
  it('Given a job with no tech, when Assign is tapped, then the route of "Who should take it?" opens for that job', () => {
    const routes = (["new", "offered"] as const).map((status) => routeOf(status));

    const route = {
      pathname: "/who-takes-it/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    };
    expect(routes).toEqual([route, route]);
  });

  it("Given an accepted, on the way, arrived, done or canceled job, then it has no Assign button", () => {
    const taken: JobStatus[] = ["accepted", "on_the_way", "arrived", "done", "canceled"];

    const routes = taken.map((status) => routeOf(status));

    expect(routes).toEqual([null, null, null, null, null]);
  });

  it("Given the feature's door, then a plain test loads it without React Native", () => {
    const names = Object.keys(door);

    expect(names).toEqual(expect.arrayContaining(["WhoTakesItScreen", "whoTakesItRoute"]));
  });

  it("Given a person without job.assign, then the sheet can't be opened: no button; job.assign without job.view_all has none too", () => {
    const routes = [["job.view_all"] as const, ["job.assign"] as const, [] as const].map(
      (actions) => routeOf("new", { [BUSINESS]: actions }),
    );

    expect(routes).toEqual([null, null, null]);
  });

  it("Given job.assign in business A only, then a job of business B has no Assign button", () => {
    const businesses: BusinessActions = { [BUSINESS]: OWNER, [BUSINESS_B]: ["job.view_all"] };

    const [inA, inB] = [BUSINESS, BUSINESS_B].map((id) => routeOf("new", businesses, id));

    expect(inA).not.toBeNull();
    expect(inB).toBeNull();
  });
});
