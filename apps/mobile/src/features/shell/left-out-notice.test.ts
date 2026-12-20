// Spec: agent-os/specs/2026-12-19-0215-businesses-left-out (notice words and permissions; design
// today-businesses-left-out-banner.png, N.5)
import { businessesFromToken, businessesTruncatedFromToken } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { en } from "../../i18n/en";
import { leftOutNotice } from "./left-out-notice";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const tokenWith = (payload: unknown) => `${base64Url({ alg: "ES256" })}.${base64Url(payload)}.sig`;
const ownerActions = ["job.create", "job.view_all", "job.assign"];
const techActions = ["job.accept", "job.update_status", "job.close"];

describe("businesses left out notice", () => {
  it('Given businessesTruncated true, when Today asks for the notice, then it gets the title "Some businesses are not shown" and the body about jobs missing, both from t()', () => {
    const truncated = true;

    const notice = leftOutNotice(truncated);

    expect(notice?.title).toBe("Some businesses are not shown");
    expect(notice?.body).toBe(
      "You belong to more businesses than the app can load at once. Jobs from some of them are missing here.",
    );
    expect(notice?.title).toBe(t("shell.leftOut.title"));
    expect(notice?.body).toBe(t("shell.leftOut.body"));
  });

  it("Given businessesTruncated false, when Today asks for the notice, then it gets nothing", () => {
    const truncated = false;

    const notice = leftOutNotice(truncated);

    expect(notice).toBeNull();
  });

  it("Given the notice keys, when the app text is checked, then shell.leftOut.title and shell.leftOut.body exist in en.ts", () => {
    const keys = Object.keys(en);

    expect(keys).toContain("shell.leftOut.title");
    expect(keys).toContain("shell.leftOut.body");
  });

  it("Given an owner or a tech with businessesTruncated true, when Today asks for the notice, then both get it (the claim is per person, not per role)", () => {
    const owner = tokenWith({ businesses: { [A]: ownerActions }, businesses_truncated: true });
    const tech = tokenWith({ businesses: { [A]: techActions }, businesses_truncated: true });

    const ownerNotice = leftOutNotice(businessesTruncatedFromToken(owner));
    const techNotice = leftOutNotice(businessesTruncatedFromToken(tech));

    expect(ownerNotice?.title).toBe("Some businesses are not shown");
    expect(techNotice).toEqual(ownerNotice);
  });

  it("Given businessesTruncated true, when the app reads the businesses, then actions are only those in the token; the notice adds no business and no action", () => {
    const token = tokenWith({ businesses: { [A]: techActions }, businesses_truncated: true });

    const notice = leftOutNotice(businessesTruncatedFromToken(token));
    const businesses = businessesFromToken(token);

    expect(businesses).toEqual({ [A]: techActions });
    expect(Object.keys(notice ?? {}).sort()).toEqual(["body", "title"]);
  });
});
