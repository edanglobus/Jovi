// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md ("Contract")
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  editOutsideTech,
  listOutsideTechs,
  outsideTechSchema,
  removeOutsideTech,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTIS = "0193b6a0-7c00-7000-8000-0000000000c1";

const edit = (fields: object) =>
  editOutsideTech.body.safeParse({ businessId: BUSINESS, ...fields });

describe("outside techs contract", () => {
  it("Given the API routes, when they are listed, then the three are there: list and edit with `team.manage`, remove with `team.erase`", () => {
    const routes = [listOutsideTechs, editOutsideTech, removeOutsideTech];

    expect(apiRoutes).toEqual(expect.arrayContaining(routes));
    expect(routes.map((route) => [route.method, route.path, route.access])).toEqual([
      ["get", "/v1/outside-techs", "team.manage"],
      ["patch", "/v1/outside-techs/{techId}", "team.manage"],
      ["delete", "/v1/outside-techs/{techId}", "team.erase"],
    ]);
  });

  it("Given an edit, when only one field is sent, then only that field is there; the phone is saved as E.164", () => {
    expect(edit({ name: " Otis Reed " }).data).toEqual({ businessId: BUSINESS, name: "Otis Reed" });
    expect(edit({ phone: "(512) 555-0188" }).data).toEqual({
      businessId: BUSINESS,
      phone: "+15125550188",
    });
    expect(edit({ techPercent: 0 }).data).toEqual({ businessId: BUSINESS, techPercent: 0 });
  });

  it.each([
    ["no field to change", {}],
    ["an empty name", { name: "  " }],
    ["a name over 80 characters", { name: "x".repeat(81) }],
    ["a name with a line break", { name: "Otis\nReed" }],
    ["a phone that is not one", { phone: "12" }],
    ["a share over 100", { techPercent: 101 }],
    ["a share under 0", { techPercent: -1 }],
    ["half a percent", { techPercent: 40.5 }],
  ])("Given an edit with %s, when it is parsed, then it fails", (_case, fields) => {
    expect(edit(fields).success).toBe(false);
  });

  it("Given an outside tech with no share saved who never asked to join, when the answer is parsed, then both are null", () => {
    const row = {
      techId: OTIS,
      name: "Otis Reed",
      phone: "+15125550188",
      techPercent: null,
      jobs: 0,
      askedToJoinAt: null,
    };

    expect(outsideTechSchema.parse(row)).toEqual(row);
  });
});
