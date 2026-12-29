import { describe, expect, it } from "vitest";
import {
  activeJobStatuses,
  addJobType,
  addOwnJob,
  apiRoutes,
  archiveJobType,
  cancelJob,
  closeJob,
  correctJobAmount,
  createApiClient,
  createJob,
  defaultPaidTo,
  editJob,
  editJobType,
  exportJobs,
  getBoard,
  getCalendar,
  getCanceledJob,
  getFreeTechs,
  getJobDetail,
  getJobWork,
  JOB_NUMBER_START,
  jobLengthMinutesSchema,
  jobSchema,
  listJobTypes,
  MAX_QUOTED_PRICE_CENTS,
  moveJobStatus,
  needsYouReasons,
  paymentMethods,
  previewJobCorrection,
  previewJobPercent,
  queueJobsExport,
  resolveAddress,
  searchJobs,
  searchJobsTable,
  suggestAddresses,
  tableReasons,
  todayReasons,
  undoOwnJob,
} from "../index";
import { buildOpenApi } from "./openapi";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";

const body = {
  id: JOB,
  businessId: BUSINESS,
  phone: "(555) 123-4567",
  address: "1 Main St",
  jobTypeId: TYPE,
};

describe("createJob contract", () => {
  it('given a phone typed as "(555) 123-4567", when the body is parsed, then it is E.164 and the defaults are set', () => {
    expect(createJob.body.parse(body)).toEqual({
      ...body,
      phone: "+15551234567",
      urgent: false,
      customFields: {},
      allowOpenJob: false,
    });
  });

  it("given no phone, no address and no job type, when the body is parsed, then each is a separate issue", () => {
    const result = createJob.body.safeParse({ id: JOB, businessId: BUSINESS, address: "  " });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((issue) => issue.path.join(".")).sort();
    expect(paths).toEqual(["address", "jobTypeId", "phone"]);
  });

  it("given a lead source that is not on the list, when the body is parsed, then it fails", () => {
    expect(createJob.body.safeParse({ ...body, leadSource: "tv" }).success).toBe(false);
  });

  it("given the API routes, when they are listed, then create job is POST /v1/jobs for job.create", () => {
    expect(apiRoutes).toContain(createJob);
    expect(createJob.path).toBe("/v1/jobs");
    expect(createJob.access).toBe("job.create");
    expect(createJob.errors.map((error) => error.code)).toEqual(
      expect.arrayContaining(["open_job_exists", "job_id_taken"]),
    );
  });
});

// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job (B435)
describe("own job contract", () => {
  it("given the API routes, when they are listed, then add own job and its undo are POST for job.add_own", () => {
    expect(apiRoutes).toContain(addOwnJob);
    expect(apiRoutes).toContain(undoOwnJob);
    expect([addOwnJob, undoOwnJob].map((r) => [r.method, r.path, r.access])).toEqual([
      ["post", "/v1/own-jobs", "job.add_own"],
      ["post", "/v1/own-jobs/{jobId}/undo", "job.add_own"],
    ]);
  });

  it("given `leadSource`, `urgent` or `durationMinutes`, when the add body is parsed, then none is kept", () => {
    const parsed = addOwnJob.body.parse({
      ...body,
      leadSource: "google",
      urgent: true,
      durationMinutes: 600,
    });

    expect(parsed).toEqual({
      ...body,
      phone: "+15551234567",
      customFields: {},
      allowOpenJob: false,
    });
  });

  it("given the add answer, when its fields are read, then it has the job only, with no customer and no `customerId`", () => {
    expect(Object.keys(addOwnJob.response.schema.shape)).toEqual(["job"]);
    expect(Object.keys(addOwnJob.response.schema.shape.job.shape)).not.toContain("customerId");
    expect(Object.keys(undoOwnJob.response.schema.shape)).toEqual(["jobId"]);
  });
});

describe("moveJobStatus contract", () => {
  const move = { businessId: BUSINESS, status: "on_the_way" };

  it("given on the way or arrived, with or without a point, when the body is parsed, then it passes", () => {
    expect(moveJobStatus.body.safeParse(move).success).toBe(true);
    const located = { ...move, status: "arrived", location: { lat: 30.27, lng: -97.74 } };
    expect(moveJobStatus.body.parse(located)).toEqual(located);
  });

  it("given done, canceled or another status, when the body is parsed, then it fails at status", () => {
    for (const status of ["done", "canceled", "accepted", "new"]) {
      const result = moveJobStatus.body.safeParse({ ...move, status });
      expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(["status"]);
    }
  });

  it("given a point off the map or a bad accuracy, when the body is parsed, then each is a separate issue", () => {
    const location = { lat: 91, lng: -181, accuracyMeters: -1 };
    const result = moveJobStatus.body.safeParse({ ...move, location });
    expect(result.error?.issues.map((issue) => issue.path.join(".")).sort()).toEqual([
      "location.accuracyMeters",
      "location.lat",
      "location.lng",
    ]);
  });

  it("given the route list, when it is read, then the status route is served", () => {
    expect(apiRoutes).toContain(moveJobStatus);
  });
});

