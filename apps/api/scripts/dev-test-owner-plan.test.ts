import { describe, expect, it } from "vitest";
import { checkDevTarget, codeIn, DEV, newPassword } from "./dev-test-owner-plan";

const devDb = `postgresql://jovi_api.${DEV.supabaseRef}:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres`;

describe("dev test owner guard", () => {
  it("Given the dev GCP project and dev database, when checked, then it may run", () => {
    expect(checkDevTarget({ gcpProject: DEV.gcpProject, databaseUrl: devDb })).toBeNull();
  });

  it("Given another GCP project (staging, prod), when checked, then it refuses", () => {
    expect(checkDevTarget({ gcpProject: "jovi-prod-q4k5", databaseUrl: devDb })).toMatch(/dev/);
  });

  it("Given a database of another project, when checked, then it refuses", () => {
    const other = devDb.replace(DEV.supabaseRef, "otherprojectref000000");
    expect(checkDevTarget({ gcpProject: DEV.gcpProject, databaseUrl: other })).toMatch(/dev/);
    expect(checkDevTarget({ gcpProject: DEV.gcpProject, databaseUrl: "nope" })).toMatch(/url/);
  });
});

describe("helpers", () => {
  it("Given a sign up email, when read, then the 6-digit code comes out; none gives null", () => {
    expect(codeIn("Your Jovi code is 482913. It works for 10 minutes.")).toBe("482913");
    expect(codeIn("no code here 12345")).toBeNull();
  });

  it("Given two new passwords, when made, then each is 20 letters or digits and they differ", () => {
    const [a, b] = [newPassword(), newPassword()];
    expect(a).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(a).not.toBe(b);
  });
});
