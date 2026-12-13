import { describe, expect, it } from "vitest";
import { apiRoutes, createJob } from "../index";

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