describe("closeJob contract", () => {
  const done = {
    businessId: BUSINESS,
    result: "done",
    amountCents: 20000,
    parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
    paymentMethod: "cash",
  };

  it("given a payment method, when its default payer is asked, then card is the business and cash, check, Zelle and Venmo are the tech", () => {
    expect(paymentMethods).toEqual(["cash", "card", "check", "zelle", "venmo"]);
    expect(paymentMethods.map((method) => [method, defaultPaidTo(method)])).toEqual([
      ["cash", "tech"],
      ["card", "business"],
      ["check", "tech"],
      ["zelle", "tech"],
      ["venmo", "tech"],
    ]);
  });

  it("given a done close, when the body is parsed, then it passes and parts default to none", () => {
    expect(closeJob.body.parse(done)).toEqual({ ...done, confirmPartsAboveAmount: false });
    const { parts: _parts, ...noParts } = done;
    expect(closeJob.body.parse(noParts)).toEqual({
      ...noParts,
      parts: [],
      confirmPartsAboveAmount: false,
    });
  });

  it("Given the close route, when the OpenAPI is built, then it lists the confirm flag and 409 `parts_above_amount_not_confirmed`", () => {
    expect(closeJob.errors.map((error) => error.code)).toContain(
      "parts_above_amount_not_confirmed",
    );
    const close = JSON.stringify(buildOpenApi([closeJob]).paths["/v1/jobs/{jobId}/close"]);
    expect(close).toContain("confirmPartsAboveAmount");
    expect(close).toContain("parts_above_amount_not_confirmed");
  });

  it("given a customer canceled close, when the body is parsed, then it needs a reason", () => {
    const canceled = {
      businessId: BUSINESS,
      result: "customer_canceled",
      cancelReason: " No answer ",
    };
    expect(closeJob.body.parse(canceled)).toEqual({ ...canceled, cancelReason: "No answer" });
    expect(closeJob.body.safeParse({ ...canceled, cancelReason: "  " }).success).toBe(false);
    expect(
      closeJob.body.safeParse({ businessId: BUSINESS, result: "customer_canceled" }).success,
    ).toBe(false);
  });

  it.each([
    ["amountCents", { amountCents: 100.5 }],
    ["amountCents", { amountCents: -1 }],
    ["amountCents", { amountCents: 10_000_001 }],
    ["paymentMethod", { paymentMethod: "bitcoin" }],
    ["paidTo", { paidTo: "customer" }],
    ["parts.0.quantity", { parts: [{ ...done.parts[0], quantity: 0 }] }],
    ["parts.0.costCents", { parts: [{ ...done.parts[0], costCents: 10_000_001 }] }],
    ["parts.0.name", { parts: [{ ...done.parts[0], name: " " }] }],
    ["parts.0.paidBy", { parts: [{ ...done.parts[0], paidBy: "customer" }] }],
    ["parts", { parts: Array.from({ length: 51 }, () => done.parts[0]) }],
  ])("given a bad %s, when the body is parsed, then it fails there", (path, change) => {
    const result = closeJob.body.safeParse({ ...done, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain(path);
  });

  it("given the route list, when it is read, then close is an idempotent POST for job.close", () => {
    expect(apiRoutes).toContain(closeJob);
    expect(closeJob.path).toBe("/v1/jobs/{jobId}/close");
    expect(closeJob.access).toBe("job.close");
    expect(closeJob.idempotent).toBe(true);
  });
});

describe("correctJobAmount contract", () => {
  const REASON = "Customer paid for a second lock";

  it("given a new amount, when the body is parsed, then it passes", () => {
    expect(
      correctJobAmount.body.parse({ businessId: BUSINESS, amountCents: 20000, reason: REASON }),
    ).toEqual({
      businessId: BUSINESS,
      amountCents: 20000,
      confirmPartsAboveAmount: false,
      reason: REASON,
    });
  });

  it("given an amount that is not whole cents, below zero or too big, when parsed, then it fails", () => {
    for (const amountCents of [10.5, -1, 10_000_001]) {
      expect(
        correctJobAmount.body.safeParse({ businessId: BUSINESS, amountCents, reason: REASON })
          .success,
      ).toBe(false);
    }
  });

  it("given the route list, when it is read, then the correction is an idempotent POST for job.change_amount_after_close", () => {
    expect(apiRoutes).toContain(correctJobAmount);
    expect([correctJobAmount.method, correctJobAmount.path, correctJobAmount.access]).toEqual([
      "post",
      "/v1/jobs/{jobId}/correct-amount",
      "job.change_amount_after_close",
    ]);
    expect(correctJobAmount.idempotent).toBe(true);
  });

  // Spec: agent-os/specs/2026-12-18-2310-correction-parts-confirm (B78)
  it("Given the correct-amount body, when `confirmPartsAboveAmount` is left out, then it parses as `false`", () => {
    const parsed = correctJobAmount.body.parse({
      businessId: BUSINESS,
      amountCents: 3000,
      reason: REASON,
    });

    expect(parsed.confirmPartsAboveAmount).toBe(false);
  });

  it("Given the correct-amount route, when the OpenAPI is built, then it lists the confirm flag and 409 `parts_above_amount_not_confirmed`", () => {
    const path = "/v1/jobs/{jobId}/correct-amount";

    const correct = JSON.stringify(buildOpenApi([correctJobAmount]).paths[path]);

    expect(correctJobAmount.errors).toContainEqual(
      expect.objectContaining({ status: 409, code: "parts_above_amount_not_confirmed" }),
    );
    expect(correct).toContain("confirmPartsAboveAmount");
    expect(correct).toContain("parts_above_amount_not_confirmed");
  });
});

// Spec: agent-os/specs/2026-12-18-2300-web-owner-correction (B240)
describe("previewJobCorrection contract", () => {
  it("given a query amount as text, when parsed, then it is whole cents; with none it is left out", () => {
    expect(
      previewJobCorrection.query.parse({ businessId: BUSINESS, amountCents: "38000" }),
    ).toEqual({ businessId: BUSINESS, amountCents: 38000 });
    expect(previewJobCorrection.query.parse({ businessId: BUSINESS })).toEqual({
      businessId: BUSINESS,
    });
  });

  it("given an amount that is not whole cents, below zero or too big, when parsed, then it fails", () => {
    for (const amountCents of ["10.5", "-1", "10000001", "ten"]) {
      expect(
        previewJobCorrection.query.safeParse({ businessId: BUSINESS, amountCents }).success,
      ).toBe(false);
    }
  });

  it("given the route list, when it is read, then the preview is a GET for job.change_amount_after_close that is not idempotent", () => {
    expect(apiRoutes).toContain(previewJobCorrection);
    expect([
      previewJobCorrection.method,
      previewJobCorrection.path,
      previewJobCorrection.access,
    ]).toEqual(["get", "/v1/jobs/{jobId}/correction-preview", "job.change_amount_after_close"]);
    expect("idempotent" in previewJobCorrection).toBe(false);
  });
});

describe("listJobTypes contract", () => {
  it("given a business id, when the query is parsed, then it is kept; a bad id is refused", () => {
    expect(listJobTypes.query.parse({ businessId: BUSINESS })).toEqual({ businessId: BUSINESS });
    expect(listJobTypes.query.safeParse({ businessId: "x" }).success).toBe(false);
  });

  it("given the API routes, when the OpenAPI document is built, then GET /v1/job-types is in it", () => {
    expect(apiRoutes).toContain(listJobTypes);
    const doc = buildOpenApi(apiRoutes) as { paths: Record<string, Record<string, unknown>> };
    expect(doc.paths["/v1/job-types"]?.get).toBeDefined();
  });
});

describe("cancelJob contract", () => {
  it("given a reason with spaces, when the body is parsed, then it is trimmed", () => {
    expect(
      cancelJob.body.parse({ businessId: BUSINESS, reason: "  Customer found keys " }),
    ).toEqual({ businessId: BUSINESS, reason: "Customer found keys" });
  });

  it("given a blank reason or one over 300 characters, when parsed, then it fails", () => {
    for (const reason of ["   ", "x".repeat(301)]) {
      expect(cancelJob.body.safeParse({ businessId: BUSINESS, reason }).success).toBe(false);
    }
  });

  it("given the route list, when it is read, then cancel is a POST for job.cancel with 404 and 409", () => {
    expect(apiRoutes).toContain(cancelJob);
    expect([cancelJob.method, cancelJob.path, cancelJob.access]).toEqual([
      "post",
      "/v1/jobs/{jobId}/cancel",
      "job.cancel",
    ]);
    expect(cancelJob.errors.map((e) => `${e.status} ${e.code}`)).toEqual([
      "404 not_found",
      "409 illegal_status_change",
    ]);
  });

  // Spec: agent-os/specs/2026-12-15-1700-cancel-taken-job (B108)
  it("given a cancel answer, when it is read, then it carries techNotified (true when the job's tech got a job_changed notification)", () => {
    const shape = cancelJob.response.schema.shape as Record<string, unknown>;

    const techNotified = shape.techNotified as
      | { safeParse: (value: unknown) => { success: boolean } }
      | undefined;

    expect(Object.keys(shape).sort()).toEqual(["job", "techNotified"]);
    expect(techNotified?.safeParse(true).success).toBe(true);
    expect(techNotified?.safeParse(undefined).success).toBe(false);
  });
});

describe("editJob contract", () => {
  it("given the route list, when it is read, then edit is a PATCH of the job for job.create with 400, 404, 409, 409 tech_busy and 409 passed_job", () => {
    expect(apiRoutes).toContain(editJob);
    expect([editJob.method, editJob.path, editJob.access]).toEqual([
      "patch",
      "/v1/jobs/{jobId}",
      "job.create",
    ]);
    expect(editJob.errors.map((e) => `${e.status} ${e.code}`)).toEqual([
      "400 validation_failed",
      "404 not_found",
      "409 illegal_status_change",
      "409 tech_busy",
      "409 passed_job",
    ]);
  });

  // Spec: agent-os/specs/2026-12-19-0245-edit-time-reminder (B204)
  it("given the editJob contract, when it is read, then it lists 400 validation_failed, 404 not_found, 409 illegal_status_change, 409 tech_busy and 409 passed_job, and allowOverlap defaults to false", () => {
    const parsed = editJob.body.parse({ businessId: BUSINESS, notes: "Gate 42" });

    expect(editJob.errors.map((e) => `${e.status} ${e.code}`)).toEqual([
      "400 validation_failed",
      "404 not_found",
      "409 illegal_status_change",
      "409 tech_busy",
      "409 passed_job",
    ]);
    expect(parsed.allowOverlap).toBe(false);
  });

  it("given a body with only businessId, or jobTypeId without customFields (or the other way), when parsed, then it fails", () => {
    for (const body of [
      { businessId: BUSINESS },
      { businessId: BUSINESS, jobTypeId: TYPE },
      { businessId: BUSINESS, customFields: { car_make: "Ford" } },
    ]) {
      expect(editJob.body.safeParse(body).success).toBe(false);
    }
  });

  it("given quoted price, lead source and notes as null, when parsed, then the nulls stay so they clear", () => {
    const body = { businessId: BUSINESS, quotedPriceCents: null, leadSource: null, notes: null };

    expect(editJob.body.parse(body)).toEqual({ ...body, allowOverlap: false });
  });

  it("given a quoted price at MAX_QUOTED_PRICE_CENTS and one above it, when create and edit parse it, then both take the cap and refuse above it", () => {
    for (const parse of [
      (quotedPriceCents: number) => createJob.body.safeParse({ ...body, quotedPriceCents }),
      (quotedPriceCents: number) =>
        editJob.body.safeParse({ businessId: BUSINESS, quotedPriceCents }),
    ]) {
      expect(parse(MAX_QUOTED_PRICE_CENTS).success).toBe(true);
      expect(parse(MAX_QUOTED_PRICE_CENTS + 1).error?.issues.map((i) => i.path.join("."))).toEqual([
        "quotedPriceCents",
      ]);
    }
  });
});

describe("getJobWork contract", () => {
  it("given the work route, when the contract is read, then it is a GET of the caller's own active job with only 404 as its error", () => {
    expect(getJobWork.method).toBe("get");
    expect(getJobWork.path).toBe("/v1/jobs/{jobId}/work");
    expect(getJobWork.access).toBe("job.update_status");
    expect(getJobWork.errors.map((e) => e.code)).toEqual(["not_found"]);
    expect(apiRoutes).toContain(getJobWork);
  });

  // B133 added email (null unless the caller created the job, #310).
  it("given an answer with the customer's address and notes on the contact, when it is parsed, then only name, phone and email stay", () => {
    const contact = getJobWork.response.schema.shape.customer.parse({
      name: "Maria",
      phone: "+15551234567",
      email: null,
      address: "1 Main St",
      notes: "x",
    });
    expect(contact).toEqual({ name: "Maria", phone: "+15551234567", email: null });
  });

  it("given the active statuses, when they are read, then they are accepted, on the way and arrived", () => {
    expect(activeJobStatuses).toEqual(["accepted", "on_the_way", "arrived"]);
  });
});

// Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job (B244)
describe("getCanceledJob contract", () => {
  it("given the canceled route, when the contract is read, then it is a GET of the caller's own canceled job with only 404 as its error", () => {
    expect(getCanceledJob.method).toBe("get");
    expect(getCanceledJob.path).toBe("/v1/jobs/{jobId}/canceled");
    expect(getCanceledJob.access).toBe("job.update_status");
    expect(getCanceledJob.errors.map((e) => e.code)).toEqual(["not_found"]);
    expect(apiRoutes).toContain(getCanceledJob);
  });

  it("given an answer with the customer's name, phone and the amount, when it is parsed, then only the canceled job fields stay", () => {
    const canceledJob = {
      id: JOB,
      number: 1042,
      businessName: "Key Pro",
      jobType: { name: "Car lockout", icon: "car" },
      start: "2026-12-19T19:00:00.000Z",
      canceledAt: "2026-12-19T15:00:00.000Z",
      reason: null,
    };
    const parsed = getCanceledJob.response.schema.parse({
      canceledJob: {
        ...canceledJob,
        customer: { name: "Maria", phone: "+15551234567" },
        amount: 100,
      },
    });
    expect(parsed).toEqual({ canceledJob });
  });

  it("given a bad job id or business id, when it is sent, then it fails validation", () => {
    expect(getCanceledJob.params.safeParse({ jobId: "x" }).success).toBe(false);
    expect(getCanceledJob.query.safeParse({ businessId: "x" }).success).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (B255)
describe("getJobDetail contract (B255)", () => {
  it("given the contract, when getJobDetail is read, then its answer schema has customer.id and openOffers and no new route is listed", () => {
    const detail = getJobDetail.response.schema.shape.job;
    const offer = {
      techId: "0193b6a0-7c00-7000-8000-0000000000a1",
      techName: null,
      sentAt: "2026-12-18T14:36:30.000Z",
    };

    const customerKeys = Object.keys(detail.shape.customer.unwrap().shape);
    const parsedOffers = detail.shape.openOffers.parse([offer]);
    const readOne = apiRoutes.filter((r) => r.path === "/v1/jobs/{jobId}" && r.method === "get");
    const offerReads = apiRoutes.filter((r) => /open-?offers/i.test(`${r.id} ${r.path}`));

    expect(customerKeys).toContain("id");
    expect(parsedOffers).toEqual([offer]);
    expect(readOne).toEqual([getJobDetail]);
    expect(offerReads).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273)
describe("getJobDetail contract (B273)", () => {
  it("Given a Rekey job (type 60 min) with length 90, when the owner reads getJobDetail, then the answer has its jobTypeId, durationMinutes 90 and jobType.durationMinutes 60", () => {
    const detail = getJobDetail.response.schema.shape.job;

    const parsed = [
      detail.shape.jobTypeId.parse(TYPE),
      detail.shape.durationMinutes.parse(90),
      detail.shape.jobType.shape.durationMinutes.parse(60),
    ];
    const noType = detail.shape.jobTypeId.safeParse(null).success;
    const readOne = apiRoutes.filter((r) => r.path === "/v1/jobs/{jobId}" && r.method === "get");

    expect(parsed).toEqual([TYPE, 90, 60]);
    expect(noType).toBe(false);
    expect(readOne).toEqual([getJobDetail]);
  });
});

// Spec: agent-os/specs/2026-12-19-0410-give-back-reason (B198)
describe("getJobDetail contract (B198)", () => {
  it("Given the contract, when getJobDetail is read, then its job has givenBack (tech name or null, reason, time, or null) and no new route is listed", () => {
    const givenBack = getJobDetail.response.schema.shape.job.shape.givenBack;
    const named = {
      techName: "Dani",
      reason: "Customer asked to move it to next week.",
      at: "2026-12-19T15:12:00.000Z",
    };
    const unnamed = { ...named, techName: null };

    const parsed = [givenBack.parse(named), givenBack.parse(unnamed), givenBack.parse(null)];
    const noReason = givenBack.safeParse({ techName: "Dani", at: named.at }).success;
    const giveBackReads = apiRoutes.filter(
      (r) => /given-?back|hand-?back/i.test(`${r.id} ${r.path}`) && r.method === "get",
    );

    expect(parsed).toEqual([named, unnamed, null]);
    expect(noReason).toBe(false);
    expect(giveBackReads).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-22-1803-job-custom-fields (B367)
describe("custom field list contract (B367)", () => {
  it.each([
    ["getJobWork", getJobWork.response.schema],
    ["the job detail", getJobDetail.response.schema.shape.job],
  ])(
    "Given a job with custom fields, when %s is parsed, then the list needs key, label and value (text, number or yes/no) and drops the rest",
    (_name, answer) => {
      const list = answer.shape.customFieldList;
      const filled = [
        { key: "car_make", label: "Car make", value: "Honda" },
        { key: "year", label: "Year", value: 2019 },
        { key: "all_keys_lost", label: "All keys lost", value: false },
      ];

      const parsed = list.parse(filled.map((field) => ({ ...field, required: true })));
      const noLabel = list.safeParse([{ key: "year", value: 2019 }]).success;
      const noValue = list.safeParse([{ key: "year", label: "Year", value: null }]).success;

      expect(parsed).toEqual(filled);
      expect(noLabel).toBe(false);
      expect(noValue).toBe(false);
    },
  );
});

describe("getBoard contract", () => {
  // Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640)
  // Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B761)
  it("Given a board without `unpaid`, `comingUp` and `leftCents` (an older API), when the client reads it, then the board is there, `unpaid` and `leftCents` are null and `comingUp` is empty", async () => {
    const older = {
      timeZone: "America/New_York",
      day: "2026-12-25",
      openNow: [],
      today: [],
      closed: [],
      revenueCents: 0,
      needsYou: [],
      needsYouCount: 0,
      techs: [],
      totals: { jobs: 0, done: 0, inProgress: 0, bookedCents: 0, techsOweCents: null },
      settleUpOn: "2026-12-27",
    };

    const read = getBoard.response.reads.safeParse(older);

    expect(read.data).toEqual({
      ...older,
      unpaid: null,
      comingUp: { jobs: [], count: 0 },
      totals: { ...older.totals, leftCents: null },
    });
    expect(getBoard.response.schema.safeParse(older).success).toBe(false);
  });

  const row = {
    id: JOB,
    number: 1001,
    customerName: null,
    status: "offered",
    urgent: false,
    scheduledAt: null,
    jobType: { name: "Lockout", icon: "key" },
    techId: null,
    techName: null,
    since: "2026-12-14T10:00:00.000Z",
    offeredTo: 3,
    amountCents: null,
  };

  it("given the board route, when the contract is read, then it is a GET for people who see every job, with only 404 as its own error", () => {
    expect(getBoard.method).toBe("get");
    expect(getBoard.path).toBe("/v1/board");
    expect(getBoard.access).toBe("job.view_all");
    expect(getBoard.errors.map((e) => e.code)).toEqual(["not_found"]);
    expect(apiRoutes).toContain(getBoard);
  });

  it("given a board row with a customer phone, when it is parsed, then it is dropped and the address stays (B923)", () => {
    const parsed = getBoard.response.schema.shape.openNow.element.parse({
      ...row,
      address: "1 Main St",
      phone: "+15551234567",
      customerPhone: "+15551234567",
    });
    expect(parsed).toEqual({ ...row, address: "1 Main St" });
  });

  // Spec: agent-os/specs/2026-12-15-0800-unavailable-mark
  it("given an In progress board row, when it is parsed, then it keeps its techId; a job no one took has techId null", () => {
    const shape = getBoard.response.schema.shape.openNow.element;
    const taken = { ...row, status: "on_the_way", techId: JOB, techName: "Dani", offeredTo: 0 };
    expect(shape.parse(taken).techId).toBe(JOB);
    expect(shape.parse(row).techId).toBeNull();
    expect(shape.safeParse({ ...row, techId: undefined }).success).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-15-1150-board-row-details
  it("given the contract, when getBoard is read, then BoardJob has customerName as a string or null", () => {
    const shape = getBoard.response.schema.shape.openNow.element;

    const named = shape.parse({ ...row, customerName: "Derrick Cho" });
    const missing = shape.safeParse({ ...row, customerName: undefined });
    const notText = shape.safeParse({ ...row, customerName: 42 });

    expect(named.customerName).toBe("Derrick Cho");
    expect(shape.parse(row).customerName).toBeNull();
    expect(missing.success).toBe(false);
    expect(notText.success).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-22-1807-today-api (B375)
  it("given each reason a row needs you, when it is parsed, then it keeps the data of its one button", () => {
    const rows = getBoard.response.schema.shape.needsYou;
    const tech = { techId: JOB, techName: "Dani" };
    const needsYou = [
      {
        reason: "late",
        job: row,
        lateSince: "2026-12-14T15:00:00.000Z",
        techPhone: "+15551234567",
      },
      { reason: "no_tech", job: row },
      { reason: "not_closed", job: row, jobs: 2, sinceDay: "2026-12-13", techName: null },
      { reason: "question", job: row, techName: "Dani", askedAt: "2026-12-14T15:00:00.000Z" },
      { reason: "balance", ...tech, balanceCents: -31000, jobs: 6, settledAt: null },
    ];

    const parsed = rows.parse(needsYou);

    expect(parsed).toEqual(needsYou);
    expect(rows.safeParse([{ reason: "canceled", job: row }]).success).toBe(false);
  });

  it("given a board, when it is parsed, then it keeps the business day, zone and revenue", () => {
    const board = getBoard.response.schema.parse({
      timeZone: "America/New_York",
      day: "2026-12-14",
      openNow: [row],
      today: [],
      closed: [],
      revenueCents: 18000,
      needsYou: [],
      needsYouCount: 0,
      unpaid: null,
      comingUp: { jobs: [], count: 0 },
      techs: [],
      totals: {
        jobs: 0,
        done: 0,
        inProgress: 0,
        bookedCents: 0,
        techsOweCents: null,
        leftCents: null,
      },
      settleUpOn: "2026-12-18",
    });
    expect(board.day).toBe("2026-12-14");
    expect(board.revenueCents).toBe(18000);
  });
});

describe("searchJobs contract", () => {
  it("given the contract, when its errors are read, then a person turned off after their token was issued gets 403 permission_denied", () => {
    expect(searchJobs.errors).toContainEqual(
      expect.objectContaining({ status: 403, code: "permission_denied" }),
    );
  });
});

// Spec: agent-os/specs/2026-12-15-0107-free-techs
describe("getFreeTechs contract", () => {
  const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";

  it("given the route list, when it is read, then who is free is a GET under the job for job.assign, with 404 as its own error", () => {
    const route = getFreeTechs;

    const codes = route.errors.map((e) => e.code);

    expect(route.method).toBe("get");
    expect(route.path).toBe("/v1/jobs/{jobId}/free-techs");
    expect(route.access).toBe("job.assign");
    expect(codes).toContain("not_found");
    expect(apiRoutes).toContain(getFreeTechs);
  });

  it("given any tech in the answer, when it is read, then it has only id, name, current, overlap minutes, free times, jobs that day and clash job ids and times: no customer, address, phone, money or job type", () => {
    const tech = {
      id: MIKE,
      name: "Mike",
      current: false,
      overlapMinutes: 30,
      freeFrom: null,
      freeUntil: null,
      jobsThatDay: 2,
      clashes: [
        { jobId: JOB, start: "2026-12-15T21:30:00.000Z", minutes: 60, address: "1 Main St" },
      ],
    };

    const parsed = getFreeTechs.response.schema.shape.techs.element.parse({
      ...tech,
      phone: "+15551234567",
      customerName: "Carla",
      amountCents: 18000,
      jobType: { name: "Rekey", icon: "key" },
    });

    expect(parsed).toEqual({
      ...tech,
      clashes: [{ jobId: JOB, start: "2026-12-15T21:30:00.000Z", minutes: 60 }],
    });
  });
});

// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (Routes: the contract)
describe("address contract", () => {
  it.each([suggestAddresses, resolveAddress])(
    "Given the contract, when suggestAddresses and resolveAddress are read, then they are POST, access job.create or job.add_own (B435), and list 404 not_found, 429 rate_limited and 503 maps_unavailable ($id)",
    (route) => {
      expect(apiRoutes).toContain(route);
      expect(route.method).toBe("post");
      expect(route.access).toEqual(["job.create", "job.add_own"]);
      expect(route.errors?.map((e) => `${e.status} ${e.code}`)).toEqual(
        expect.arrayContaining(["404 not_found", "429 rate_limited", "503 maps_unavailable"]),
      );
    },
  );
});

// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185)
describe("jobSchema contract", () => {
  const job = {
    id: JOB,
    businessId: BUSINESS,
    customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
    jobTypeId: TYPE,
    status: "new",
    techId: null,
    address: "1 Main St",
    scheduledAt: null,
    urgent: false,
    quotedPriceCents: null,
    leadSource: null,
    notes: null,
    customFields: {},
    createdAt: "2026-12-14T03:00:00.000Z",
    stuck: false,
    durationMinutes: 60,
  };

  it("given a job answer without `number`, when it is checked against `jobSchema`, then it is refused", () => {
    const answer = job;

    const checked = jobSchema.safeParse(answer);

    expect(checked.error?.issues.map((i) => i.path.join("."))).toEqual(["number"]);
  });

  it("given a job answer with `number` 1000, when it is checked against `jobSchema`, then it is refused (numbers start at 1001)", () => {
    const below = { ...job, number: JOB_NUMBER_START - 1 };
    const first = { ...job, number: JOB_NUMBER_START };

    const checkedBelow = jobSchema.safeParse(below);
    const checkedFirst = jobSchema.safeParse(first);

    expect(checkedBelow.error?.issues.map((i) => i.path.join("."))).toEqual(["number"]);
    expect(checkedFirst.data).toMatchObject({ number: 1001 });
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). Optional customer email.
describe("customer email in createJob and closeJob (B124)", () => {
  const done = {
    businessId: BUSINESS,
    result: "done",
    amountCents: 20000,
    paymentMethod: "cash",
  };

  it('Given a createJob body with customerEmail " Dana@Example.COM ", when it is parsed, then customerEmail is "dana@example.com"', () => {
    const typed = { ...body, customerEmail: " Dana@Example.COM " };

    const parsed = createJob.body.parse(typed);

    expect(parsed).toMatchObject({ customerEmail: "dana@example.com" });
  });

  it('Given a createJob body with customerEmail "dana@", when it is parsed, then it is refused at path customerEmail', () => {
    const typed = { ...body, customerEmail: "dana@" };

    const result = createJob.body.safeParse(typed);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(["customerEmail"]);
  });

  it("Given a createJob body with a customerEmail over 254 characters, when it is parsed, then it is refused", () => {
    const long = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.com`;

    const result = createJob.body.safeParse({ ...body, customerEmail: long });

    expect(long.length).toBeGreaterThan(254);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(["customerEmail"]);
  });

  it.each(["dána@example.com", "dana@exämple.com", "дана@example.com"])(
    "Given a createJob body with the non-ASCII customerEmail %s, when it is parsed, then it is refused (the database check takes ASCII only)",
    (email) => {
      const result = createJob.body.safeParse({ ...body, customerEmail: email });

      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain("customerEmail");
    },
  );

  it("Given a createJob body without customerEmail, when it is parsed, then it is accepted", () => {
    const typed = body;

    const result = createJob.body.safeParse(typed);

    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("customerEmail");
    expect(createJob.body.shape).toHaveProperty("customerEmail");
  });

  it("Given a done closeJob body with customerEmail, when it is parsed, then it is accepted; a bad one is refused at path customerEmail", () => {
    const good = { ...done, customerEmail: "Dana@Example.com" };
    const bad = { ...done, customerEmail: "dana@" };

    const parsedGood = closeJob.body.safeParse(good);
    const parsedBad = closeJob.body.safeParse(bad);

    expect(parsedGood.data).toMatchObject({ customerEmail: "dana@example.com" });
    expect(parsedBad.success).toBe(false);
    expect(parsedBad.error?.issues.map((issue) => issue.path.join("."))).toEqual(["customerEmail"]);
  });
});

// Spec: agent-os/specs/2026-12-15-2100-edit-job-types (B112)
describe("job type contracts", () => {
  const added = {
    businessId: BUSINESS,
    name: "  Garage door ",
    icon: "wrench",
    durationMinutes: 45,
    priceMinCents: 5000,
    priceMaxCents: 9000,
  };
  const pathsOf = (result: { error?: { issues: { path: PropertyKey[] }[] } }) =>
    result.error?.issues.map((issue) => issue.path.join(".")) ?? [];

  it("given the route list, when it is read, then add, edit and archive job type are served for business.manage", () => {
    const served = [addJobType, editJobType, archiveJobType].map((route) => [
      route.method,
      route.path,
      route.access,
    ]);

    expect(apiRoutes).toEqual(expect.arrayContaining([addJobType, editJobType, archiveJobType]));
    expect(served).toEqual([
      ["post", "/v1/job-types", "business.manage"],
      ["patch", "/v1/job-types/{jobTypeId}", "business.manage"],
      ["post", "/v1/job-types/{jobTypeId}/archive", "business.manage"],
    ]);
    expect(addJobType.idempotent).toBe(true);
  });

  it("given a blank or over 60 character name, an icon not in jobTypeIcons, a duration outside 5-1440, a negative price, a price above MAX_QUOTED_PRICE_CENTS, or min above max, when it is sent, then it fails at that field's path", () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ name: "   " }, "name"],
      [{ name: "x".repeat(61) }, "name"],
      [{ icon: "rocket" }, "icon"],
      [{ durationMinutes: 4 }, "durationMinutes"],
      [{ durationMinutes: 1441 }, "durationMinutes"],
      [{ priceMinCents: -1 }, "priceMinCents"],
      [{ priceMaxCents: MAX_QUOTED_PRICE_CENTS + 1 }, "priceMaxCents"],
      [{ priceMinCents: 9001 }, "priceMinCents"],
    ];

    for (const [change, path] of cases) {
      expect(pathsOf(addJobType.body.safeParse({ ...added, ...change }))).toEqual([path]);
    }
    expect(addJobType.body.parse(added).name).toBe("Garage door");
  });

  // Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751)
  it("given more than 10 questions, no words, more than 60 characters, the same words twice, a key used twice or a pick one with no options, when it is sent, then it is refused at that question", () => {
    const ask = (label: string, more = {}) => ({ label, type: "text", required: false, ...more });
    const eleven = Array.from({ length: 11 }, (_, at) => ask(`Question ${at}`));
    const cases: [unknown[], string][] = [
      [eleven, "fields"],
      [[ask("  ")], "fields.0.label"],
      [[ask("x".repeat(61))], "fields.0.label"],
      [[ask("Make"), ask(" make ")], "fields.1.label"],
      [[ask("Make", { key: "make" }), ask("Model", { key: "make" })], "fields.1.key"],
      [[ask("Make", { key: "Not a key" })], "fields.0.key"],
      [[ask("Lock", { type: "select" })], "fields.0.options"],
      [[ask("Lock", { options: ["Knob"] })], "fields.0.options"],
    ];

    for (const [fields, path] of cases) {
      expect(pathsOf(addJobType.body.safeParse({ ...added, fields }))).toContain(path);
      expect(pathsOf(editJobType.body.safeParse({ businessId: BUSINESS, fields }))).toEqual([path]);
    }
    const saved = [ask("Make", { key: "make" })];
    expect(pathsOf(addJobType.body.safeParse({ ...added, fields: saved }))).toEqual([
      "fields.0.key",
    ]);
    const ten = editJobType.body.safeParse({ businessId: BUSINESS, fields: eleven.slice(1) });
    expect(ten.success).toBe(true);
    expect(editJobType.body.safeParse({ businessId: BUSINESS, fields: [] }).success).toBe(true);
  });

  it("given a PATCH with only businessId, when it is parsed, then it fails", () => {
    const parsed = editJobType.body.safeParse({ businessId: BUSINESS });

    expect(parsed.success).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (B266)
describe("searchJobs drill-down filters (B266)", () => {
  const ok = {
    leadSources: ["google"],
    weekdays: [6],
    hours: [9],
    doneFrom: "2026-11-01T05:00:00.000Z",
    doneTo: "2026-12-01T06:00:00.000Z",
  };

  it('[A1] given a search body with leadSources ["google"], weekdays [6], hours [9] and doneFrom before doneTo, when it is parsed, then it passes', () => {
    expect(searchJobs.body.safeParse(ok).success).toBe(true);
  });

  it.each([
    ["weekdays [7]", { weekdays: [7] }],
    ["hours [24]", { hours: [24] }],
    ["hours [-1]", { hours: [-1] }],
    ['leadSources ["tv"]', { leadSources: ["tv"] }],
  ])("[A2] given %s, when the body is parsed, then it fails", (_, bad) => {
    expect(searchJobs.body.safeParse({ ...ok, ...bad }).success).toBe(false);
  });

  it.each([
    ["equal", "2026-11-01T05:00:00.000Z"],
    ["after", "2026-10-01T05:00:00.000Z"],
  ])("[A3] given doneFrom %s doneTo, when the body is parsed, then it fails on doneTo", (_, to) => {
    const result = searchJobs.body.safeParse({ doneFrom: "2026-11-01T05:00:00.000Z", doneTo: to });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toContain("doneTo");
  });

  it.each([["leadSources"], ["weekdays"], ["hours"]])(
    "[A4] given empty %s, when the body is parsed, then it fails",
    (key) => {
      expect(searchJobs.body.safeParse({ [key]: [] }).success).toBe(false);
    },
  );
});

// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187)
describe("job percent screens contract (B187)", () => {
  it("Given an open job with a quoted price of $180 and a job percent of 40, when the owner reads its detail, then it shows quotedPriceCents 18000 and jobPercent 40", () => {
    const detail = getJobDetail.response.schema.shape.job;

    const keys = Object.keys(detail.shape);
    const parsed = detail.shape.quotedPriceCents.parse(18000);
    const percent = detail.shape.jobPercent.parse(40);

    expect(keys).toEqual(expect.arrayContaining(["quotedPriceCents", "jobPercent"]));
    expect([parsed, percent]).toEqual([18000, 40]);
  });

  it("Given a job with no job percent and no price, when the owner reads its detail, then jobPercent and quotedPriceCents are null", () => {
    const detail = getJobDetail.response.schema.shape.job;

    const parsed = [detail.shape.jobPercent.parse(null), detail.shape.quotedPriceCents.parse(null)];

    expect(parsed).toEqual([null, null]);
  });

  it("Given the contract, when the routes are listed, then previewJobPercent is GET /v1/jobs/{jobId}/percent-preview for team.manage", () => {
    const listed = apiRoutes.filter((r) => r.id === "previewJobPercent");

    expect(listed).toEqual([previewJobPercent]);
    expect([previewJobPercent.method, previewJobPercent.path, previewJobPercent.access]).toEqual([
      "get",
      "/v1/jobs/{jobId}/percent-preview",
      "team.manage",
    ]);
  });

  it.each(["37.5", "101", "-1", "x"])(
    'Given a jobPercent of 37.5, 101, -1 or "x" (%s), when the preview is asked, then the query fails validation',
    (jobPercent) => {
      const parsed = previewJobPercent.query.safeParse({ businessId: BUSINESS, jobPercent });

      expect(parsed.success).toBe(false);
    },
  );

  it("Given an empty jobPercent in the query, when the preview is asked, then it is read as not sent", () => {
    const parsed = previewJobPercent.query.parse({ businessId: BUSINESS, jobPercent: "" });

    expect(parsed).toEqual({ businessId: BUSINESS });
  });
});

// Spec: agent-os/specs/2026-12-19-0530-per-job-length (B143)
describe("per-job length contract (B143)", () => {
  const job = {
    id: JOB,
    number: JOB_NUMBER_START,
    businessId: BUSINESS,
    customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
    jobTypeId: TYPE,
    status: "new",
    techId: null,
    address: "1 Main St",
    scheduledAt: null,
    urgent: false,
    quotedPriceCents: null,
    leadSource: null,
    notes: null,
    customFields: {},
    createdAt: "2026-12-14T03:00:00.000Z",
    stuck: false,
  };

  it("given a job answer without `durationMinutes`, when it is checked against `jobSchema`, then it is refused (createJob and editJob answer the saved length)", () => {
    const without = job;
    const withLength = { ...job, durationMinutes: 90 };

    const checkedWithout = jobSchema.safeParse(without);
    const checkedWith = jobSchema.safeParse(withLength);

    expect(checkedWithout.error?.issues.map((i) => i.path.join("."))).toEqual(["durationMinutes"]);
    expect(checkedWith.data).toMatchObject({ durationMinutes: 90 });
  });

  it("given `durationMinutes` 4, 1441 or 90.5, when createJob or editJob is called, then the answer is 400 `validation_failed` with path `durationMinutes` and nothing is saved", () => {
    const parses = [
      (durationMinutes: number) => createJob.body.safeParse({ ...body, durationMinutes }),
      (durationMinutes: number) =>
        editJob.body.safeParse({ businessId: BUSINESS, durationMinutes }),
    ];

    const refused = parses.flatMap((parse) =>
      [4, 1441, 90.5].map((minutes) => parse(minutes).error?.issues.map((i) => i.path.join("."))),
    );
    const taken = parses.flatMap((parse) => [5, 90, 1440].map((minutes) => parse(minutes).success));

    expect(refused).toEqual(Array(6).fill(["durationMinutes"]));
    expect(taken).toEqual(Array(6).fill(true));
    expect([
      jobLengthMinutesSchema.safeParse(5).success,
      jobLengthMinutesSchema.safeParse(1441).success,
    ]).toEqual([true, false]);
  });

  it("given a createJob body without `durationMinutes`, when parsed, then it stays left out (the job type's length)", () => {
    const parsed = createJob.body.parse(body);

    expect(parsed.durationMinutes).toBeUndefined();
  });

  it("given a body with only `businessId` and `allowOverlap`, when editJob is called, then it is still 400 (length is a field, `allowOverlap` is not)", () => {
    const onlyOverlap = { businessId: BUSINESS, allowOverlap: true };
    const onlyLength = { businessId: BUSINESS, durationMinutes: 120 };

    const checkedOverlap = editJob.body.safeParse(onlyOverlap);
    const checkedLength = editJob.body.safeParse(onlyLength);

    expect(checkedOverlap.success).toBe(false);
    expect(checkedLength.success).toBe(true);
  });

  it("given the editJob contract, when its 409 `tech_busy` is read, then its text names the length", () => {
    const busy = editJob.errors.find((e) => e.code === "tech_busy");

    expect(busy?.when ?? "").toMatch(/length/i);
  });
});

// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs (B297, #525 default)
describe("getJobDetail contract (B297)", () => {
  it("Given the contract, when getJobDetail is read, then its job has declinedTechIds (ids) and no route is added", () => {
    const declined = getJobDetail.response.schema.shape.job.shape.declinedTechIds;
    const carl = "0193b6a0-7c00-7000-8000-0000000000a4";
    const declineReads = apiRoutes.filter((r) => /declined/i.test(`${r.id} ${r.path}`));

    expect(declined.parse([carl])).toEqual([carl]);
    expect(declined.safeParse(["x"]).success).toBe(false);
    expect(declineReads).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310)
describe("getJobDetail contract (B310)", () => {
  it("Given the contract, when a job detail is parsed, then `jobType` needs `priceMinCents` and `priceMaxCents`, each a whole number or null", () => {
    const jobType = getJobDetail.response.schema.shape.job.shape.jobType;
    // durationMinutes: the type's length (B273).
    const ranged = {
      name: "Car lockout",
      icon: "car",
      priceMinCents: 18000,
      priceMaxCents: 42000,
      durationMinutes: 45,
    };
    const empty = { ...ranged, priceMinCents: null, priceMaxCents: null };

    const parsed = [jobType.parse(ranged), jobType.parse(empty)];
    const missing = jobType.safeParse({
      name: "Car lockout",
      icon: "car",
      durationMinutes: 45,
    }).success;
    const halfMissing = jobType.safeParse({ ...ranged, priceMaxCents: undefined }).success;
    const notWhole = jobType.safeParse({ ...ranged, priceMinCents: 180.5 }).success;
    const notNumber = jobType.safeParse({ ...ranged, priceMaxCents: "420" }).success;

    expect(parsed).toEqual([ranged, empty]);
    expect(missing).toBe(false);
    expect(halfMissing).toBe(false);
    expect(notWhole).toBe(false);
    expect(notNumber).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api (B371)
describe("searchJobsTable contract (B371)", () => {
  it("Given the API routes, when they are listed, then the jobs table is POST /v1/jobs-table/search for job.view_all", () => {
    const listed = apiRoutes.filter((route) => route.id === "searchJobsTable");

    expect(listed).toEqual([searchJobsTable]);
    expect([searchJobsTable.method, searchJobsTable.path, searchJobsTable.access]).toEqual([
      "post",
      "/v1/jobs-table/search",
      "job.view_all",
    ]);
  });

  it("Given no businessId, when the body is parsed, then it fails on businessId", () => {
    const result = searchJobsTable.body.safeParse({});

    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(["businessId"]);
  });

  it("Given a job that needs you for more than one reason, when the reasons are read, then late comes first, then no tech, then not closed", () => {
    expect(needsYouReasons).toEqual(["late", "no_tech", "not_closed"]);
  });
});

// Spec: agent-os/specs/2026-12-23-1230-filter-cancel-reason
describe("Cancel reason filters: input", () => {
  const business = "0193b6a0-7c00-7000-8000-00000000000a";
  const id = "0193b6a0-7c00-7000-8000-0000000000e1";
  const early = "2026-03-01T00:00:00.000Z";
  const late = "2026-04-01T00:00:00.000Z";
  // Both job lists and both exports.
  const bodies = [searchJobs.body, searchJobsTable.body, exportJobs.body, queueJobsExport.body];
  const parse = (filters: object) =>
    bodies.map((body) => body.safeParse({ id, businessId: business, ...filters }));
  const failedOn = (filters: object) =>
    parse(filters).map((result) => result.error?.issues.map((issue) => String(issue.path[0])));

  it("Given a body with `cancelKinds` and `canceledFrom` before `canceledTo`, when it is parsed, then it passes for both job lists and both exports", () => {
    const filters = { cancelKinds: ["price_too_high"], canceledFrom: early, canceledTo: late };

    const results = parse(filters);

    for (const result of results) expect(result.data).toMatchObject(filters);
  });

  it("Given an unknown or empty `cancelKinds`, when the body is parsed, then it fails (400 `validation_failed`)", () => {
    const unknown = failedOn({ cancelKinds: ["too_far"] });
    const empty = failedOn({ cancelKinds: [] });

    expect(unknown).toEqual(bodies.map(() => ["cancelKinds"]));
    expect(empty).toEqual(bodies.map(() => ["cancelKinds"]));
  });

  it("Given `canceledFrom` equal to or after `canceledTo`, when the body is parsed, then it fails on `canceledTo`", () => {
    const equal = failedOn({ canceledFrom: early, canceledTo: early });
    const after = failedOn({ canceledFrom: late, canceledTo: early });

    expect(equal).toEqual(bodies.map(() => ["canceledTo"]));
    expect(after).toEqual(bodies.map(() => ["canceledTo"]));
  });
});

// Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists (B564)
describe("unpaid in the job lists: input", () => {
  const input = {
    id: "0193b6a0-7c00-7000-8000-0000000000e1",
    businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  };
  const bodies = [searchJobs.body, searchJobsTable.body, exportJobs.body, queueJobsExport.body];

  it("Given `unpaid`, when the body is parsed, then true passes for both job lists and both exports, and anything else fails", () => {
    const taken = bodies.map((body) => body.safeParse({ ...input, unpaid: true }));
    const refused = bodies.map((body) => body.safeParse({ ...input, unpaid: false }));

    for (const result of taken) expect(result.data).toMatchObject({ unpaid: true });
    expect(refused.map((result) => result.success)).toEqual(bodies.map(() => false));
  });

  it("Given the reasons, then the table adds unpaid last and Today's reasons do not have it", () => {
    expect(tableReasons).toEqual(["late", "no_tech", "not_closed", "unpaid"]);
    expect(todayReasons).not.toContain("unpaid");
  });
});

// Spec: agent-os/specs/2026-12-25-1830-web-estimate-waiting (B594)
describe("jobs whose estimate waits: input", () => {
  it("Given `estimateWaiting`, when the body is parsed, then the Jobs table takes only true, and the job search and both exports don't have it", () => {
    const input = {
      id: "0193b6a0-7c00-7000-8000-0000000000e1",
      businessId: "0193b6a0-7c00-7000-8000-00000000000a",
    };
    const others = [searchJobs.body, exportJobs.body, queueJobsExport.body];

    const taken = searchJobsTable.body.safeParse({ ...input, estimateWaiting: true });
    const refused = searchJobsTable.body.safeParse({ ...input, estimateWaiting: false });
    const left = others.map((body) => body.safeParse({ ...input, estimateWaiting: true }).data);

    expect(taken.data).toMatchObject({ estimateWaiting: true });
    expect(refused.success).toBe(false);
    for (const data of left) expect(data).not.toHaveProperty("estimateWaiting");
  });
});

// Spec: agent-os/specs/2026-12-24-0935-unpaid-needs-you (B590)
describe("unpaid beside Needs you on the board", () => {
  const answer = {
    timeZone: "America/New_York",
    day: "2026-12-14",
    openNow: [],
    today: [],
    closed: [],
    revenueCents: 0,
    needsYou: [],
    needsYouCount: 0,
    unpaid: { invoices: 2, totalCents: 19784 },
    comingUp: { jobs: [], count: 0 },
    techs: [],
    totals: {
      jobs: 0,
      done: 0,
      inProgress: 0,
      bookedCents: 0,
      techsOweCents: null,
      leftCents: null,
    },
    settleUpOn: "2026-12-18",
  };

  it("Given a board answer, when it is parsed, then `unpaid` is null or at least 1 invoice with a total of 0 or more, and never left out", () => {
    const { schema } = getBoard.response;
    const { unpaid: _left, ...without } = answer;
    const passes = (unpaid: unknown) => schema.safeParse({ ...answer, unpaid }).success;

    expect(schema.parse(answer).unpaid).toEqual({ invoices: 2, totalCents: 19784 });
    expect([null, { invoices: 1, totalCents: 0 }].map(passes)).toEqual([true, true]);
    expect(passes({ invoices: 0, totalCents: 0 })).toBe(false);
    expect(schema.safeParse(without).success).toBe(false);
  });

  it("Given a board answer with `unpaid`, when it is read with the contract of the version before, then it parses and the field is left out", async () => {
    const { unpaid: _left, ...before } = answer;
    // The installed phone app: the same client, with a contract that does not know the field.
    const oldRoute = {
      ...getBoard,
      response: { status: 200 as const, schema: getBoard.response.schema.omit({ unpaid: true }) },
    };
    const phone = createApiClient({
      baseUrl: "https://api.test",
      fetch: async () => new Response(JSON.stringify(answer), { status: 200 }),
      getAccessToken: async () => "token-1",
      onUnauthorized: () => undefined,
      newId: () => JOB,
    });

    const read = await phone.call(oldRoute, { query: { businessId: BUSINESS } });

    expect(read).toEqual({ ok: true, value: before });
  });

  it('Given the reasons of Today, then "unpaid" is not one of them', () => {
    const row = { reason: "unpaid", invoices: 2, totalCents: 19784 };

    const parsed = getBoard.response.schema.safeParse({ ...answer, needsYou: [row] });

    expect(todayReasons).toEqual(["late", "no_tech", "not_closed", "question", "balance"]);
    expect(parsed.success).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
describe("text of a job (B524)", () => {
  type Fields = Record<string, unknown>;
  interface Parsed {
    success: boolean;
    data?: Fields;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  }
  /** The three routes that take job text, each with a good body plus `fields`. */
  const routes: Record<string, (fields: Fields) => Parsed> = {
    createJob: (fields) => createJob.body.safeParse({ ...body, ...fields }),
    addOwnJob: (fields) => addOwnJob.body.safeParse({ ...body, ...fields }),
    editJob: (fields) =>
      editJob.body.safeParse({
        businessId: BUSINESS,
        jobTypeId: TYPE,
        customFields: {},
        ...fields,
      }),
  };
  const all = Object.keys(routes);
  const NOT_LINES = ["\u0000", "\u0007", "\u000b", "\u001b", "\u007f", "\u0085", "\u009f"];
  const ANY = [...NOT_LINES, "\t", "\n", "\r", "\r\n"];

  /** One line per route and character: "createJob 0000 -> address: No control characters". */
  const answers = (names: string[], characters: string[], fields: (text: string) => Fields) =>
    names.flatMap((name) =>
      characters.map((character) => {
        const parsed = routes[name]?.(fields(`Car${character}la`));
        const said = parsed?.success
          ? "passes"
          : parsed?.error?.issues.map((one) => `${one.path.join(".")}: ${one.message}`).join(", ");
        return `${name} ${codes(character)} -> ${said}`;
      }),
    );
  const codes = (text: string) =>
    [...text].map((one) => one.charCodeAt(0).toString(16).padStart(4, "0")).join(" ");
  const refusedOn = (names: string[], characters: string[], path: string) =>
    names.flatMap((name) =>
      characters.map((one) => `${name} ${codes(one)} -> ${path}: No control characters`),
    );

  it("Given a NUL, tab, line break, DEL or C1 character inside `customerName`, when `createJob` or `addOwnJob` is parsed, then it fails on `customerName`", () => {
    const names = ["createJob", "addOwnJob"];

    const said = answers(names, ANY, (customerName) => ({ customerName }));

    expect(said).toEqual(refusedOn(names, ANY, "customerName"));
  });

  it("Given the same inside `address`, when `createJob`, `addOwnJob` or `editJob` is parsed, then it fails on `address`", () => {
    const said = answers(all, ANY, (address) => ({ address }));

    expect(said).toEqual(refusedOn(all, ANY, "address"));
  });

  it("Given the same inside a text custom field, when `createJob`, `addOwnJob` or `editJob` is parsed, then it fails on `customFields.<key>`", () => {
    const said = answers(all, ANY, (vehicle_make) => ({ customFields: { vehicle_make } }));

    expect(said).toEqual(refusedOn(all, ANY, "customFields.vehicle_make"));
  });

  it("Given a control character other than a tab or line break inside `notes`, when any of the three is parsed, then it fails on `notes`", () => {
    const said = answers(all, NOT_LINES, (notes) => ({ notes }));

    expect(said).toEqual(refusedOn(all, NOT_LINES, "notes"));
  });

  it("Given `notes` with tabs, `\\n`, `\\r\\n` and `\\r`, when any of the three is parsed, then it passes and every line break is `\\n`", () => {
    const notes = "Gate\t42\nDog\r\nCall first\rRing twice\r\n\r\nBye";

    const saved = all.map((name) => routes[name]?.({ notes }).data?.notes);

    expect(saved).toEqual(all.map(() => "Gate\t42\nDog\nCall first\nRing twice\n\nBye"));
  });

  it("Given a tab or line break only at the ends of a name or address, when it is parsed, then it is trimmed and passes", () => {
    const fields = { customerName: "\tCarla\r\n", address: "\n1 Main St\t" };

    const created = routes.createJob?.(fields).data;
    const added = routes.addOwnJob?.(fields).data;
    const edited = routes.editJob?.({ address: fields.address }).data;

    const trimmed = { customerName: "Carla", address: "1 Main St" };
    expect(created).toMatchObject(trimmed);
    expect(added).toMatchObject(trimmed);
    expect(edited).toMatchObject({ address: "1 Main St" });
  });

  it('Given letters of other languages, emoji and "·", when they are in any of these fields, then they pass', () => {
    const text = "José Иван דנה محمد 王芳 👩‍🔧 · 4B";
    const shared = { address: text, notes: text, customFields: { vehicle_make: text } };

    const created = routes.createJob?.({ ...shared, customerName: text }).data;
    const added = routes.addOwnJob?.({ ...shared, customerName: text }).data;
    const edited = routes.editJob?.(shared).data;

    expect(created).toMatchObject({ ...shared, customerName: text });
    expect(added).toMatchObject({ ...shared, customerName: text });
    expect(edited).toMatchObject(shared);
  });

  it("Given half a surrogate pair in a name, address, notes or custom field, when any of the three is parsed, then it fails on that field", () => {
    const cut = "Dana \ud83d";
    const said = (name: string, fields: Fields) =>
      routes[name]?.(fields).error?.issues.map((one) => `${one.path.join(".")}: ${one.message}`);

    const shared = all.map((name) =>
      said(name, { address: cut, notes: cut, customFields: { vehicle_make: cut } })?.sort(),
    );
    const names = ["createJob", "addOwnJob"].map((name) => said(name, { customerName: cut }));

    const problem = (path: string) => `${path}: No broken characters`;
    expect(shared).toEqual(
      all.map(() => ["address", "customFields.vehicle_make", "notes"].map(problem)),
    );
    expect(names).toEqual([[problem("customerName")], [problem("customerName")]]);
  });

  it("Given a saved job whose custom field has a tab, when an answer with it is parsed, then it passes", () => {
    const customFields = { vehicle_make: "Honda\tCivic" };
    const list = [{ key: "vehicle_make", label: "Vehicle make", value: "Honda\tCivic" }];

    const saved = jobSchema.shape.customFields.safeParse(customFields);
    const shown = getJobWork.response.schema.shape.customFieldList.safeParse(list);

    expect(saved.data).toEqual(customFields);
    expect(shown.data).toEqual(list);
  });
});

describe("getCalendar contract: hidden address (B531)", () => {
  it('Given an answer with `address` `""`, when it is parsed with the contract, then it passes', () => {
    const job = {
      id: JOB,
      status: "accepted",
      urgent: false,
      techId: null,
      jobType: { name: "Rekey", icon: "key" },
      address: "",
      start: "2026-12-14T15:00:00.000Z",
      minutes: 30,
      quotedPriceCents: null,
      offeredTo: 0,
      customerName: null,
      lateSince: null,
      techPhone: null,
    };
    const answer = {
      timeZone: "America/Chicago",
      from: "2026-12-14",
      days: 1,
      techs: [],
      jobs: [job],
    };

    const parsed = getCalendar.response.schema.safeParse(answer);

    expect(parsed.data?.jobs[0]?.address).toBe("");
  });
});

// Spec: agent-os/specs/2026-12-26-0012-customer-not-told (B686)
describe("customerNotTold", () => {
  const saved = {
    job: {
      id: JOB,
      number: 1042,
      businessId: BUSINESS,
      customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
      jobTypeId: TYPE,
      status: "on_the_way",
      techId: "0193b6a0-7c00-7000-8000-0000000000a1",
      address: "1 Main St",
      scheduledAt: null,
      urgent: false,
      quotedPriceCents: null,
      leadSource: null,
      notes: null,
      customFields: {},
      createdAt: "2026-12-26T03:00:00.000Z",
      stuck: false,
      durationMinutes: 60,
    },
    jobType: { name: "Rekey", icon: "key" },
    customFieldList: [],
    customer: { name: "Kevin", phone: "+15551234567", email: null },
  };

  it("Given a saved answer without the field, when it is read, then it is valid", () => {
    const work = getJobWork.response.schema;
    const { customerNotTold: ofDetail } = getJobDetail.response.schema.shape.job.shape;

    const older = work.safeParse(saved);
    const newer = work.safeParse({ ...saved, customerNotTold: true });

    expect(older.error).toBeUndefined();
    expect(older.data?.customerNotTold).toBeUndefined();
    expect(newer.data?.customerNotTold).toBe(true);
    expect(ofDetail.safeParse(undefined).success).toBe(true);
  });
});

// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits (B692)
describe("the marks of a done job's emails", () => {
  it("Given a saved answer without the three fields, when it is read, then it is valid", () => {
    const marks = getJobDetail.response.schema.shape.job.pick({
      receiptWaitsUntil: true,
      receiptFailedAt: true,
      reviewRequestWaitsUntil: true,
    });
    const at = "2026-12-27T00:01:00.000Z";

    const older = marks.safeParse({});
    const newer = marks.safeParse({
      receiptWaitsUntil: at,
      receiptFailedAt: null,
      reviewRequestWaitsUntil: at,
    });

    expect(older).toMatchObject({ success: true, data: {} });
    expect(newer.data).toEqual({
      receiptWaitsUntil: at,
      receiptFailedAt: null,
      reviewRequestWaitsUntil: at,
    });
  });
});
