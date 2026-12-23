// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "States" and "Permissions": the sheet's read.
// Assumed: whoReadOptions({ call, businessId, jobId, canOpen }) gives the query's options; its data
// is WhoRead { free: FreeTechs, job: JobDetail, unavailableIds: string[] }.
import { codeOf } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  BUSINESS,
  carlos,
  DANI,
  fail,
  fakeCall,
  freeTechs,
  JOB,
  jobDetail,
  noAnswer,
  ok,
} from "./fake-who";
import { whoReadOptions } from "./read";

const answers = () => ({
  getFreeTechs: [ok(freeTechs([carlos]))],
  getJobDetail: [ok({ job: jobDetail() })],
  listUnavailableTechs: [ok({ techIds: [DANI] })],
});

async function readWith(fake: ReturnType<typeof fakeCall>, canOpen = true) {
  const client = new QueryClient();
  const options = whoReadOptions({ call: fake.call, businessId: BUSINESS, jobId: JOB, canOpen });
  const sheet = new QueryObserver(client, { ...options, retry: false });
  const close = sheet.subscribe(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, 10));
  const result = sheet.getCurrentResult();
  close();
  return result;
}

describe("the sheet's read", () => {
  it("Given the sheet opens, then it reads the free techs, the job and who takes no offers, of that job and business", async () => {
    const fake = fakeCall(answers());

    const { data } = await readWith(fake);

    expect(data).toEqual({ free: freeTechs([carlos]), job: jobDetail(), unavailableIds: [DANI] });
    expect(Object.fromEntries(fake.sent.map(({ route, input }) => [route, input]))).toEqual({
      getFreeTechs: { params: { jobId: JOB }, query: { businessId: BUSINESS } },
      getJobDetail: { params: { jobId: JOB }, query: { businessId: BUSINESS } },
      listUnavailableTechs: { query: { businessId: BUSINESS } },
    });
  });

  it("Given only the takes no offers list failed, then the techs still show", async () => {
    const fake = fakeCall({ ...answers(), listUnavailableTechs: [fail("internal_error")] });

    const { data } = await readWith(fake);

    expect(data).toMatchObject({ free: { techs: [carlos] }, unavailableIds: [] });
  });

  it.each(["getFreeTechs", "getJobDetail"])(
    "Given the read failed (%s), then the query has the error's code",
    async (route) => {
      const fake = fakeCall({ ...answers(), [route]: [noAnswer()] });

      const { data, error } = await readWith(fake);

      expect(data).toBeUndefined();
      expect(codeOf(error)).toBe("service_unavailable");
    },
  );

  it("Given a person without job.assign, then the route by itself calls nothing", async () => {
    const fake = fakeCall(answers());

    const { data } = await readWith(fake, false);

    expect(data).toBeUndefined();
    expect(fake.sent).toEqual([]);
  });
});
