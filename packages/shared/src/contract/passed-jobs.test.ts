// B661 part a: what the two passed job routes and the six closed doors promise.
// Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md, "Part a: contract")
import { describe, expect, it } from "vitest";
import { createEstimate } from "./estimates";
import { createInvoice } from "./invoices";
import { correctJobAmount, doJobNow, editJob } from "./jobs";
import { passedJobRefusal } from "./passed-job-refusal";
import {
  lookAtPassedJob,
  passCodeSchema,
  passedJobPreviewSchema,
  passedJobRoutes,
  takePassedJob,
} from "./passed-jobs";
import { sendReceipt } from "./receipts";
import { apiRoutes } from "./routes";

const code = "a".repeat(43);
const errorsOf = (route: { errors: readonly { status: number; code: string }[] }) =>
  route.errors.map((error) => `${error.status} ${error.code}`);

describe("the passed job contract", () => {
  it("Given the passed job routes, when the API's routes are read, then each is in them", () => {
    const missing = passedJobRoutes.filter(
      (route) => !(apiRoutes as readonly unknown[]).includes(route),
    );

    expect(missing).toEqual([]);
  });

  it("Given the code, when a route takes it, then it is a POST body and never part of a path or query", () => {
    const routes = [lookAtPassedJob, takePassedJob];

    expect(routes.map((route) => [route.method, route.path])).toEqual([
      ["post", "/v1/passed-jobs/look"],
      ["post", "/v1/passed-jobs/take"],
    ]);
    expect(routes.filter((route) => "query" in route || "params" in route)).toEqual([]);
    expect(["a".repeat(42), "a".repeat(44), `${"a".repeat(42)}=`].map(isCode)).toEqual([
      false,
      false,
      false,
    ]);
    expect(isCode(code)).toBe(true);
  });

  it("Given look and take, when their access is read, then look needs only a sign in and take needs team.manage and a key", () => {
    expect([lookAtPassedJob.access, takePassedJob.access]).toEqual(["signed_in", "team.manage"]);
    expect(takePassedJob.idempotent).toBe(true);
  });

  it("Given the short facts, when an answer holds a customer, street, notes or price, then the schema drops them", () => {
    const facts = {
      from: { name: "Lone Star Locks" },
      jobType: "Rekey",
      city: "Austin",
      startsAt: null,
      timeZone: "America/Chicago",
      sharePercent: 40,
      businesses: [],
    };

    const answer = passedJobPreviewSchema.parse({
      ...facts,
      from: { ...facts.from, id: "x", phone: "+15125550100" },
      customer: { name: "Grace" },
      address: "7 Cedar Ct",
      notes: "Gate 4417",
      quotedPriceCents: 18_500,
    });

    expect(answer).toEqual(facts);
  });

  it("Given the copy, when the answer of take is read, then it holds only its id, number and business", () => {
    const job = { id: "0b8f6a52-3f4f-4f3a-9d0e-1a2b3c4d5e6f", number: 1001, businessId: "" };

    const answer = takePassedJob.response.schema.parse({
      job: { ...job, businessId: job.id, sourceJobId: job.id, customerId: job.id },
      from: { id: job.id },
    });

    expect(answer).toEqual({ job: { id: job.id, number: 1001, businessId: job.id } });
  });

  it("Given each refusal of look and take, when the contract is read, then it is listed", () => {
    expect(errorsOf(lookAtPassedJob)).toEqual(["409 code_ended", "409 job_started"]);
    expect(errorsOf(takePassedJob)).toEqual([
      "404 not_found",
      "409 code_ended",
      "409 job_started",
      "409 own_business",
      "409 linked_elsewhere",
      "409 already_linked",
    ]);
  });

  it("Given a copy, when edit, do it now, estimate, invoice, receipt or correct amount is tried, then 409 `passed_job`", () => {
    const doors = [editJob, doJobNow, createEstimate, createInvoice, sendReceipt, correctJobAmount];

    const without = doors.filter(
      (route) => !(route.errors as readonly unknown[]).includes(passedJobRefusal),
    );

    expect(without.map((route) => route.id)).toEqual([]);
  });
});

function isCode(text: string) {
  return passCodeSchema.safeParse(text).success;
}
