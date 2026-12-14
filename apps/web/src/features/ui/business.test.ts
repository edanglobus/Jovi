// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Permissions, Live). The business pick and
// the tab hooks move down from the dashboard to features/ui so both pages share them.
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as ui from "./index";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const C = "0193b6a0-7c00-7000-8000-00000000000c";

describe("viewAllBusiness", () => {
  it("Given a person with `job.view_all` in two businesses, when the page opens, then the first business by id is picked", () => {
    const businesses: BusinessActions = { [B]: ["job.view_all"], [A]: ["job.view_all"], [C]: [] };

    expect(ui.viewAllBusiness(businesses)).toBe(A);
  });

  it("Given a person with no business giving `job.view_all`, when the page opens, then none is picked", () => {
    expect(ui.viewAllBusiness({ [A]: ["job.create"] })).toBeNull();
  });

  it("Given the ui door, when pages need the tab hooks, then useVisible and useNow come from it", () => {
    expect(typeof ui.useVisible).toBe("function");
    expect(typeof ui.useNow).toBe("function");
  });
});
